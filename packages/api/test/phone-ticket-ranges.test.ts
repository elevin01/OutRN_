import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function dance(maxCents: number | null) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, windowMinutes: 240, company: "date", youngestAge: 25,
    mood: "culture", taste: [{ interest: "theatre", weight: 1 }], eventsOnly: true,
    budget: maxCents === null ? { kind: "any" } : { kind: "max", maxCents, currency: "USD" },
  }, new Date("2026-12-30T18:10:00-05:00"), [], policies, false)).items.find(i => i.placeName === "Dixon Place");
}

it("keeps the advance and door prices but does not promise a lower tier is available", () => {
  expect(dance(3499)).toBeUndefined();
  for (const cap of [3500, 3999]) {
    const pick = dance(cap)!;
    expect(pick).toMatchObject({ status: "check_first", price: { minCents: 3500, maxCents: 4000 } });
    expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
    expect(pick.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  }
  const full = dance(4000)!;
  expect(full.reasons.map(r => r.code)).toContain("FITS_BUDGET");
  expect(full.caveats.map(c => c.code)).not.toContain("PRICE_UNKNOWN");
  expect(full.status).toBe("check_first");
  expect(dance(null)!.caveats.map(c => c.code)).not.toContain("PRICE_UNKNOWN");
});
