import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const name = "Scenic Hudson RiverWalk Park at Tarrytown";
const evening = "Pierson Park RiverWalk";
const entrance = { lat: 41.0772294, lon: -73.8686198 };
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
  ["alone", "look out over the Hudson"],
  ["date", "pick a spot to pause together"],
  ["family", "spot the inland bend first"],
] as const)("offers the verified 11 pm RiverWalk section for %s", async (company, personalTip) => {
  const { items, request } = await choices("2027-01-02T21:50", { company, youngestAge: company === "family" ? 9 : 24 });
  const item = items.slice(0, 3).find(pick => pick.placeName === evening);
  expect(item).toMatchObject({
    status: "ready", location: entrance, price: { kind: "free", evidence: "published" },
    timing: { closesAt: "2027-01-03T04:00:00.000Z", travel: { mode: "walk" } },
  });
  expect(new URL(item!.actions.directionsUrl).searchParams.get("destination")).toBe("41.0772294,-73.8686198");
  expect(item?.copy.sentence).toContain("W Main");
  expect(item?.copy.sentence).toContain(personalTip);
  expect(item?.copy.sentence).toContain("Skip it if icy");
  expect(Date.parse(item!.timing.finishBy) + item!.timing.travel.minutes * 60_000).toBeLessThanOrEqual(Date.parse(request.backBy!));
  expect(items.some(pick => pick.placeName === name)).toBe(false);
});

it("offers the evening window without giving 6 pm as the trail's opening time", async () => {
  const { items } = await choices("2027-01-05T17:30", {
    company: "date", windowMinutes: 120, backBy: "2027-01-06T00:30:00.000Z",
  });
  const item = items.find(pick => pick.placeName === evening);
  expect(item?.reasons.find(reason => reason.code === "WAIT_FOR_OPENING")).toMatchObject({
    text: "confirmed hours from 6pm", params: {},
  });
  expect(item?.plan.find(step => step.kind === "arrive")?.text).toBe("Arrive around 6pm");
  expect(item?.copy.sentence).not.toContain("opens at 6pm");
  expect(item?.timing.closesAt).toBe("2027-01-06T04:00:00.000Z");
});

it("keeps the late route out of daytime, impractical and unreviewed searches", async () => {
  const checks: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-28T21:50"],
    ["2027-01-02T14:00"],
    ["2027-01-02T21:50", { backBy: "2027-01-03T03:12:00.000Z" }],
    ["2027-01-02T21:50", { eventsOnly: true }],
    ["2027-01-02T21:50", { origin: { lat: 41.039, lon: -73.868 } }],
    ["2027-01-02T22:50"],
    ["2027-01-02T23:01"],
    ["2027-01-11T21:50"],
  ];
  for (const [at, overrides] of checks) {
    const { items } = await choices(at, overrides);
    expect(items.some(item => item.placeName === evening), at).toBe(false);
  }
  expect((await choices("2027-01-10T21:50")).items[0]?.placeName).toBe(evening);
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
