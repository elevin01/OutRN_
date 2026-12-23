import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function lane(company: string, maxCents: number, start = "2026-12-26T21:52") {
  const result = search({
    areaId: "yonkers", origin: { lat: 40.954, lon: -73.891 }, travelMode: "drive", windowMinutes: 120,
    categories: ["bowling"], mood: "active", company, youngestAge: 23,
    budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date(start + ":00-05:00"), [], policies, false);
  return RecommendationResponse.parse(result).items.find(i => i.name === "Homefield Bowl");
}

function wednesdayDate(maxCents: number) {
  const result = search({
    areaId: "yonkers", origin: { lat: 40.935, lon: -73.902 }, travelMode: "drive", windowMinutes: 120,
    company: "date", youngestAge: 23, budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date("2026-12-23T21:30:00-05:00"), [], policies, false);
  return RecommendationResponse.parse(result).items.find(i => i.name === "Homefield Bowl");
}

it.each(["2026-12-26T21:52", "2026-12-22T13:30"])("checks a solo hour against the lowest posted lane rate on %s", at => {
  expect(lane("alone", 1500, at)).toBeUndefined();
  expect(lane("alone", 2599, at)).toBeUndefined();
  const pick = lane("alone", 2600, at)!;
  expect(pick.status).toBe("check_first");
  expect(pick.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(pick.copy.sentence).toContain("seniors");
});

it.each(["date", "friends"])("keeps the Saturday group special uncertain for %s", company => {
  const pick = lane(company, 1500)!;
  expect(pick.status).toBe("check_first");
  expect(pick.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
});

it("uses only the verified base lane split to rule out an impossible Wednesday date", () => {
  expect(wednesdayDate(2000)).toBeUndefined();
  expect(wednesdayDate(2949)).toBeUndefined();
  const pick = wednesdayDate(2950)!;
  expect(pick).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
  expect(pick.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(pick.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  expect(pick.copy.sentence).toContain("$69.50–74.50");
});
