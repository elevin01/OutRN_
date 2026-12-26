import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { stableId } from "../../../deploy/beta/catalog.mjs";

const policies = new Map(readPolicies());

function will(day: string, { time = "14:00", minutes = 120, company = "family", youngestAge = 7, free = false, dismissStation = true } = {}) {
  const now = new Date(`${day}T${time}:00-05:00`);
  const result = search({
    areaId: "yonkers", origin: { lat: 40.951, lon: -73.842 }, travelMode: "walk",
    company, youngestAge, eventsOnly: true, windowMinutes: minutes, categories: ["bowling", "arcade", "activity"],
    backBy: new Date(+now + minutes * 60_000).toISOString(),
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
    taste: [{ interest: "games", weight: 1 }],
    // One outing per place: exercise the timed program when the ready station
    // has been explicitly dismissed, as well as the unmodified slate below.
    ...(dismissStation && { dismissedIds: [stableId("local_guide/will-winter-station:" + day)] }),
  }, now, [], policies, false);
  return RecommendationResponse.parse(result).items.filter(i => i.placeName === "Grinton I. Will Library");
}

it.each([
  ["2026-12-26", "puzzles", "122297"],
  ["2026-12-29", "puzzles", "122298"],
  ["2026-12-30", "LEGO", "122301"],
  ["2026-12-31", "crafts", "122302"],
  ["2027-01-02", "puzzles", "122299"],
])("offers the dated %s kids’ session under Games & play without assuming free entry", (day, activity, id) => {
  const cards = will(day);
  expect(cards).toHaveLength(1);
  const item = cards[0]!;
  expect(item).toMatchObject({
    name: expect.stringContaining(activity), status: "check_first", price: { kind: "unknown" },
    event: { startsAt: day + "T19:30:00.000Z", endsAt: day + "T20:30:00.000Z", lateEntry: false },
  });
  expect(item.actions.websiteUrl).toContain("https://www.ypl.org/event/");
  expect(item.actions.websiteUrl).toMatch(new RegExp("-" + id + "$"));
  expect(item.copy.sentence).toContain("caregiver aged 13+");
  expect(item.copy.sentence).toContain("914-771-9616");
  expect(item.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(will(day, { free: true })).toEqual([]);
});

it("respects supervision, the full round trip and the end of school-break programming", () => {
  const day = "2026-12-29";
  expect(will(day, { company: "friends", youngestAge: 24 })).toEqual([]);
  expect(will(day, { company: "alone", youngestAge: 8 })).toEqual([]);
  expect(will(day, { company: "alone", youngestAge: 9 })).toHaveLength(1);
  expect(will(day, { minutes: 90 })).toEqual([]);
  expect(will(day, { time: "14:29" })).toEqual([]);
  expect(will(day, { time: "15:30" })).toEqual([]);
  expect(will("2027-01-09")).toEqual([]);
});

it("keeps the ready free station ahead of the unconfirmed timed session without duplicating the library", () => {
  const day = "2026-12-29";
  const options = { dismissStation: false };
  expect(will(day, options)).toMatchObject([{
    name: "Play a winter seek-and-find and make a craft at Will Library", status: "ready", price: { kind: "free" },
  }]);
  expect(will(day, { ...options, free: true })).toHaveLength(1);
  expect(will(day, { ...options, company: "alone", youngestAge: 8 })).toEqual([]);
});
