import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Downtown Music Gallery";

async function recommendations(time: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(time + ":00-05:00");
  const query: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7112, lon: -73.9965 }, travelMode: "walk",
    company: "alone", youngestAge: 25, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "free" },
    windowMinutes: 105, ...options,
  };
  query.backBy = new Date(+now + query.windowMinutes * 60_000).toISOString();
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(query),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it.each([
  ["2027-01-05T18:10", "KnCurrent", "2027-01-05T23:30:00.000Z", "alone"],
  ["2027-01-05T19:10", "Jeff Miles", "2027-01-06T00:30:00.000Z", "date"],
  ["2027-01-05T20:10", "Max Johnson", "2027-01-06T01:30:00.000Z", "friends"],
] as const)("offers the reachable free set for a %s search and leaves admission and finish to check", async (time, act, startsAt, company) => {
  const items = await recommendations(time, { company });
  const pick = items[0];
  expect(pick).toMatchObject({
    name: expect.stringContaining(act), placeName: venue, status: "check_first",
    price: { kind: "free", evidence: "published" }, interests: ["live_music"], ageLimit: null,
    event: { startsAt, endsAt: null, lateEntry: null },
    timing: { visit: { isEstimate: true } },
    actions: { websiteUrl: "https://downtownmusicgallery.com/shows.php" },
  });
  expect(pick?.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "HOURS_APPROXIMATE"]));
  expect(pick?.copy.sentence).toContain("Check space, age rules and finish");
});

it("keeps a mixed outing list varied when more than one set fits", async () => {
  const items = await recommendations("2027-01-05T18:10", {
    company: "friends", eventsOnly: false, categories: [], mood: "culture", windowMinutes: 210,
  });
  expect(items[0]?.name).toBe("Autophoto");
  expect(items.slice(0, 3).filter(item => item.placeName === venue)).toMatchObject([{
    name: expect.stringContaining("KnCurrent"), status: "check_first",
  }]);
});

it("leaves the free set out for a missed arrival, short return, or nearby unlisted date", async () => {
  for (const [time, windowMinutes] of [
    ["2027-01-05T18:29", 90], ["2027-01-05T18:10", 60],
    ["2027-01-04T18:10", 105], ["2027-01-06T18:10", 105],
  ] as const) {
    expect((await recommendations(time, { windowMinutes })).some(item => item.placeName === venue)).toBe(false);
  }
});
