import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Hear Johnny Seven at An Beal Bocht’s NYE party";

async function choices(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 180;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const request: RecommendationRequest = {
    areaId: "yonkers", origin: { lat: 40.9056, lon: -73.8997 }, travelMode: "drive",
    company: "friends", youngestAge: 28, windowMinutes, backBy, eventsOnly: true,
    taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "any" }, ...options,
  };
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it("surfaces the revised 10 pm start with a check for cover, seats and finish", async () => {
  const page = await choices("2026-12-31T21:30");
  const card = page.items.slice(0, 3).find(item => item.name === title);
  expect(card).toMatchObject({
    placeName: "An Beal Bocht Cafe",
    status: "check_first", price: { kind: "unknown" },
    event: { startsAt: "2027-01-01T03:00:00.000Z", endsAt: null, lateEntry: null },
    actions: { websiteUrl: "https://www.anbealbochtcafe.com/events-programs/johnny-sevens-nye-extravaganza" },
  });
  expect(card?.copy.sentence).toContain("Music starts at 10 pm.");
  expect(card?.copy.sentence).toContain("cover, entry, seats and finish");
  expect(card?.caveats.map(caveat => caveat.code)).toContain("HOURS_APPROXIMATE");
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(page.request.backBy!));
});

it("drops the old start and keeps budget, travel and return constraints in place", async () => {
  const searches: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-31T19:30"],
    ["2026-12-31T21:30", { windowMinutes: 60 }],
    ["2026-12-31T21:30", { budget: { kind: "free" } }],
    ["2026-12-31T21:30", { company: "family", youngestAge: 14 }],
    ["2026-12-31T21:53"],
    ["2026-12-31T22:10"],
    ["2027-01-01T21:30"],
  ];
  for (const [at, preferences] of searches) {
    const { items } = await choices(at, preferences);
    expect(items.some(item => item.name.includes("Johnny Seven")), JSON.stringify([at, preferences])).toBe(false);
  }
});
