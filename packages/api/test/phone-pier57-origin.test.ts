import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const pierGate = { lat: 40.7428914, lon: -74.0091627 };
const pierRoof = { lat: 40.74355, lon: -74.01081 };
const subject = "Whitney Museum of American Art";
const backBy = "2027-01-02T01:00:00.000Z";

function tourFrom(origin: { lat: number; lon: number }, areaId = "les") {
  const now = new Date("2027-01-01T18:38:00-05:00");
  return handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      areaId, origin, travelMode: "walk", windowMinutes: 142, backBy, company: "date",
      youngestAge: 27, eventsOnly: true, taste: [{ interest: "art", weight: 1 }], budget: { kind: "free" },
    }),
  }));
}

it.each([
  [pierGate, { lat: 40.743, lon: -74.009 }],
  [pierRoof, { lat: 40.744, lon: -74.011 }],
])("plans from the actual rounded Pier 57 starting point", async (origin, rounded) => {
  const response = await tourFrom(origin);
  expect(response.status).toBe(200);
  const result = RecommendationResponse.parse(await response.json());
  expect(result.request).toMatchObject({ areaId: "les", origin: rounded, originIsDefault: false, backBy });
  const first = result.items[0]!;
  expect(first).toMatchObject({
    placeName: subject, status: "check_first", price: { kind: "free", evidence: "published" },
  });
  expect(Date.parse(first.timing.arriveAt)).toBeLessThanOrEqual(Date.parse(first.event!.startsAt));
  expect(Date.parse(first.timing.finishBy) + first.timing.travel.minutes * 60_000).toBeLessThanOrEqual(Date.parse(backBy));
});

it.each([
  ["Chelsea Market", { lat: 40.7421, lon: -74.0066 }, "les"],
  ["Hudson Yards", { lat: 40.7537, lon: -74.0021 }, "les"],
  ["Exchange Place", { lat: 40.7166, lon: -74.0337 }, "les"],
  ["Pier 57 with a mismatched service area", pierGate, "yonkers"],
] as const)("retains the origin validation for %s", async (_label, origin, areaId) => {
  const response = await tourFrom(origin, areaId);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: { code: "VALIDATION_FAILED", fields: [{ path: "origin", message: expect.stringMatching(/^outside /) }] },
  });
});
