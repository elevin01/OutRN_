import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function mercury(time: string, youngestAge: number, maxCents: number, feeds: unknown[] = []) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk", windowMinutes: 180,
    company: "friends", mood: "culture", youngestAge, taste: [{ interest: "live_music", weight: 1 }],
    budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date("2026-12-" + time + ":00-05:00"), feeds, policies, false)).items.filter(i => i.placeName === "Mercury Lounge");
}

it.each([
  ["22T17:15", "DINHO DINHO", "2026-12-22T23:00:00.000Z", 21, 1500],
  ["22T20:15", "The Streetlamp", "2026-12-23T02:00:00.000Z", 21, 1400],
  ["26T20:15", "Big Shrimp", "2026-12-27T02:00:00.000Z", 21, 2000],
  ["30T17:15", "DJR", "2026-12-30T23:00:00.000Z", 16, 1200],
] as const)("matches only the reachable Mercury Lounge bill on Dec %s", (time, act, startsAt, age, cents) => {
  const picks = mercury(time, age, cents);
  expect(picks).toMatchObject([{
    name: expect.stringContaining(act), status: "check_first", interests: ["live_music"],
    event: { startsAt, endsAt: null, lateEntry: false }, price: { minCents: cents, maxCents: null },
    ageLimit: { minAge: age }, copy: { sentence: expect.stringMatching(/Doors at .*photo ID.*fees/) },
  }]);
  expect(mercury(time, age - 1, cents)).toEqual([]);
  expect(mercury(time, age, cents - 1)).toEqual([]);
});

it("does not suggest arriving after doors or assume a weekly repeat", () => {
  expect(mercury("22T20:58", 23, 2500)).toEqual([]);
  expect(mercury("29T20:15", 23, 2500)).toEqual([]);
});

it("honors an independent calendar cancellation even for a short artist name", () => {
  const cancelled = {
    id: "other-djr", title: "DJR", start: "2026-12-30T23:00:00.000Z", status: "cancelled",
    place: { name: "Mercury Lounge", lat: 40.722, lon: -73.9868 }, url: "https://example.org/djr",
  };
  const feed = { time: Date.parse("2026-12-30T17:15:00-05:00"), source: "calendars", events: [cancelled] };
  expect(mercury("30T17:15", 21, 1500, [feed])).toEqual([]);
});

async function alanVuong(at: string, youngestAge = 16, maxCents = 2000, windowMinutes = 180) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify({
      areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
      company: "friends", youngestAge, mood: "culture", taste: [{ interest: "live_music", weight: 1 }],
      budget: { kind: "max", maxCents, currency: "USD" }, windowMinutes,
      backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items.find(i => i.name === "Alan Vuong");
}

it("offers the January bill to nearby friends aged 16+ with time to check tickets", async () => {
  const pick = await alanVuong("2027-01-08T17:15");
  expect(pick).toMatchObject({
    placeName: "Mercury Lounge", status: "check_first", interests: ["live_music"],
    event: { startsAt: "2027-01-08T23:00:00.000Z", endsAt: null, lateEntry: false },
    price: { minCents: 2000, maxCents: null }, ageLimit: { minAge: 16 },
  });
  expect(pick?.copy.sentence).toMatch(/Make Out City and Morning Silk.*Doors at 6 pm.*photo ID.*Check tickets and fees/);
});

it("omits the January bill for younger friends, a lower cap, a missed arrival, or a short return", async () => {
  for (const [at, age, cents, minutes] of [
    ["2027-01-08T17:15", 15, 2000, 180],
    ["2027-01-08T17:15", 16, 1999, 180],
    ["2027-01-08T17:58", 16, 2000, 180],
    ["2027-01-08T17:15", 16, 2000, 60],
    ["2027-01-07T17:15", 16, 2000, 180],
    ["2027-01-09T17:15", 16, 2000, 180],
  ] as const) {
    expect(await alanVuong(at, age, cents, minutes), `${at} ${age} ${cents} ${minutes}`).toBeUndefined();
  }
});
