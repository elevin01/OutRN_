import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Sour Mouse";

async function nearbyGames(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const windowMinutes = overrides.windowMinutes ?? 110;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "les", origin: { lat: 40.7185, lon: -73.9876 }, travelMode: "walk",
      windowMinutes, backBy, company: "date", youngestAge: 25,
      budget: { kind: "max", maxCents: 3500, currency: "USD" },
      taste: [{ interest: "games", weight: 1 }], ...overrides,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["2027-01-05T18:25", "date", "Try one-on-one pool", "2027-01-06T06:00:00.000Z"],
  ["2027-01-08T22:30", "alone", "Practice a solo rack", "2027-01-09T09:00:00.000Z"],
] as const)("returns the nearby pool option with table and price checks at %s", async (at, company, tip, closesAt) => {
  const page = await nearbyGames(at, { company });
  const pick = page.items.slice(0, 3).find(item => item.name === name);
  expect(pick).toMatchObject({
    name, status: "check_first", kind: "venue", event: null, price: { kind: "unknown" },
    subtype: { id: "billiards" }, timing: { closesAt }, actions: { phone: "+1 973-951-4145" },
  });
  expect(pick?.copy.sentence).toContain(tip);
  expect(pick?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(Date.parse(pick!.timing.finishBy)).toBeLessThanOrEqual(Date.parse(page.request.backBy!));
});

it("keeps unreviewed game windows and searches outside the age, budget and return limits clear", async () => {
  const checks: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-31T19:20"], ["2027-01-01T21:30"], ["2027-01-02T01:35"], ["2027-01-02T22:20"],
    ["2027-01-03T00:15"], ["2027-01-04T02:10"], ["2027-01-11T20:00"],
    ["2027-01-05T19:40", { company: "family", youngestAge: 12 }],
    ["2027-01-05T21:50", { youngestAge: 20 }],
    ["2027-01-05T21:50", { budget: { kind: "free" } }],
    ["2027-01-05T21:50", { windowMinutes: 32 }],
    ["2027-01-05T21:50", { eventsOnly: true }],
  ];
  for (const [at, overrides] of checks) {
    const first = await nearbyGames(at, overrides);
    expect(first.items.some(item => item.name === name), at).toBe(false);
  }
});
