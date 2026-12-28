import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Hear Treefingers play violin and upright bass in Rye";

async function picks(at: string, windowMinutes = 155) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify({
      areaId: "white_plains", origin: { lat: 41.031, lon: -73.768 }, travelMode: "drive",
      company: "friends", youngestAge: 26, taste: [{ interest: "live_music", weight: 1 }],
      budget: { kind: "free" }, windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("offers the free dated concert to nearby drivers with a short return and an entry check", async () => {
  const item = (await picks("2027-01-10T15:15")).find(i => i.name === title);
  expect(item).toMatchObject({
    placeName: "The Rye Arts Center", status: "check_first", price: { kind: "free" },
    event: { startsAt: "2027-01-10T21:00:00.000Z", endsAt: "2027-01-10T22:00:00.000Z", lateEntry: null },
  });
  expect(item?.copy.sentence).toContain("check entry and seats");
  expect(+new Date(item!.timing.finishBy)).toBeLessThan(+new Date("2027-01-10T17:50:00-05:00"));
});

it("keeps dates, arrival and return cutoffs separate from the arts center's ordinary hours", async () => {
  for (const [at,minutes] of [["2027-01-09T15:15",155],["2027-01-10T15:15",80],
    ["2027-01-10T16:05",155],["2027-01-17T15:15",155]] as const) {
    expect((await picks(at, minutes)).some(i => i.name === title), at).toBe(false);
  }
});
