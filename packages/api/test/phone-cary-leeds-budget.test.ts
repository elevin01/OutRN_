import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Cary Leeds Center for Tennis & Learning";

async function court(at: string, maxCents: number, company: RecommendationRequest["company"] = "date", windowMinutes = 120) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    areaId: "bronx", origin: { lat: 40.852, lon: -73.88 }, travelMode: "transit",
    mood: "active", company, youngestAge: 23, taste: [{ interest: "games", weight: 1 }],
    budget: { kind: "max", currency: "USD", maxCents }, windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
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


it.each([
  ["2027-01-04T12:30", 120, 2500],
  ["2027-01-04T16:15", 120, 5250],
  ["2027-01-04T18:10", 170, 4400],
  ["2027-01-04T19:15", 120, 4400],
  ["2027-01-09T06:00", 120, 2000],
  ["2027-01-09T08:40", 125, 5250],
] as const)("uses the lowest published court rate the %s visit could touch", async (at, minutes, floor) => {
  expect(await court(at, floor - 1, "date", minutes)).toBeUndefined();
  const pick = await court(at, floor, "date", minutes);
  expect(pick).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
  expect(pick?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});
