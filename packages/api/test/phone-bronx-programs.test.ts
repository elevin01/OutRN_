import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { bronxPrograms } from "../../ingest/src/bronx-programs.js";
import { eventInputSchema } from "../../ingest/src/events.js";
import { guideEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
const zoo = { lat: 40.8535, lon: -73.8733 };
const garden = { lat: 40.8625, lon: -73.8774 };
const waveHill = { lat: 40.898, lon: -73.9114 };
const riverdale = { lat: 40.8876, lon: -73.905 };

function nearby(at: string, origin: typeof zoo, options: Partial<RecommendationRequest> = {}) {
  return search({
    areaId: "bronx", origin, travelMode: "walk", company: "friends", youngestAge: 26,
    windowMinutes: 180, eventsOnly: true, ...options,
  }, new Date(at + "-05:00"), [], policies, false).items;
}

it("loads each published session once, scoped to the Bronx and retired at its end", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  const rows = bronxPrograms(now).map(row => eventInputSchema.parse(row));
  const ids = rows.map(row => row.id).sort();
  expect(new Set(ids).size).toBe(ids.length);
  expect(guideEvents(now, "bronx").filter(row => ids.includes(row.id)).map(row => row.id).sort()).toEqual(ids);
  expect(guideEvents(now, "yonkers").some(row => ids.includes(row.id))).toBe(false);
  expect(rows.some(row => row.start.startsWith("2027-01-01"))).toBe(false);
  expect(rows.filter(row => row.id.startsWith("bronx:lanterns:"))).toHaveLength(8);
  expect(rows.filter(row => row.id.startsWith("bronx:train-show:"))).toHaveLength(6);
  expect(bronxPrograms(new Date("2027-02-28T18:45:00Z"))).toEqual([]);
});

it("shows evening lanterns after dark, with a separate last gate time and no ticket guarantee", () => {
  const lights = (at: string) => nearby(at, zoo, { mood: "active" }).find(item => item.name.includes("lantern trail walk"));
  expect(lights("2026-12-26T18:00")).toMatchObject({
    status: "check_first", callToAction: "book", price: { kind: "paid" },
    event: { startsAt: "2026-12-26T21:30:00.000Z", entryCutoffAt: "2026-12-27T01:00:00.000Z",
      endsAt: "2026-12-27T02:00:00.000Z", lateEntry: true, dropIn: true },
    copy: { summary: expect.stringContaining("4:30pm–9pm, admission required") },
    actions: { websiteUrl: "https://bronxzoo.com/holiday-lights/tickets" },
  });
  expect(lights("2026-12-26T19:58")).toBeUndefined();
  expect(lights("2027-01-01T18:00")).toBeUndefined();
});

it("offers the model trains as a timed visit and keeps the actual trio, set starts, and Garden gate", () => {
  const show = (at: string) => nearby(at, garden, { mood: "culture" })
    .find(item => item.name.includes("Holiday Train Show"));
  const saturday = show("2026-12-26T18:00");
  expect(saturday).toMatchObject({
    name: expect.stringContaining("See model trains"),
    status: "check_first", callToAction: "book", price: { kind: "unknown" }, interests: ["museums", "festivals"],
    event: { dropIn: true, entryCutoffAt: "2026-12-27T00:00:00.000Z", endsAt: "2026-12-27T01:00:00.000Z" },
    copy: { summary: expect.stringContaining("5pm–8pm, admission required"), sentence: expect.stringContaining("Skyler Floe Trio") },
  });
  expect(saturday?.copy.sentence).toContain("5:15, 6:15 or 7:15");
  expect(show("2026-12-27T18:00")?.copy.sentence).toContain("Samantha Louise Trio");
  expect(show("2026-12-26T18:59")).toBeUndefined();
  expect(show("2026-12-31T18:00")).toBeUndefined();
});

