import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { guideEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
function music(time: string, maxCents: number, youngestAge = 23, windowMinutes = 240) {
  const results = search({
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, windowMinutes, eventsOnly: true,
    company: "friends", youngestAge, taste: [{ interest: "live_music", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(time + "-05:00"), [], policies, false);
  return RecommendationResponse.parse(results).items;
}

it("offers the Pelham double bill only with enough time and budget, without promising tickets", () => {
  const ramble = (max: number, minutes = 240) =>
    music("2026-12-30T18:10:00", max, 19, minutes).find(i => i.name.includes("Holiday Ramble"));
  expect(ramble(2499)).toBeUndefined();
  expect(ramble(2500, 180)).toBeUndefined();
  const show = ramble(2500)!;
  expect(show).toMatchObject({
    status: "check_first", placeName: "The Picture House Pelham",
    event: { startsAt: "2026-12-31T00:00:00.000Z", endsAt: "2026-12-31T03:00:00.000Z" },
  });
  expect(show.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
});

it("keeps the tavern's six dates distinct, including the DJ night and midnight finish", () => {
  const gigs = (now: string) => guideEvents(new Date(now), "white_plains").filter(e => e.id.startsWith("gig:north-street:"));
  const dates = gigs("2026-12-20T12:00:00Z");
  expect(dates.map(e => e.start)).toEqual([
    "2026-12-27T00:00:00.000Z", "2027-01-01T02:00:00.000Z", "2027-01-09T00:00:00.000Z",
    "2027-01-10T00:00:00.000Z", "2027-01-16T00:00:00.000Z", "2027-01-17T00:00:00.000Z",
  ]);
  expect(new Set(dates.map(e => e.url)).size).toBe(6);
  expect(dates[1]!.end).toBe("2027-01-01T05:00:00.000Z");
  expect(dates[3]!.kinds).toEqual(["nightlife"]);
  const disco = music("2027-01-09T18:10:00", 2500).find(i => i.name.includes("Lady Tita"))!;
  expect(disco.interests).toContain("nightlife");
  expect(disco.interests).not.toContain("live_music");
  expect(dates.filter(e => e.kinds?.includes("live_music"))).toHaveLength(5);
  expect(gigs("2027-01-17T03:00:00Z")).toEqual([]);
});

it("avoids guesses about tavern entry, price, late arrivals and repeat dates", () => {
  const tavern = (time: string, max = 2500, age = 23) => music(time, max, age).find(i => i.placeName === "North Street Tavern");
  const now = "2027-01-08T18:10:00";
  const pick = tavern(now)!;
  expect(pick.status).toBe("check_first");
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(tavern(now, 0)).toBeUndefined();
  expect(tavern(now, 2500, 19)).toBeUndefined();
  expect(tavern("2027-01-08T19:01:00")).toBeUndefined();
  expect(music("2027-01-22T18:10:00", 2500).some(i => i.name.includes("Deep Cover Band"))).toBe(false);
});
