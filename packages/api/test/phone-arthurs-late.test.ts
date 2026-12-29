import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Arthur’s Tavern";

async function lateMusic(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = overrides.windowMinutes ?? 110;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7335, lon: -74.0029 }, travelMode: "walk",
    company: "alone", youngestAge: 27, windowMinutes, backBy, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "max", maxCents: 2000, currency: "USD" },
    ...overrides,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  const { items } = RecommendationResponse.parse(await response.json());
  return { items, backBy };
}

it.each([
  ["2026-12-30", "2026-12-31T03:00:00.000Z", "2026-12-31T05:30:00.000Z", "Rich Townsend", "alone"],
  ["2027-01-07", "2027-01-08T03:00:00.000Z", "2027-01-08T05:30:00.000Z", "Linda EPO", "date"],
  ["2027-01-08", "2027-01-09T03:00:00.000Z", "2027-01-09T07:00:00.000Z", "Bobby Harden", "friends"],
] as const)("fits the published late set on %s into a shorter nearby outing", async (day, startsAt, endsAt, performer, company) => {
  const { items, backBy } = await lateMusic(day + "T21:50", { company });
  const card = items.slice(0, 3).find(item => item.placeName === venue);
  expect(card).toMatchObject({
    name: expect.stringContaining(performer), status: "check_first", price: { kind: "paid", minCents: 1500, maxCents: null },
    event: { startsAt, endsAt, lateEntry: false },
    actions: { websiteUrl: expect.stringContaining("date=" + day) },
  });
  expect(card?.copy.sentence).toContain("$15 minimum per person per set");
  expect(card?.copy.sentence).toContain("Cash only");
  expect(card?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(Date.parse(card!.timing.finishBy)).toBeLessThan(Date.parse(endsAt));
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000).toBeLessThanOrEqual(Date.parse(backBy));
});

it("keeps late arrivals, free searches and infeasible visits off the card", async () => {
  const cases: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-31T21:50"], ["2027-01-06T21:50"], ["2027-01-08T22:05"],
    ["2027-01-08T21:50", { budget: { kind: "free" } }],
    ["2027-01-08T21:50", { budget: { kind: "max", maxCents: 1400, currency: "USD" } }],
    ["2027-01-08T21:50", { windowMinutes: 45 }],
    ["2027-01-08T21:50", { company: "alone", youngestAge: 17 }],
    ["2027-01-08T21:50", { origin: { lat: 40.70848, lon: -74.01329 } }],
  ];
  for (const [time, options] of cases) {
    const { items } = await lateMusic(time, options);
    expect(items.some(item => item.placeName === venue), time).toBe(false);
  }
});
