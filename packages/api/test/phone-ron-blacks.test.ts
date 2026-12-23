import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function trivia(slot: string, free = false) {
  const request = {
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 },
    company: "friends", youngestAge: 24, windowMinutes: 180, eventsOnly: true,
    categories: ["bowling", "arcade", "activity"],
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
    taste: [{ interest: "games", weight: 1 }],
  };
  const now = new Date("2026-12-" + slot + ":00-05:00");
  const page = RecommendationResponse.parse(search(request, now, [], policies, false));
  return page.items.slice(0, 3).find(i => i.placeName === "Ron Blacks Beer Hall");
}

function openMic(slot: string, free = false) {
  const request = {
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, travelMode: "walk",
    company: "friends", youngestAge: 27, windowMinutes: 300, eventsOnly: true,
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 3000, currency: "USD" },
    taste: [{ interest: "live_music", weight: 1 }],
  };
  const now = new Date("2026-12-" + slot + ":00-05:00");
  const page = RecommendationResponse.parse(search(request, now, [], policies, false));
  return page.items.slice(0, 3).find(i => i.placeName === "Ron Blacks Beer Hall");
}

it.each([22, 29])("offers the Dec %i team trivia with unconfirmed admission under Games & play", (day) => {
  const item = trivia(`${day}T19:15`)!;
  expect(item).toMatchObject({
    name: expect.stringContaining("Paddy Tubz"), status: "check_first", price: { kind: "unknown" },
    event: { startsAt: `2026-12-${day + 1}T01:00:00.000Z`, endsAt: `2026-12-${day + 1}T02:30:00.000Z`, lateEntry: false },
  });
  expect(item.interests).toContain("games");
  expect(item.interests).not.toContain("live_music");
  expect(item.copy.sentence).toContain("914-358-5811");
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
});

it("omits trivia from Free, unreachable and unlisted-date searches", () => {
  expect(trivia("29T19:15", true)).toBeUndefined();
  expect(trivia("29T19:59")).toBeUndefined();
  expect(trivia("29T21:30")).toBeUndefined();
  expect(trivia("30T19:15")).toBeUndefined();
});

it("offers the dated Wednesday open mic without inventing admission or performer space", () => {
  const item = openMic("23T19:45")!;
  expect(item).toMatchObject({
    name: expect.stringContaining("house band"), status: "check_first", price: { kind: "unknown" },
    event: { startsAt: "2026-12-24T01:30:00.000Z", endsAt: "2026-12-24T05:00:00.000Z" },
  });
  expect(item.interests).toContain("live_music");
  expect(item.copy.sentence).toContain("914-358-5811");
  expect(item.copy.sentence).toContain("ask how sign-up works");
  expect(item.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
});

it("does not call the open mic free, keep it after midnight or infer a weekly repeat", () => {
  expect(openMic("23T19:45", true)).toBeUndefined();
  expect(openMic("24T00:00")).toBeUndefined();
  expect(openMic("30T19:45")).toBeUndefined();
});
