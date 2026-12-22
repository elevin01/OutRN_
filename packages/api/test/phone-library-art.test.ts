import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function art(time: string, company: string, mood = "culture") {
  const now = new Date("2026-12-" + time + ":00-05:00");
  const results = search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, windowMinutes: 90, company, mood,
    youngestAge: company === "family" ? 7 : 23, budget: { kind: "free" }, taste: [{ interest: "art", weight: 1 }],
  }, now, [], policies, false);
  return RecommendationResponse.parse(results).items.find(i => i.name === "Bronxville Public Library");
}

it("offers the print collection on a free evening while keeping the library's book interest", () => {
  const solo = art("22T19:00", "alone")!;
  expect(solo).toMatchObject({ status: "ready", category: { id: "library" } });
  expect(solo.interests).toEqual(expect.arrayContaining(["books", "art"]));
  expect(solo.reasons.map(r => r.code)).toContain("TASTE_MATCH");
  expect(solo.copy.sentence).toContain("sketch one detail");
  expect(art("22T19:00", "date")?.copy.sentence).toContain("postcard");
  expect(art("22T19:00", "family", "relaxed")?.copy.sentence).toContain("let the kids find it");
});

it("keeps the print walk out when there is no time left or the library is closed", () => {
  for (const time of ["22T20:48", "24T14:00", "25T14:00", "31T14:00"]) expect(art(time, "alone")).toBeUndefined();
});
