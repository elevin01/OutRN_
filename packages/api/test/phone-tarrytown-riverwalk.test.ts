import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const name = "Scenic Hudson RiverWalk Park at Tarrytown";
const policies = new Map(readPolicies());

async function choices(at: string, extras: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    // Irvington is the closest beta area from the Tarrytown station device origin.
    areaId: "irvington", origin: { lat: 41.077, lon: -73.865 }, travelMode: "walk",
    mood: "active", taste: [{ interest: "outdoors", weight: 1 }],
    company: "alone", youngestAge: 24, windowMinutes: 60, budget: { kind: "free" },
    backBy: new Date(+now + 60 * 60_000).toISOString(), ...extras,
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["alone", 24, "photo of the Cuomo Bridge"],
  ["family", 9, "spot the bridge towers"],
] as const)("offers a daytime riverside walk for %s with a realistic return time", async (company, youngestAge, copy) => {
  const { items, request } = await choices("2027-01-02T14:00", { company, youngestAge });
  const item = items.slice(0, 3).find(item => item.placeName === name);
  expect(item).toMatchObject({ status: "ready", price: { kind: "free" } });
  expect(item?.copy.sentence).toContain(copy);
  expect(item?.copy.sentence).toContain("paved esplanade");
  expect(item?.plan.find(step => step.kind === "back_by")?.at).toBe(request.backBy);
  expect(Date.parse(item!.timing.finishBy)).toBeLessThan(Date.parse(request.backBy!));
});

it("keeps the walk through its last reviewed day", async () => {
  const { items } = await choices("2027-01-10T13:30");
  expect(items.map(item => item.placeName)).toContain(name);
});

it.each([
  ["before source check", "2026-12-26T14:00", {}],
  ["after sunset", "2027-01-04T18:00", {}],
  ["too far on foot", "2027-01-02T14:00", { origin: { lat: 41.039, lon: -73.868 } }],
  ["return deadline too short", "2027-01-02T14:00", { backBy: "2027-01-02T19:21:00.000Z" }],
  ["after guide expiry", "2027-01-11T13:30", {}],
] as const)("excludes the walk %s", async (_description, at, extras) => {
  const { items } = await choices(at, extras);
  expect(items.map(item => item.placeName)).not.toContain(name);
});
