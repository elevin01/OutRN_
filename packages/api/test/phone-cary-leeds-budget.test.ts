import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Cary Leeds Center for Tennis & Learning";

async function court(at: string, maxCents: number, company: RecommendationRequest["company"] = "date") {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    areaId: "bronx", origin: { lat: 40.852, lon: -73.88 }, travelMode: "transit",
    mood: "active", company, youngestAge: 23, taste: [{ interest: "games", weight: 1 }],
    budget: { kind: "max", currency: "USD", maxCents }, windowMinutes: 120,
    backBy: new Date(+now + 120 * 60_000).toISOString(),
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items.find(item => item.name === name);
}

it("rules out an unaffordable pair without making a quote for a feasible evening", async () => {
  const at = "2027-01-09T19:15";
  for (const cap of [1000, 2249]) expect(await court(at, cap), cap.toString()).toBeUndefined();
  const admitted = await court(at, 2250);
  expect(admitted).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
  expect(admitted?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  const friends = await court(at, 2000, "friends");
  expect(friends).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
});

it("uses the lower morning court floor while leaving the actual charge and court to check", async () => {
  const at = "2027-01-04T07:00";
  expect(await court(at, 1799)).toBeUndefined();
  expect(await court(at, 1800)).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
});
