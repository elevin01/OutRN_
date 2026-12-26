import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const placeName = "Riverdale Temple";
const date = "2026-12-27T17:45:00-05:00";

function outings(overrides: Partial<RecommendationRequest> = {}, at = date) {
  const now = new Date(at);
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.892561, lon: -73.91172 }, travelMode: "walk",
    company: "date", youngestAge: 27, taste: [{ interest: "live_music", weight: 1 }],
    windowMinutes: 180, backBy: new Date(+now + 180 * 60_000).toISOString(), eventsOnly: true,
    budget: { kind: "max", maxCents: 2500, currency: "USD" }, ...overrides,
  }, now, [], policies, false)).items;
}

it.each(["date", "friends"] as const)("finds a $25 dinner and quartet for a nearby %s while calling out registration", company => {
  const [pick] = outings({ company });
  expect(pick).toMatchObject({
    name: "Hear the Jack Glottman Quartet play the American songbook",
    placeName, status: "check_first",
    price: { kind: "paid", minCents: 2500, maxCents: 2500, per: "person", evidence: "published" },
    timing: { finishBy: "2026-12-28T01:30:00.000Z", usefulMinutes: 150 },
    event: { startsAt: "2026-12-27T23:00:00.000Z", endsAt: "2026-12-28T01:30:00.000Z", lateEntry: false },
    actions: { websiteUrl: "https://www.riverdaletemple.org/event/jazz-night_2026_1227.html" },
  });
  expect(pick?.copy.sentence).toContain("Light dinner at 6, jazz at 6:30");
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("drops the quartet when price, return travel, start or date do not fit", () => {
  for (const items of [
    outings({ budget: { kind: "max", maxCents: 2499, currency: "USD" } }),
    outings({ backBy: "2026-12-27T20:34:00-05:00" }),
    outings({}, "2026-12-27T17:53:00-05:00"),
    outings({}, "2027-01-03T17:45:00-05:00"),
  ]) {
    expect(items.some(item => item.placeName === placeName)).toBe(false);
  }
});
