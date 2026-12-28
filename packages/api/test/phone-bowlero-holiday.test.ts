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

it("rejects a low cap when the same posted game rate applies across midnight", async () => {
  const request = { ...whitePlains, company: "family", youngestAge: 7, mood: "active", windowMinutes: 135,
    backBy: "2026-12-27T01:25:00-05:00" };
  const at = "2026-12-26T23:10";
  const capped = await picks(at, 1000, request);
  expect(capped.some(item => item.name === bowlero)).toBe(false);

  const lane = (await picks(at, 2298, request)).find(item => item.name === bowlero);
  expect(lane).toMatchObject({
    status: "check_first", price: { kind: "paid", minCents: 2298, maxCents: 2298, per: "person", evidence: "estimate" },
  });
  expect(lane?.caveats.map(note => note.code)).toContain("GAME_RATE_UNCONFIRMED");
  expect(lane?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
});

it("lists the January family bowling special without promising the charge or a lane", async () => {
  const request = { ...whitePlains, company: "family", youngestAge: 7, mood: "active", windowMinutes: 120, eventsOnly: true };
  const findSpecial = (items: Awaited<ReturnType<typeof picks>>) => items.find(item => item.placeName === bowlero);
  for (const date of ["2027-01-02", "2027-01-03"]) {
    const item = findSpecial(await picks(`${date}T12:30`, 2500, request));
    expect(item).toMatchObject({
      status: "check_first", price: { kind: "paid", minCents: 2299, maxCents: null },
      event: { dropIn: true, startsAt: `${date}T16:00:00.000Z`, endsAt: `${date}T20:00:00.000Z` },
      actions: { websiteUrl: "https://www.bowlero.com/location/bowlero-white-plains/specials" },
    });
    expect(item?.copy.sentence).toContain("Listed $22.99 each with shoes. Walk-in only.");
    expect(item?.caveats.map(note => note.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
    expect(item?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
  }
  for (const at of ["2027-01-01T12:30", "2027-01-03T14:25", "2027-01-04T12:30"]) {
    expect(findSpecial(await picks(at, 2500, request)), at).toBeUndefined();
  }
  expect(findSpecial(await picks("2027-01-02T12:30", 2298, request))).toBeUndefined();

  const [first] = await picks("2027-01-03T13:20", 2299, { ...request, backBy: "2027-01-03T15:20:00-05:00" });
  expect(first?.placeName).toBe(bowlero);
});

it("offers one game on the two published January evenings with the charge and lane wait to check", async () => {
  const request = { ...whitePlains, company: "family", youngestAge: 7, mood: "active", windowMinutes: 135 };
  for (const day of ["02", "03"]) {
    const backBy = `2027-01-${day}T20:55:00-05:00`;
    const at = `2027-01-${day}T18:40`;
    const lane = (await picks(at, 2500, { ...request, backBy })).find(item => item.placeName === bowlero);
    expect(lane, day).toMatchObject({
      kind: "venue", event: null, status: "check_first",
      price: { kind: "paid", minCents: 2298, maxCents: 2298, per: "person", evidence: "estimate" },
    });
    expect(lane?.copy.sentence).toContain("confirm the rate and lane wait");
    expect(lane?.copy.sentence).toContain("Ask about age rules");
    expect(+new Date(lane!.timing.finishBy)).toBeLessThan(+new Date(backBy));
    expect((await picks(at, 2297, { ...request, backBy })).some(item => item.placeName === bowlero)).toBe(false);
  }
  for (const at of ["2026-12-31T18:40", "2027-01-01T18:40", "2027-01-04T18:40", "2027-01-03T23:35"]) {
    expect((await picks(at, 2500, request)).some(item => item.placeName === bowlero), at).toBe(false);
  }
  const saturday = "2027-01-02T23:10";
  const backBy = "2027-01-03T01:25:00-05:00";
  for (const budget of [1000, 2297]) {
    expect((await picks(saturday, budget, { ...request, backBy })).some(item => item.placeName === bowlero)).toBe(false);
  }
  expect((await picks("2027-01-03T00:10", 2500, request)).some(item => item.placeName === bowlero)).toBe(false);
});
