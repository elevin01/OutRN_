import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { guideEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
const broadway = "Sing Broadway songs together at The Ark";

async function irvingtonOutings(at: string, windowMinutes: number, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.org/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "irvington", origin: { lat: 41.0396, lon: -73.8727 }, travelMode: "drive",
      company: "date", youngestAge: 42, taste: [{ interest: "theatre", weight: 1 }],
      budget: { kind: "max", maxCents: 3600, currency: "USD" },
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      ...overrides,
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("offers a Broadway sing-along among the first three Irvington date suggestions", async () => {
  const items = await irvingtonOutings("2027-01-09T18:55", 150);
  const show = items.slice(0, 3).find(item => item.name === broadway);
  expect(show).toMatchObject({
    placeName: "The Ark at Shames JCC", status: "check_first", interests: ["theatre"],
    event: { startsAt: "2027-01-10T00:30:00.000Z", endsAt: "2027-01-10T02:00:00.000Z", lateEntry: null },
    price: { kind: "paid", minCents: 2500, maxCents: null, per: "person", evidence: "published" },
    actions: { websiteUrl: "https://register.thearkevents.org/events/EVT1153" },
    timing: { usefulMinutes: 90, finishBy: "2027-01-10T02:00:00.000Z" },
  });
  expect(show?.copy.sentence).toContain("original cast recordings");
  expect(show?.reasons.map(reason => reason.code)).toContain("TASTE_MATCH");
  expect(show?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
});

it("omits the sing-along without enough budget or time, for kids, and after its date", async () => {
  const at = "2027-01-09T18:55";
  const hasShow = (items: Awaited<ReturnType<typeof irvingtonOutings>>) =>
    items.some(item => item.name === broadway);
  expect(hasShow(await irvingtonOutings(at, 150, { budget: { kind: "max", maxCents: 2499, currency: "USD" } }))).toBe(false);
  expect(hasShow(await irvingtonOutings(at, 90))).toBe(false);
  expect(hasShow(await irvingtonOutings(at, 150, { company: "family", youngestAge: 10 }))).toBe(false);
  expect(hasShow(await irvingtonOutings("2027-01-09T19:30", 150))).toBe(false);
  expect(hasShow(await irvingtonOutings("2027-01-10T18:55", 150))).toBe(false);
});

it("fits the Elmsford dinner set without calling it free or promising a table", async () => {
  const at = "2027-01-09T18:30";
  const search = (time: string, minutes: number, budget: RecommendationRequest["budget"]) =>
    irvingtonOutings(time, minutes, {
      origin: { lat: 41.053, lon: -73.823 }, travelMode: "walk", eventsOnly: true, company: "friends",
      taste: [{ interest: "live_music", weight: 1 }], budget,
    });
  const isDinnerSet = (item: Awaited<ReturnType<typeof search>>[number]) =>
    item.placeName === "Rini’s Restaurant & Wine Bar";
  const cap = { kind: "max", maxCents: 4500, currency: "USD" } as const;
  const pick = (await search(at, 230, cap)).slice(0, 3).find(isDinnerSet);
  expect(pick).toMatchObject({
    name: "Hear the Streets of the Bronx Band over dinner at Rini’s", status: "check_first",
    event: { startsAt: "2027-01-10T00:00:00.000Z", endsAt: "2027-01-10T03:00:00.000Z", lateEntry: null },
    price: { kind: "unknown" }, timing: { finishBy: "2027-01-10T03:00:00.000Z" },
  });
  expect(pick?.copy.sentence).toContain("No cover with dinner");
  expect(pick?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect((await search(at, 230, { kind: "free" })).some(isDinnerSet)).toBe(false);
  expect((await search(at, 180, cap)).some(isDinnerSet)).toBe(false);
  expect((await search("2027-01-09T18:58", 230, cap)).some(isDinnerSet)).toBe(false);
  expect((await search("2027-01-10T18:30", 230, cap)).some(isDinnerSet)).toBe(false);
});

it("shows the Tarrytown jazz jam with a cost check and keeps it out of free searches", async () => {
  const jam = (budget: RecommendationRequest["budget"], at = "2027-01-03T19:25", minutes = 185) =>
    irvingtonOutings(at, minutes, {
      origin: { lat: 41.075, lon: -73.861 }, travelMode: "walk", company: "friends", eventsOnly: true,
      taste: [{ interest: "live_music", weight: 1 }], budget,
    }).then(items => items.slice(0, 3).find(item => item.name.includes("David Janeway")));
  const max = { kind: "max", maxCents: 2000, currency: "USD" } as const;
  const pick = await jam(max);
  expect(pick).toMatchObject({
    status: "check_first", price: { kind: "unknown" },
    event: { startsAt: "2027-01-04T01:00:00.000Z", endsAt: "2027-01-04T03:00:00.000Z", lateEntry: null },
  });
  expect(pick?.copy.sentence).toContain("$10");
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("PRICE_UNKNOWN");
  expect(await jam({ kind: "free" })).toBeUndefined();
  expect(await jam(max, "2027-01-03T19:25", 70)).toBeUndefined();
  expect(await jam(max, "2027-01-03T19:58")).toBeUndefined();
  expect(await jam(max, "2027-01-10T19:25")).toBeUndefined();
});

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

it("shows the Scarsdale gig for an adult music plan with time to arrive and calls out unverified entry", () => {
  const searchTime = "2027-01-02T20:15:00";
  const pick = (time = searchTime, windowMinutes = 240, youngestAge = 31) => {
    const result = search({
      areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, windowMinutes,
      company: "friends", youngestAge, taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "free" },
    }, new Date(time + "-05:00"), [], policies, false);
    return RecommendationResponse.parse(result).items.slice(0, 3).find(i => i.placeName === "Jackie B’s");
  };

  expect(pick()).toMatchObject({
    status: "check_first", price: { kind: "free", evidence: "published" },
    ageLimit: { minAge: 21, evidence: "estimate" },
    event: { startsAt: "2027-01-03T02:00:00.000Z", endsAt: "2027-01-03T05:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://curtiswinchester.com/calendar/" },
    caveats: [expect.objectContaining({ code: "ADMISSION_UNKNOWN" })],
    reasons: expect.arrayContaining([expect.objectContaining({ code: "TASTE_MATCH" })]),
  });
  expect(pick(searchTime, 180)).toBeUndefined();
  expect(pick(searchTime, 240, 19)).toBeUndefined();
  expect(pick("2027-01-02T20:58:00")).toBeUndefined();
  expect(pick("2027-01-09T20:15:00")).toBeUndefined();
  expect(guideEvents(new Date("2027-01-03T05:00:00Z"), "bronxville")
    .some(e => e.id.startsWith("gig:jackie-bs-parris:"))).toBe(false);
});
