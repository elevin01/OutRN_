import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

async function pub(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "yonkers", origin: { lat: 40.935, lon: -73.901 }, travelMode: "walk",
      company: "friends", youngestAge: 25, taste: [{ interest: "nightlife", weight: 1 }],
      windowMinutes: 150, backBy: new Date(+now + 150 * 60_000).toISOString(),
      budget: { kind: "max", maxCents: 3000, currency: "USD" }, ...options,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  const page = RecommendationResponse.parse(await response.json());
  return page.items.slice(0, 3).find(item => item.name === "Francey Brady’s");
}

it.each([
  ["2027-01-02T21:10", "2027-01-03T09:00:00.000Z"],
  ["2027-01-06T20:15", "2027-01-07T06:30:00.000Z"],
] as const)("uses the overlapping pub hours, with a call to confirm cover and entertainment at %s", async (at, closesAt) => {
  const item = await pub(at);
  expect(item).toMatchObject({
    kind: "venue", event: null, status: "check_first", price: { kind: "unknown" },
    timing: { closesAt }, actions: { phone: "914-226-8644" },
  });
  expect(item?.copy.sentence).toContain("whether the usual Wed karaoke or Thu–Sat DJs are on");
  expect(item?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "PRICE_UNKNOWN"]));
});

it("omits holiday carryover, weekday visits too close to the early close, expired hours and strict filters", async () => {
  for (const at of [
    "2026-12-31T20:00", "2027-01-01T20:00", "2027-01-02T00:30", "2027-01-07T01:05", "2027-01-11T20:00",
  ]) {
    expect(await pub(at), at).toBeUndefined();
  }
  expect(await pub("2027-01-06T20:15", { budget: { kind: "free" } })).toBeUndefined();
  expect(await pub("2027-01-06T20:15", { eventsOnly: true })).toBeUndefined();
  expect(await pub("2027-01-02T21:10", { company: "family", youngestAge: 12 })).toBeUndefined();
});
