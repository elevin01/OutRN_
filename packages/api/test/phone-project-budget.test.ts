import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function project(city: boolean, company: string, maxCents: number, youngestAge = 23) {
  const r = search({
    areaId: city ? "les" : "bronxville",
    origin: city ? { lat: 40.7185, lon: -73.988 } : { lat: 40.941, lon: -73.835 },
    windowMinutes: 180, mood: "culture", categories: ["activity"], company, youngestAge,
    taste: [{ interest: "art", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date("2026-12-22T16:00:00-05:00"), [], policies, false);
  return RecommendationResponse.parse(r).items.find(i => i.name === (city ? "Happy Medium" : "Gather Paper & Clay"));
}

it.each(["alone", "date", "friends", "family"])("checks the price of a project for each painter (%s)", company => {
  expect(project(false, company, 2499)).toBeUndefined();
  const pick = project(false, company, 2500)!;
  expect(pick.status).toBe("check_first");
  expect(pick.copy.sentence).toContain("$25");
  expect(pick.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(pick.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});

it("does not use the booking deposit or average bill as the art café project price", () => {
  expect(project(true, "friends", 1500)).toBeUndefined();
  expect(project(true, "friends", 2799)).toBeUndefined();
  const pick = project(true, "friends", 2800)!;
  expect(pick.copy.sentence).toContain("$28");
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(project(true, "friends", 4000, 15)).toBeUndefined();
});
