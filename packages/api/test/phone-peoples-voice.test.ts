import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Peoples’ Voice Cafe at Judson Assembly Hall";

async function shows(at: string, windowMinutes: number, budget: RecommendationRequest["budget"]) {
  const now = new Date(at + ":00-05:00");
  const query: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.72903, lon: -73.99663 }, travelMode: "walk",
    company: "date", youngestAge: 27, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }], windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    ...(budget ? { budget } : {}),
  };
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(query),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("offers the dated acoustic bill with flexible contributions and seating to check", async () => {
  const items = await shows("2027-01-09T19:20", 240, { kind: "max", currency: "USD", maxCents: 1800 });
  const pick = items.slice(0, 3).find(item => item.placeName === venue);
  expect(pick).toMatchObject({
    name: expect.stringContaining("J.M. Clifford and Lydia Sylvia Martin"),
    status: "check_first", price: { kind: "unknown" }, interests: ["live_music"],
    event: { startsAt: "2027-01-10T01:00:00.000Z", endsAt: "2027-01-10T04:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://www.judson.org/calendar/peoples-voice-cafe-1-9-27" },
  });
  expect(pick?.copy.sentence).toContain("$20 suggested");
  expect(pick?.copy.sentence).toContain("less if needed");
  expect(pick?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
});

it("omits the bill from strict free, short return, missed entry and adjacent dates", async () => {
  const capped = { kind: "max", currency: "USD", maxCents: 2500 } as const;
  for (const [at, windowMinutes, budget] of [
    ["2027-01-09T19:20", 240, { kind: "free" }],
    ["2027-01-09T19:20", 195, capped],
    ["2027-01-09T20:02", 250, capped],
    ["2027-01-08T19:20", 240, capped],
    ["2027-01-10T19:20", 240, capped],
  ] as const) {
    expect((await shows(at, windowMinutes, budget)).some(item => item.placeName === venue), at).toBe(false);
  }
});
