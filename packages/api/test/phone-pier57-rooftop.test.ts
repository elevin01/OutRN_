import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { evaluateHours } from "@outrn/facts";
import { handler } from "../../../deploy/beta/api.mjs";
import { catalogue } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { evaluateFeasibility } from "../../engine/src/feasibility.js";

const policies = new Map(readPolicies());
const name = "Pier 57 Rooftop Park";
const whitney = { lat: 40.73962, lon: -74.00811 };
const time = (at: string) => new Date(at + ":00-05:00");

async function request(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = time(at);
  const windowMinutes = options.windowMinutes ?? 50;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const query: RecommendationRequest = {
    areaId: "les", origin: whitney, travelMode: "walk", mood: "active", windowMinutes, backBy,
    company: "date", youngestAge: 25, taste: [{ interest: "outdoors", weight: 1 }], budget: { kind: "free" },
    ...options,
  };
  return handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(query),
  }));
}

async function picks(at: string, options?: Partial<RecommendationRequest>) {
  const response = await request(at, options);
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("offers the free rooftop walk after the holiday with its south gate and a group-specific idea", async () => {
  const at = "2027-01-02T21:50";
  const [pick] = await picks(at);
  expect(pick).toMatchObject({
    name, status: "ready", price: { kind: "free", evidence: "published" }, interests: ["outdoors"],
    timing: { closesAt: "2027-01-03T06:00:00.000Z" },
    actions: { websiteUrl: "https://pier57nyc.com/rooftop/" },
  });
  expect(pick?.copy.sentence).toContain("south gate by City Winery. The roof entrance faces Little Island.");
  expect(pick?.copy.sentence).toContain("a skyline light for each other to find");
  expect(new URL(pick!.actions.directionsUrl!).searchParams.get("destination")).toBe("40.7428914,-74.0091627");
  expect(Date.parse(pick!.timing.finishBy)).toBeLessThan(Date.parse("2027-01-03T03:40:00.000Z"));

  const [family] = await picks(at, { company: "family", youngestAge: 12 });
  expect(family?.name).toBe(name);
  expect(family?.copy.sentence).toContain("island’s concrete pots");
});

it("checks holiday uncertainty and keeps the rooftop out after close, short returns and outside the review window", async () => {
  const at = "2027-01-02T21:50";
  for (const slot of ["2026-12-31T21:50", "2027-01-01T00:10", "2027-01-01T21:50", "2027-01-02T00:10"]) {
    expect((await picks(slot)).some(item => item.name === name && item.status === "ready"), slot).toBe(false);
  }
  for (const slot of ["2027-01-03T00:44", "2027-01-03T01:00", "2027-01-11T21:50"]) {
    expect((await picks(slot)).some(item => item.name === name), slot).toBe(false);
  }
  expect((await picks(at, { backBy: "2027-01-03T03:05:00.000Z" })).some(item => item.name === name)).toBe(false);
  expect((await request(at, { origin: { lat: 40.7425, lon: -74.006 } })).status).toBe(400);
});

it("keeps the rooftop outdoors and applies the forecast when the engine has one", () => {
  const now = time("2027-01-02T21:50");
  const roof = catalogue(now, now, []).find(candidate => candidate.name === name)!;
  expect(roof.facts.indoor_outdoor?.value).toEqual({ value: "outdoor" });
  const hours = roof.facts.opening_hours!.value;
  const openAt = (at: string) => evaluateHours(hours, time(at), roof.timezone, roof.point).openNow;
  expect(openAt("2027-01-02T00:10")).toBeNull();
  expect(openAt("2027-01-02T08:30")).toBe(true);
  expect(openAt("2027-01-03T00:10")).toBe(true);
  expect(openAt("2027-01-03T01:00")).toBe(false);

  const visit = evaluateFeasibility(roof, {
    now, timezone: roof.timezone, origin: whitney, windowMinutes: 50, mode: "walk", budget: "free",
    mood: "active", weather: { temperatureF: 45, precipProbability: 90 },
  }, policies.get("waterfront")!);
  expect(visit).toMatchObject({ class: "check_first", unresolved: expect.arrayContaining(["RAIN_LIKELY"]) });
});
