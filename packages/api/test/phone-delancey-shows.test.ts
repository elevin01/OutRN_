import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function music(start: string, youngestAge: number, free = false, windowMinutes = 180) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk", windowMinutes,
    eventsOnly: true, mood: "culture", company: "friends", youngestAge, taste: [{ interest: "live_music", weight: 1 }],
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 2500, currency: "USD" },
  }, new Date(start + ":00-05:00"), [], policies, false)).items;
}

it("offers the opening acts at The Delancey without assuming a door price or late entry", () => {
  const start = "2026-12-26T15:30";
  const show = music(start, 21).find(i => i.placeName === "The Delancey")!;
  expect(show).toMatchObject({
    status: "check_first", event: { startsAt: "2026-12-26T21:30:00.000Z", endsAt: "2026-12-27T03:30:00.000Z" },
  });
  expect(show.interests).toContain("live_music");
  expect(show.copy.sentence).toContain("4:30");
  expect(show.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(music(start, 21, true).some(i => i.id === show.id)).toBe(false);
  expect(music("2026-12-26T15:45", 21, false, 60).some(i => i.id === show.id)).toBe(false);
  expect(music(start, 20).some(i => i.id === show.id)).toBe(false);
  expect(music("2026-12-26T16:35", 23).some(i => i.id === show.id)).toBe(false);
});

it("distinguishes the Wednesday bill and does not repeat it the next week", () => {
  const show = music("2026-12-23T17:00", 25).find(i => i.placeName === "The Delancey")!;
  expect(show.name).toContain("Lindsay B. Davis");
  expect(show.event).toMatchObject({ startsAt: "2026-12-23T23:00:00.000Z", endsAt: "2026-12-24T04:30:00.000Z" });
  expect(show.copy.sentence).toContain("6pm");
  expect(music("2026-12-30T17:00", 25).some(i => i.placeName === "The Delancey")).toBe(false);
});