it("keeps a brief exhibition visit between sets without advertising it as a feasible gig", () => {
  const at = "2026-12-27T17:16";
  const request = {
    windowMinutes: 60, backBy: "2026-12-27T23:16:00.000Z", mood: "culture",
    taste: [{ interest: "live_music", weight: 1 }],
  } satisfies Partial<RecommendationRequest>;
  const train = nearby(at, garden, request).find(item => item.name.includes("Holiday Train Show"));
  expect(Date.parse(train!.timing.arriveAt)).toBeGreaterThan(Date.parse("2026-12-27T22:15:00.000Z"));
  expect(Date.parse(train!.timing.finishBy)).toBeLessThan(Date.parse("2026-12-27T23:15:00.000Z"));
  expect(train?.reasons.map(reason => reason.code)).not.toContain("TASTE_MATCH");
  expect(train?.copy.sentence).toContain("check that your visit fits");
  expect(nearby(at, garden, { ...request, categories: ["live_music"] })).toEqual([]);
});

it("applies Wave Hill's Thursday discount and early close only to the published visit", () => {
  const free = (at: string) => nearby(at, waveHill, { budget: { kind: "free" } })
    .find(item => item.name.includes("Dots and Loops"));
  expect(free("2026-12-31T12:15")).toMatchObject({
    interests: ["art"], price: { kind: "free" }, event: { dropIn: true, endsAt: "2026-12-31T19:30:00.000Z" },
    copy: { summary: expect.stringContaining("drop in 10am–2:30pm") },
  });
  expect(free("2026-12-30T12:15")).toBeUndefined();
  expect(free("2026-12-31T14:30")).toBeUndefined();
  const art = (family: boolean) => nearby("2027-01-03T11:00", waveHill,
    family ? { company: "family", youngestAge: 8 } : {}).find(item => item.name.includes("2027 calendar"));
  expect(art(true)?.event).toMatchObject({ dropIn: true, endsAt: "2027-01-03T18:00:00.000Z" });
  expect(art(false)).toBeUndefined();
});

it("distinguishes the guided walk, birding class and Riverdale meetups from drop-in activities", () => {
  const walk = (at: string) => nearby(at, waveHill, { mood: "active" }).find(item => item.name.includes("winter garden"));
  expect(walk("2027-01-17T12:30")?.event).toMatchObject({ lateEntry: false, startsAt: "2027-01-17T18:00:00.000Z" });
  expect(walk("2027-01-17T13:05")).toBeUndefined();
  expect(nearby("2027-01-10T09:00", waveHill, { mood: "active" }).find(item => item.name.includes("Ryan Mandelbaum")))
    .toMatchObject({ status: "check_first", price: { kind: "paid" }, event: { lateEntry: false } });
  const jam = (at: string) => nearby(at, riverdale, { windowMinutes: 240 }).find(item => item.name.includes("bluegrass jam"));
  expect(jam("2027-01-09T10:30")).toMatchObject({
    status: "check_first", price: { kind: "unknown" }, event: { lateEntry: false }, interests: ["live_music"],
  });
  expect(jam("2027-01-16T10:30")).toBeUndefined();
  expect(jam("2027-01-23T10:30")).toBeDefined();
  expect(nearby("2027-01-11T18:30", riverdale).find(item => item.name.includes("Craft Club")))
    .toMatchObject({ interests: ["art"], price: { kind: "unknown" } });
});

it("respects the Bronx Museum's January 8 RSVP and age limit", () => {
  const museum = { lat: 40.8312, lon: -73.9199 };
  const picks = nearby("2027-01-08T17:00", museum, { eventsOnly: false, mood: "culture", windowMinutes: 300 });
  expect(picks.filter(item => item.placeName === "The Bronx Museum of the Arts")).toHaveLength(1);
  const night = (youngestAge: number, at = "2027-01-08T17:25") => nearby(at, museum, { youngestAge })
    .find(item => item.name.includes("Still We Rise"));
  expect(night(21)).toMatchObject({
    status: "check_first", price: { kind: "free" }, interests: ["live_music", "art"],
    event: { lateEntry: false, endsAt: "2027-01-09T03:00:00.000Z" },
  });
  expect(night(20)).toBeUndefined();
  expect(night(21, "2027-01-08T18:05")).toBeUndefined();
});
