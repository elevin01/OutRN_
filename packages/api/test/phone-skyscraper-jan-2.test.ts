import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const museum = "The Skyscraper Museum";
const battery = { lat: 40.7042, lon: -74.0152 };
const oculus = { lat: 40.7116, lon: -74.0114 };

async function choices(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = overrides.windowMinutes ?? 75;
  const request: RecommendationRequest = {
    areaId: "les", origin: battery, travelMode: "walk", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "date", youngestAge: 27, categories: ["museum"],
    budget: { kind: "free" }, taste: [{ interest: "museums", weight: 1 }], ...overrides,
  };
  const response = await handler(policies, async () => [], () => now)(new Request(
    "https://example.test/v1/recommendations", { method: "POST", body: JSON.stringify(request) },
  ));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["2027-01-02T16:45", { origin: oculus }],
  ["2027-01-02T17:05", { company: "family", youngestAge: 9, windowMinutes: 60 }],
  ["2027-01-02T17:10", { company: "alone", categories: [], windowMinutes: 60 }],
] satisfies [string, Partial<RecommendationRequest>][])("fits a free museum visit at %s", async (at, options) => {
  const { items, request } = await choices(at, options);
  const card = items[0];
  expect(card).toMatchObject({
    name: museum, status: "check_first", kind: "venue", event: null,
    price: { kind: "free", evidence: "published" }, location: { lat: 40.705711, lon: -74.017478 },
    timing: { closesAt: "2027-01-02T23:00:00.000Z" },
    plan: expect.arrayContaining([expect.objectContaining({ kind: "last_entry", at: "2027-01-02T22:30:00.000Z" })]),
    actions: { websiteUrl: "https://www.skyscraper.org/visit/", phone: "+1 212-945-6324" },
  });
  expect(card?.copy.sentence).toContain("Empire State Building");
  expect(card?.copy.sentence).toContain("Walk-ins usually welcome. Call to confirm Jan 2 walk-in space.");
  expect(Date.parse(card!.timing.arriveAt)).toBeLessThanOrEqual(Date.parse("2027-01-02T22:30:00.000Z"));
  expect(Date.parse(card!.timing.finishBy)).toBeLessThanOrEqual(Date.parse(card!.timing.closesAt!));
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("limits the visit to January 2 and keeps regular gallery access out of events-only searches", async () => {
  const scenarios: [string, Partial<RecommendationRequest>?][] = [
    ["2027-01-01T17:00"],
    ["2027-01-02T10:00", { windowMinutes: 50 }],
    ["2027-01-02T17:21"],
    ["2027-01-02T17:05", { origin: oculus, windowMinutes: 60 }],
    ["2027-01-02T16:45", { eventsOnly: true }],
    ["2027-01-03T17:00"],
    ["2027-01-09T13:00"],
  ];
  for (const [at, options] of scenarios) {
    const { items } = await choices(at, options);
    expect(items.some(item => item.placeName === museum), at).toBe(false);
  }
});
