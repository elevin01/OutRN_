import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const bowlero = "Bowlero White Plains";
const whitePlains = { areaId: "white_plains", origin: { lat: 41.0322, lon: -73.7648 } };
const yonkers = { areaId: "yonkers", origin: { lat: 40.9533, lon: -73.8455 } };

async function picks(at: string, budgetCents: number, request: RecommendationRequest) {
  const now = new Date(at + ":00-05:00");
  const respond = handler(policies, async () => [], () => now);
  const response = await respond(new Request("https://example.org/v1/recommendations", {
    method: "POST", body: JSON.stringify({
      ...request, travelMode: "drive", budget: { kind: "max", maxCents: budgetCents, currency: "USD" },
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("keeps a White Plains family’s $20 Christmas Eve picks within the posted prices", async () => {
  const request = { ...whitePlains, company: "family", youngestAge: 6, mood: "active", windowMinutes: 150 };
  const capped = await picks("2026-12-24T13:00", 2000, request);
  expect(capped.map(item => item.name)).not.toContain(bowlero);
  expect(capped).toContainEqual(expect.objectContaining({
    name: "Bryant-Mamaroneck Park", price: expect.objectContaining({ kind: "free" }),
  }));

  const more = await picks("2026-12-24T13:00", 2500, request);
  const lane = more.find(item => item.name === bowlero);
  expect(lane).toMatchObject({
    price: { kind: "paid", minCents: 2298, maxCents: 2298, per: "person" },
  });
  expect(lane?.copy.sentence).toContain("Let the kids choose a team name");
  expect(lane?.copy.sentence).toContain("Call 914-948-2677 to confirm the rate and lane wait");
});

it("keeps the Christmas evening lane as an option in Yonkers when the posted game and shoes fit", async () => {
  const request = { ...yonkers, company: "friends", youngestAge: 24, windowMinutes: 150 };
  const capped = await picks("2026-12-25T17:30", 2000, request);
  expect(capped.map(item => item.name)).not.toContain(bowlero);

  const lane = (await picks("2026-12-25T17:30", 3000, request)).find(item => item.name === bowlero);
  expect(lane).toMatchObject({
    name: bowlero, status: "check_first", price: { kind: "paid", minCents: 2298, evidence: "estimate" },
    timing: { closesAt: "2026-12-26T05:00:00.000Z" },
    copy: { action: "Check first" },
  });
  expect(lane?.copy.summary).toContain("$22.98 listed");
  expect(lane?.copy.sentence).toContain("Call 914-948-2677 to confirm the rate and lane wait");
  expect(lane?.caveats.map(note => note.code)).toContain("GAME_RATE_UNCONFIRMED");
  expect(lane?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
});
