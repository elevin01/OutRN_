import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const bar = "Whistling Rail";

function picks(slot: string, { company = "date", cap = 2000, window = 70, age = 24 } = {}) {
  const now = new Date(`${slot}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, travelMode: "walk",
    windowMinutes: Math.max(30, window), backBy: new Date(+now + window * 60000).toISOString(),
    company, youngestAge: age, taste: [{ interest: "nightlife", weight: 1 }],
    budget: cap ? { kind: "max", maxCents: cap, currency: "USD" } : { kind: "free" },
  }, now, [], policies, false)).items;
}

it("finds a station cocktail date without claiming the posted hours also verify the price", () => {
  const item = picks("2027-01-02T20:30")[0]!;
  expect(item).toMatchObject({
    name: bar, status: "check_first", price: { kind: "unknown" },
    actions: { phone: "+1 914-600-8139" },
    timing: { travel: { mode: "walk", minutes: 1 }, closesAt: "2027-01-03T05:00:00.000Z" },
  });
  expect(item.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(item.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(item.copy.sentence).toContain("Pick a seasonal cocktail or mocktail for each other");
  expect(item.copy.sentence).toContain("Last call 11:15pm");
  expect(item.copy.sentence).toContain("No reservations. Call for prices and seats.");
});

it("offers a solo mocktail after food service and keeps unverified under-21 access conditional", () => {
  expect(picks("2026-12-26T21:30", { company: "alone", cap: 1500, window: 65 })[0]).toMatchObject({
    name: bar, copy: { sentence: expect.stringContaining("Try a seasonal mocktail in the old station’s north room") },
  });
  expect(picks("2027-01-02T20:30", { age: 19 }).find(i => i.name === bar)).toMatchObject({
    status: "check_first",
    caveats: expect.arrayContaining([expect.objectContaining({ code: "BAR_AGE_UNCONFIRMED" })]),
  });
});

it.each(["2026-12-31T20:00", "2027-01-01T20:00", "2027-01-02T23:11", "2027-01-03T20:00", "2027-01-16T20:00"])(
  "omits the regular bar on holiday, after last call on arrival, on a closed day or after expiry at %s", slot => {
    expect(picks(slot).some(i => i.name === bar)).toBe(false);
  },
);

it("omits the bar for a free request or a window too short for the walk and visit", () => {
  expect(picks("2027-01-02T20:30", { cap: 0 }).some(i => i.name === bar)).toBe(false);
  expect(picks("2027-01-02T20:30", { window: 25 }).some(i => i.name === bar)).toBe(false);
});
