import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function events(start: string, mood?: "culture") {
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.935, lon: -73.902 }, windowMinutes: 180,
    company: "friends", youngestAge: 23, eventsOnly: true, mood,
    taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "any" },
  }, new Date(start + ":00-05:00"), [], policies, false)).items;
}

it("keeps the Yonkers DJ countdown discoverable without presenting it as a live music match", () => {
  const start = "2026-12-31T17:15";
  const party = events(start).find(i => i.name.includes("DJ Panda"))!;
  expect(party.interests).toEqual(expect.arrayContaining(["nightlife", "festivals"]));
  expect(party.interests).not.toContain("live_music");
  expect(events(start, "culture").some(i => i.id === party.id)).toBe(false);
  const band = events("2026-12-26T19:25", "culture").find(i => i.name.includes("The Mangles"));
  expect(band?.interests).toContain("live_music");
});
