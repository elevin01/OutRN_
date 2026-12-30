import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Ding-a-Ling";
const avenueC = { lat: 40.72465, lon: -73.9781 };

async function choices(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 105;
  const request: RecommendationRequest = {
    areaId: "les", origin: avenueC, travelMode: "walk", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "friends", youngestAge: 25, eventsOnly: true,
    budget: { kind: "free" }, taste: [{ interest: "nightlife", weight: 1 }], ...options,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["20:35", { company: "date", origin: { lat: 40.7264, lon: -73.9836 }, windowMinutes: 90 }],
  ["20:44", { company: "alone" }],
] satisfies [string, Partial<RecommendationRequest>][])("offers the free RSVP without promising entry at %s", async (at, options) => {
  const { items, request } = await choices(`2027-01-14T${at}`, options);
  const card = items[0];
  expect(card).toMatchObject({
    name: "Dance to reggaeton and hip-hop at RUMOR on Avenue C", placeName: venue, status: "check_first",
    price: { kind: "free", evidence: "published" }, ageLimit: { minAge: 21, evidence: "published" },
    event: { startsAt: "2027-01-15T02:00:00.000Z", endsAt: "2027-01-15T07:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://partiful.com/e/0W38x2SAK5Ef9DuRnABR?source=discover" },
  });
  expect(card?.event?.dropIn).toBeUndefined();
  expect(card?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(card?.copy.sentence).toContain("Free RSVP, 21+. Check space, door rules and any drink minimum before leaving.");
  expect(Date.parse(card!.timing.arriveAt)).toBeLessThanOrEqual(Date.parse(card!.event!.startsAt));
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("omits RUMOR for underage groups, an unverified late arrival and neighboring dates", async () => {
  const scenarios: [string, Partial<RecommendationRequest>?][] = [
    ["2027-01-13T20:35"],
    ["2027-01-14T20:35", { youngestAge: 20 }],
    ["2027-01-14T20:35", { company: "family", youngestAge: 12 }],
    ["2027-01-14T20:45", { windowMinutes: 35 }],
    ["2027-01-14T20:57"],
    ["2027-01-14T21:20"],
    ["2027-01-15T00:10"],
    ["2027-01-21T20:35"],
  ];
  for (const [at, options] of scenarios) {
    const { items } = await choices(at, options);
    expect(items.some(item => item.placeName === venue), at).toBe(false);
  }
});
