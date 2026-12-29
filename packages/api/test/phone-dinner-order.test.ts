import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const bronxville = { areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, travelMode: "walk" } as const;
const yonkers = { areaId: "yonkers", origin: { lat: 40.935, lon: -73.900 }, travelMode: "drive" } as const;

function food(at: string, area: typeof bronxville | typeof yonkers, overrides: Partial<RecommendationRequest> = {}, day = "2026-12-26") {
  const now = new Date(`${day}T${at}:00-05:00`);
  const windowMinutes = overrides.windowMinutes ?? 120;
  return search({
    ...area, windowMinutes, company: "date", youngestAge: 24, mood: "food",
    budget: { kind: "max", maxCents: 2500, currency: "USD" },
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), ...overrides,
  }, now, [], policies, false);
}

it("leads with a priced nearby dinner on a two-hour walk without claiming the meal total", () => {
  for (const at of ["17:25", "18:05"]) {
    const [first] = food(at, bronxville).items;
    expect(first).toMatchObject({ name: "Dumpling + Noodle", status: "check_first", price: { kind: "unknown" } });
    expect(first?.copy.sentence).toContain("$23.90 total before tax and tip");
    expect(first?.caveats.map(caveat => caveat.code)).toEqual(["PRICE_UNKNOWN"]);
    expect(first?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  }
});

it("offers a priced Yonkers order before an unpriced dessert or food pop-up and keeps both browseable", () => {
  for (const taste of [undefined, [{ interest: "food", weight: 1 }]]) {
    const page = food("18:05", yonkers, { taste });
    expect(page.items.map(item => item.name)).toEqual([
      "NYCE Gourmet Deli", "Try Cross County’s holiday food trucks on The Green", "Lost Borough Ice Cream",
    ]);
    expect(page.items[0]?.copy.sentence).toContain("$11.99 on Uber Eats before tax");
    expect(page.page.nextCursor).toBeTruthy();
  }
});

it("keeps the café lead for lunch and a café preference and respects narrower and shorter searches", () => {
  const cafe = "Slave To the Grind";
  expect(food("13:25", bronxville).items[0]?.name).toBe(cafe);
  expect(food("17:25", bronxville, { taste: [{ interest: "cafes", weight: 1 }] }).items[0]?.name).toBe(cafe);
  expect(food("17:25", bronxville, { categories: ["cafe"] }).items[0]?.name).toBe(cafe);
  expect(food("18:05", bronxville, { windowMinutes: 45 }).items[0]?.name).not.toBe("Dumpling + Noodle");
  const events = food("18:05", yonkers, { eventsOnly: true }).items;
  expect(events[0]?.name).toBe("Try Cross County’s holiday food trucks on The Green");
});

it("leads with a specific Yonkers lunch when dessert or an unpriced market would lead", () => {
  for (const at of ["12:15", "13:20"]) {
    const page = food(at, yonkers);
    const [first] = page.items;
    expect(first).toMatchObject({ name: "NYCE Gourmet Deli", status: "check_first", price: { kind: "unknown" } });
    expect(first?.copy.sentence).toContain("$11.99 on Uber Eats before tax");
    expect(first?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  }
  const [newYear] = food("13:20", yonkers, {}, "2027-01-02").items;
  expect(newYear?.name).toBe("Lezama’s Pizza");
  expect(newYear?.copy.sentence).toContain("$6 on Slice before tax");
});

it("preserves lunch market preferences, event-only intent, tight returns and afternoon dessert", () => {
  const trucks = "Try Cross County’s holiday food trucks on The Green";
  const dessert = "Lost Borough Ice Cream";
  expect(food("13:20", yonkers, { taste: [{ interest: "markets", weight: 1 }] }).items[0]?.name).toBe(trucks);
  expect(food("13:20", yonkers, { eventsOnly: true }).items[0]?.name).toBe(trucks);
  expect(food("13:20", yonkers, { windowMinutes: 60 }).items[0]?.name).toBe(dessert);
  expect(food("15:20", yonkers).items[0]?.name).toBe(dessert);
});

it("offers the posted New Year's Day truck market without confirming weather, prices or truck stock", () => {
  const trucks = "Try Cross County’s holiday food trucks on The Green";
  const day = "2027-01-01";
  const settings = { eventsOnly: true, taste: [{ interest: "markets", weight: 1 }] } satisfies Partial<RecommendationRequest>;
  const nearby = { ...yonkers, origin: { lat: 40.928, lon: -73.852 } };
  const pick = food("17:10", nearby, settings, day).items[0];
  expect(pick).toMatchObject({
    name: trucks, status: "check_first", price: { kind: "unknown" },
    event: { startsAt: "2027-01-01T17:00:00.000Z", endsAt: "2027-01-02T01:00:00.000Z", dropIn: true },
  });
  expect(pick?.caveats.map(c => c.code)).toContain("HOURS_APPROXIMATE");
  expect(pick?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(food("20:05", nearby, settings, day).items.map(i => i.name)).not.toContain(trucks);
  expect(food("17:10", nearby, { ...settings, budget: { kind: "free" } }, day).items.map(i => i.name)).not.toContain(trucks);
  for (const offDate of ["2026-12-31", "2027-01-03", "2027-01-04"]) {
    expect(food("17:10", nearby, settings, offDate).items.map(i => i.name)).not.toContain(trucks);
  }
});
