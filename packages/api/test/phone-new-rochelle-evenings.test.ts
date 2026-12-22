import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function dinnerMusic(time: string, free = false, windowMinutes = 240) {
  return RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, travelMode: "drive", windowMinutes,
    eventsOnly: true, mood: "culture", company: "date", youngestAge: 24, taste: [{ interest: "live_music", weight: 1 }],
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 2500, currency: "USD" },
  }, new Date(time + ":00-05:00"), [], policies, false)).items.find(i => i.placeName === "Alvin & Friends");
}

it.each([
  ["2026-12-23T17:15", "Jusino", "2026-12-23T23:00:00.000Z", "2026-12-24T02:00:00.000Z"],
  ["2026-12-26T18:15", "Wayne Henderson Group", "2026-12-27T00:00:00.000Z", "2026-12-27T03:00:00.000Z"],
] as const)("checks dinner cost and tables for the no-cover New Rochelle show on %s", (time, artist, startsAt, endsAt) => {
  const show = dinnerMusic(time)!;
  expect(show).toMatchObject({ status: "check_first", event: { startsAt, endsAt } });
  expect(show.name).toContain(artist);
  expect(show.interests).toContain("live_music");
  expect(show.copy.sentence).toContain("914-654-6549");
  expect(show.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(dinnerMusic(time, true)).toBeUndefined();
  expect(dinnerMusic(time, false, 120)).toBeUndefined();
});

it("avoids late entry and an assumed weekly repeat", () => {
  expect(dinnerMusic("2026-12-23T18:05")).toBeUndefined();
  expect(dinnerMusic("2026-12-26T19:05")).toBeUndefined();
  expect(dinnerMusic("2026-12-30T17:15")).toBeUndefined();
});
