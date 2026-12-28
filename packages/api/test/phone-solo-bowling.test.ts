import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function laneRequest(company: RecommendationRequest["company"], maxCents: number): RecommendationRequest {
  return {
    areaId: "yonkers", origin: { lat: 40.954, lon: -73.891 }, travelMode: "drive", windowMinutes: 120,
    categories: ["bowling"], mood: "active", company, youngestAge: 23,
    budget: { kind: "max", maxCents, currency: "USD" },
  };
}

function lane(company: RecommendationRequest["company"], maxCents: number, start = "2026-12-26T21:52") {
  const result = search(laneRequest(company, maxCents), new Date(start + ":00-05:00"), [], policies, false);
  return RecommendationResponse.parse(result).items.find(i => i.name === "Homefield Bowl");
}

async function phoneLane(company: RecommendationRequest["company"], maxCents: number) {
  const now = new Date("2027-01-02T21:52:00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const reply = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(laneRequest(company, maxCents)),
  }));
  expect(reply.status).toBe(200);
  return RecommendationResponse.parse(await reply.json()).items.find(i => i.name === "Homefield Bowl");
}

it.each(["2026-12-26T21:52", "2026-12-22T13:30"])("checks a solo hour against the lowest posted lane rate on %s", at => {
  expect(lane("alone", 1500, at)).toBeUndefined();
  expect(lane("alone", 2599, at)).toBeUndefined();
  const pick = lane("alone", 2600, at)!;
  expect(pick.status).toBe("check_first");
  expect(pick.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(pick.copy.sentence).toContain("seniors");
});

it.each(["date", "friends"] as const)("keeps the Saturday group special uncertain for %s", company => {
  const pick = lane(company, 1500)!;
  expect(pick.status).toBe("check_first");
  expect(pick.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
});

it.each([
  ["date", "$69.50–74.50"], ["friends", "$21.25–22.50"],
] as const)("only quotes the regular cash example within the per-person cap for %s", async (company, example) => {
  for (const amount of [1000, 3724]) {
    const pick = await phoneLane(company, amount);
    expect(pick?.status).toBe("check_first");
    expect(pick?.copy.sentence).toContain("914-969-5592");
    expect(pick?.copy.sentence).not.toContain("$");
    expect(pick?.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
    expect(pick?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  }
  const regular = await phoneLane(company, 3725);
  expect(regular?.copy.sentence).toContain(example);
  expect(regular?.copy.sentence).toContain("cash");
});

it("keeps the lower solo cash example conditional on eligibility and bringing shoes", async () => {
  expect(await phoneLane("alone", 2599)).toBeUndefined();
  const solo = await phoneLane("alone", 2600);
  expect(solo?.status).toBe("check_first");
  expect(solo?.copy.sentence).toContain("$26 cash");
  expect(solo?.copy.sentence).toContain("seniors");
  expect(solo?.copy.sentence).toContain("your own shoes");
  expect(solo?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});
