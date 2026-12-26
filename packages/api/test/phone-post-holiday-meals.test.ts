import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const cases = [
  {
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, travelMode: "drive",
    name: "Lezama’s Pizza", at: "19:25", copy: "gourmet slice just came out ($6 on Slice before tax)",
  },
  {
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.8347 }, travelMode: "walk",
    name: "Dumpling + Noodle", at: "18:00", copy: "$23.90 total before tax and tip",
  },
  {
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, travelMode: "walk",
    name: "Mario's Pizza & Restaurant", at: "19:25", copy: "$8.50 together before tax",
  },
] as const;

function meals(
  visit: typeof cases[number], day: string,
  { company = "date", maxCents = 2500, at = visit.at }: { company?: string; maxCents?: number; at?: string } = {},
) {
  const { areaId, origin, travelMode } = visit;
  const now = new Date(`${day}T${at}:00-05:00`);
  const read = (body: unknown) => search(body, now, [], policies, false);
  let page = read({
    areaId, origin, travelMode, company, youngestAge: 24, mood: "food", windowMinutes: 120,
    taste: [{ interest: "food", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" },
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  return items;
}

it.each(cases)("keeps $name a specific, check-first January dinner option", (visit) => {
  const pick = meals(visit, "2027-01-02").slice(0, 3).find(item => item.name === visit.name);
  expect(pick).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
  expect(pick?.copy.sentence).toContain(visit.copy);
  expect(pick?.reasons.some(reason => reason.code === "FITS_BUDGET")).toBe(false);
});

it.each(cases)("omits $name on unconfirmed holidays and after the review window", (visit) => {
  for (const day of ["2026-12-31", "2027-01-01", "2027-01-11"]) {
    expect(meals(visit, day).some(item => item.name === visit.name), day).toBe(false);
  }
});

it("uses lower-priced menu suggestions and respects the time needed for dinner", () => {
  const [yonkers, bronxville, whitePlains] = cases;
  expect(meals(yonkers, "2027-01-02", { company: "alone", maxCents: 500 }).find(item => item.name === yonkers.name)?.copy.sentence)
    .toContain("Jamaican beef patty ($4 on Slice before tax)");
  expect(meals(bronxville, "2027-01-02", { company: "alone", maxCents: 1000 }).find(item => item.name === bronxville.name)?.copy.sentence)
    .toContain("pork soup dumplings ($8.95 before tax and tip)");
  expect(meals(whitePlains, "2027-01-02", { company: "alone", maxCents: 500 }).find(item => item.name === whitePlains.name)?.copy.sentence)
    .toContain("$4 before tax on Mario’s menu");
  expect(meals(bronxville, "2027-01-02", { at: "19:25" }).some(item => item.name === bronxville.name)).toBe(false);
});
