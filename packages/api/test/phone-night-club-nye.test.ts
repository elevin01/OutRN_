import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Night Club 101";
const title = "Dance to vinyl disco for New Year’s Eve at Night Club 101";

async function choices(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = overrides.windowMinutes ?? 120;
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7264, lon: -73.9836 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "friends", youngestAge: 25, eventsOnly: true,
    budget: { kind: "free" }, taste: [{ interest: "nightlife", weight: 1 }], ...overrides,
  };
  const response = await handler(policies, async () => [], () => now)(new Request(
    "https://example.test/v1/recommendations", { method: "POST", body: JSON.stringify(request) },
  ));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["friends", "2026-12-31T19:20"],
  ["date", "2026-12-31T19:37"],
] as const)("offers the free downstairs NYE set for %s with an admission check", async (company, at) => {
  const { items, request } = await choices(at, { company });
  const card = items.slice(0, 3).find(choice => choice.placeName === venue);
  expect(card).toMatchObject({
    name: title, status: "check_first", price: { kind: "free", evidence: "published" },
    ageLimit: { minAge: 21, evidence: "published" },
    caveats: expect.arrayContaining([expect.objectContaining({ code: "ADMISSION_UNCONFIRMED", required: true })]),
    event: { startsAt: "2027-01-01T01:00:00.000Z", endsAt: "2027-01-01T09:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://ra.co/events/2613607" },
  });
  expect(card?.event?.dropIn).toBeUndefined();
  expect(card?.copy.sentence).toContain("Downstairs disco and new wave");
  expect(card?.copy.sentence).toContain("RSVP free");
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("keeps the 21+ event out of underage, late, short, and neighboring-date plans", async () => {
  const scenarios: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-31T19:30", { youngestAge: 20 }],
    ["2026-12-31T19:30", { company: "family", youngestAge: 12 }],
    ["2026-12-31T19:35", { windowMinutes: 45 }],
    ["2026-12-31T19:59"],
    ["2026-12-31T22:05"],
    ["2027-01-01T00:10"],
    ["2026-12-30T19:30"],
    ["2027-01-01T19:30"],
  ];
  for (const [time, options] of scenarios) {
    const { items } = await choices(time, options);
    expect(items.some(choice => choice.placeName === venue), time).toBe(false);
  }
});
