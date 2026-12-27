import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function will(day: string, { time = "14:00", minutes = 120, company = "family", youngestAge = 7, free = false } = {}) {
  const now = new Date(`${day}T${time}:00-05:00`);
  const result = search({
    areaId: "yonkers", origin: { lat: 40.951, lon: -73.842 }, travelMode: "walk",
    company, youngestAge, eventsOnly: true, windowMinutes: minutes, categories: ["bowling", "arcade", "activity"],
    backBy: new Date(+now + minutes * 60_000).toISOString(),
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
    taste: [{ interest: "games", weight: 1 }],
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
  for (const items of [
    will(day, { minutes: 90 }), will(day, { time: "14:29" }), will(day, { time: "15:30" }), will("2027-01-09"),
  ]) {
    expect(items.map(item => item.name)).toEqual([expect.stringContaining("seek-and-find")]);
  }
});

it("offers the weekday winter-animal drop-in for a short family outing without claiming a price", () => {
  const pick = will("2027-01-04", { time: "17:45", minutes: 75 })[0];
  expect(pick).toMatchObject({
    name: expect.stringContaining("winter-animal crafts"),
    status: "check_first", price: { kind: "unknown" }, timing: { usefulMinutes: 57 },
    event: { dropIn: true, lateEntry: true },
    actions: { websiteUrl: "https://www.ypl.org/event/hibernation-station-activities-124373" },
  });
  expect(pick?.copy.sentence).toContain("caregiver aged 13+");
  expect(pick?.caveats.map(caveat => caveat.code)).toEqual(["PRICE_UNKNOWN"]);
  expect(will("2027-01-04", { time: "17:45", minutes: 75, free: true })).toEqual([]);
});

it("omits the stations when the library is closed, the window is too short or the listing has ended", () => {
  expect(will("2026-12-31", { time: "16:10", minutes: 75 })[0]?.timing).toMatchObject({
    usefulMinutes: 41, finishBy: "2026-12-31T22:00:00.000Z",
  });
  for (const [day, time] of [
    ["2026-12-31", "16:25"], ["2026-12-31", "17:05"], ["2027-01-01", "14:00"],
    ["2027-01-18", "14:00"], ["2027-02-01", "14:00"],
  ]) {
    expect(will(day, { time, minutes: 75 })).toEqual([]);
  }
});
