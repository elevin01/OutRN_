import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const station = "Bronxville Pizza Station";

function meal(slot: string, maxCents: number, windowMinutes = 75, month = "2026-12", company = "alone") {
  const now = new Date(`${month}-${slot}:00-05:00`);
  const page = (request: unknown) => RecommendationResponse.parse(search(request, now, [], policies, false));
  let response = page({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, company, youngestAge: 23,
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    mood: "food", taste: [{ interest: "food", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  });
  const items = [...response.items];
  while (response.page.nextCursor) {
    response = page({ cursor: response.page.nextCursor });
    items.push(...response.items);
  }
  return items;
}

it.each([
  ["21T11:40", 1500, "Buffalo chicken roll", "$9.50"],
  ["21T21:00", 500, "mini pepperoni rolls", "$1.75"],
  ["22T12:05", 700, "spinach pinwheel", "$7"],
  ["27T12:10", 1000, "Buffalo chicken roll", "$9.50"],
  ["29T12:05", 1500, "Buffalo chicken roll", "$9.50"],
] as const)("offers a nearby counter order on %s without promising the online price", (time, cap, dish, price) => {
  const first = meal(time, cap)[0]!;
  expect(first).toMatchObject({
    name: station, status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 914-793-9224" },
  });
  expect(first.timing.travel.minutes).toBeLessThanOrEqual(10);
  expect(first.copy.sentence).toContain(dish);
  expect(first.copy.sentence).toContain(price + " before tax");
  expect(first.copy.sentence).toMatch(/Slice.*counter price/);
  expect(first.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
});

it("drops the order below its quote", () => {
  const items = meal("21T17:30", 174, 120);
  expect(items.find(i => i.name === station)!.copy.sentence).not.toContain("pepperoni");
  expect(meal("21T17:30", 0).some(i => i.name === station)).toBe(false);
});

it.each(["24T12:00", "25T12:00", "29T22:20", "31T12:00"])("omits unverified or too-late pizza stops at %s", slot => {
  expect(meal(slot, 1500).some(i => i.name === station)).toBe(false);
});

it.each([
  ["02T20:08", 1800, "date", "Swap bites"],
  ["03T20:31", 700, "friends", "spinach pinwheel"],
  ["10T12:00", 175, "alone", "mini pepperoni rolls"],
] as const)("finds a nearby, price-qualified counter order on Jan %s", (slot, maxCents, company, copy) => {
  const item = meal(slot, maxCents, 80, "2027-01", company).slice(0, 3).find(i => i.name === station);
  expect(item).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
  expect(item?.copy.sentence).toContain(copy);
  expect(item?.copy.sentence).toContain("counter price");
  expect(item?.reasons.some(reason => reason.code === "FITS_BUDGET")).toBe(false);
});

it("skips the station when the cap is below its cheapest listed standalone order", () => {
  expect(meal("03T20:31", 174, 80, "2027-01", "friends").some(i => i.name === station)).toBe(false);
});

it.each(["01T12:00", "03T22:20", "11T12:00"])("omits the station outside confirmed hours on Jan %s", slot => {
  expect(meal(slot, 1500, 80, "2027-01").some(i => i.name === station)).toBe(false);
});
