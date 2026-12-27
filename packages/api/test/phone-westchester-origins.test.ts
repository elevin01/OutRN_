import { expect, it } from "vitest";
import { AreasResponse, RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const pleasantville = { lat: 41.134, lon: -73.791 };
const irvington = { lat: 41.041, lon: -73.871 };

function request(at: string, options: Partial<RecommendationRequest>) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  return serve(new Request("https://example.org/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      travelMode: "walk", windowMinutes: 75, backBy: new Date(+now + 75 * 60_000).toISOString(),
      youngestAge: 26, ...options,
    }),
  }));
}

it("advertises both villages as separate phone starting points", async () => {
  const serve = handler(policies, async () => []);
  const response = await serve(new Request("https://example.org/v1/areas"));
  const { areas, defaultAreaId } = AreasResponse.parse(await response.json());
  expect(defaultAreaId).toBe("yonkers");
  expect(areas).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: "pleasantville", name: "Pleasantville", defaultTravelMode: "drive" }),
    expect.objectContaining({ id: "irvington", name: "Irvington", defaultTravelMode: "drive" }),
  ]));
});

it("keeps the Pleasantville device origin for a short New Year's Day game", async () => {
  const options = {
    areaId: "pleasantville", origin: pleasantville, company: "friends", mood: "active", eventsOnly: true,
    budget: { kind: "max", maxCents: 2000, currency: "USD" },
  } satisfies Partial<RecommendationRequest>;
  const response = await request("2027-01-01T14:00", options);
  expect(response.status).toBe(200);
  const page = RecommendationResponse.parse(await response.json());
  expect(page.request).toMatchObject({ origin: pleasantville, originIsDefault: false });
  expect(page.items[0]).toMatchObject({
    name: expect.stringContaining("table tennis best-of-five"),
    price: { kind: "paid", minCents: 2000 }, timing: { travel: { minutes: 7 }, usefulMinutes: 51 },
    copy: { sentence: expect.stringContaining("about table space") },
  });
  const tournament = await request("2026-12-28T14:30", { ...options, eventsOnly: false });
  expect(RecommendationResponse.parse(await tournament.json()).items).toEqual([]);
});

it("restores regular Pleasantville drop-in with January prices and the same venue link", async () => {
  const options = {
    areaId: "pleasantville", origin: pleasantville, company: "friends", mood: "active", categories: ["activity"],
    budget: { kind: "max", maxCents: 2000, currency: "USD" },
  } satisfies Partial<RecommendationRequest>;
  const tennis = async (at: string, maxCents: number, overrides: Partial<RecommendationRequest> = {}) => {
    const response = await request(at, { ...options, budget: { ...options.budget, maxCents }, ...overrides });
    expect(response.status).toBe(200);
    return RecommendationResponse.parse(await response.json()).items;
  };
  const [december] = await tennis("2026-12-30T17:00", 1500);
  const [january] = await tennis("2027-01-02T17:00", 2000);
  expect(december).toMatchObject({ name: "Westchester Table Tennis Center", price: { minCents: 1500, maxCents: 1500 } });
  expect(january).toMatchObject({
    kind: "venue", name: december!.name, placeId: december!.placeId, status: "ready",
    price: { kind: "paid", minCents: 2000, maxCents: 2000 },
    timing: { travel: { minutes: 7 }, usefulMinutes: 46 }, copy: { sentence: expect.stringContaining("Check table space") },
  });
  const [youth] = await tennis("2027-01-02T17:00", 1500, { company: "alone", youngestAge: 19 });
  expect(youth).toMatchObject({ placeId: january!.placeId, price: { minCents: 1500, maxCents: 1500 } });
  expect(youth?.copy.sentence).toContain("practice partner");
  for (const items of [
    await tennis("2027-01-02T17:00", 1999),
    await tennis("2027-01-02T17:00", 1500, { company: "family", youngestAge: 11 }),
    await tennis("2027-01-02T17:00", 2000, { eventsOnly: true }),
    await tennis("2027-01-02T21:40", 2000),
    await tennis("2027-01-11T17:00", 2000),
  ]) expect(items.some(item => item.placeName === "Westchester Table Tennis Center" || item.name === "Westchester Table Tennis Center")).toBe(false);
});

it("fits an Irvington date before the game-library cutoff and rejects faraway device fixes", async () => {
  const options = {
    areaId: "irvington", origin: irvington, company: "date", categories: ["activity"],
    budget: { kind: "max", maxCents: 1000, currency: "USD" },
  } satisfies Partial<RecommendationRequest>;
  const response = await request("2027-01-03T14:00", options);
  expect(response.status).toBe(200);
  const page = RecommendationResponse.parse(await response.json());
  expect(page.request).toMatchObject({ origin: irvington, originIsDefault: false });
  expect(page.items[0]).toMatchObject({
    name: "New Kawaii", status: "check_first", price: { kind: "paid", minCents: 1000 },
    timing: { travel: { minutes: 3 }, usefulMinutes: 54 },
  });
  const late = await request("2027-01-03T17:05", options);
  expect(RecommendationResponse.parse(await late.json()).items).toEqual([]);
  for (const [areaId, origin] of [["pleasantville", irvington], ["irvington", pleasantville]] as const) {
    const far = await request("2027-01-03T14:00", { ...options, areaId, origin });
    expect(far.status).toBe(400);
    expect(await far.json()).toMatchObject({ error: { code: "VALIDATION_FAILED", message: expect.stringContaining("outside") } });
  }
});
