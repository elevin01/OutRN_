import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { evaluateHours } from "@outrn/facts";
import { handler } from "../../../deploy/beta/api.mjs";
import { catalogue } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { evaluateFeasibility } from "../../engine/src/feasibility.js";

const policies = new Map(readPolicies());
const name = "Winter Garden at Brookfield Place";
const origin = { lat: 40.71188, lon: -74.01118 };
const time = (at: string) => new Date(at + ":00-05:00");

async function picks(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = time(at);
  const windowMinutes = options.windowMinutes ?? 55;
  const request: RecommendationRequest = {
    areaId: "les", origin, travelMode: "walk", company: "alone", youngestAge: 27,
    budget: { kind: "free" }, taste: [{ interest: "museums", weight: 1 }],
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(), ...options,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("offers a free late indoor stop with the public street entrance and company-specific copy", async () => {
  const [walk] = await picks("2027-01-02T21:50");
  expect(walk).toMatchObject({
    name, status: "ready", price: { kind: "free", evidence: "published" }, timing: { closesAt: null },
    actions: { websiteUrl: "https://www.bfplny.com/attractions/the-winter-garden/" },
  });
  expect(walk?.copy.sentence).toContain("palms line up under the glass vault");
  expect(new URL(walk!.actions.directionsUrl!).searchParams.get("destination")).toBe("40.7130541,-74.0145685");
  expect(Date.parse(walk!.timing.finishBy) + walk!.timing.travel.minutes * 60_000).toBeLessThanOrEqual(
    Date.parse("2027-01-03T03:45:00.000Z"),
  );
  const [family] = await picks("2026-12-29T20:45", { company: "family", youngestAge: 9 });
  expect(family).toMatchObject({ name, status: "ready" });
  expect(family?.copy.sentence).toContain("Count the tall palms");
});

it("omits unconfirmed access, infeasible returns, event-only requests and expired guide claims", async () => {
  for (const slot of [
    "2026-12-28T21:50", "2026-12-31T21:50", "2027-01-01T21:50", "2027-01-02T00:15",
    "2027-01-03T00:52", "2027-01-03T02:00", "2027-01-11T21:50",
  ]) {
    expect((await picks(slot)).some(item => item.name === name), slot).toBe(false);
  }
  const at = "2027-01-02T21:50";
  expect((await picks(at, { backBy: "2027-01-03T03:05:00.000Z" })).some(item => item.name === name)).toBe(false);
  expect((await picks(at, { eventsOnly: true })).some(item => item.name === name)).toBe(false);
});

it("cautions about entry after midnight without advertising a closing time for the atrium", async () => {
  const stop = (await picks("2027-01-03T00:15")).find(item => item.name === name);
  expect(stop).toMatchObject({ status: "check_first", timing: { closesAt: null } });
  expect(stop?.caveats).toEqual(expect.arrayContaining([expect.objectContaining({ code: "LATE_ENTRY_UNCERTAIN" })]));
  expect(Date.parse(stop!.timing.finishBy)).toBeLessThanOrEqual(Date.parse("2027-01-03T06:00:00.000Z"));
});

it("scopes the route hours without a venue closing claim, and keeps the activity indoors", () => {
  const now = time("2027-01-02T21:50");
  const garden = catalogue(now, now, []).find(candidate => candidate.name === name)!;
  expect(garden.facts.indoor_outdoor?.value).toEqual({ value: "indoor" });
  const hours = garden.facts.opening_hours!.value;
  const access = (at: string) => evaluateHours(hours, time(at), garden.timezone, garden.point);
  expect(access("2027-01-02T00:30").openNow).toBeNull();
  expect(access("2027-01-02T05:00").openNow).toBe(true);
  expect(access("2027-01-03T00:30")).toMatchObject({ openNow: true, closeUnconfirmed: true });
  expect(access("2027-01-03T01:00").openNow).toBeNull();
  expect(evaluateFeasibility(garden, {
    now, timezone: garden.timezone, origin, mode: "walk", windowMinutes: 55,
    company: "alone", budget: "free", weather: { temperatureF: 40, precipProbability: 90 },
  }, policies.get("attraction")!).class).toBe("ready");
});
