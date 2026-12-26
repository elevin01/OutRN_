import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { eventInputSchema } from "../../ingest/src/events.js";
import { localShows } from "../../ingest/src/local-shows.js";
import { yonkersBreak } from "../../ingest/src/yonkers-break.js";

const policies = new Map(readPolicies());
const before = new Date("2026-12-26T08:00:00-05:00");

it("keeps only the verified calendar for each area without repeating existing shows", () => {
  expect(yonkersBreak(before, "white_plains")).toEqual([]);
  for (const area of ["bronxville", "yonkers"]) {
    const rows = yonkersBreak(before, area);
    const ids = new Set(localShows(before, area).map(e => e.id));
    expect(rows).toHaveLength(area === "bronxville" ? 31 : 34);
    for (const row of rows) {
      eventInputSchema.parse(row);
      expect(ids.has(row.id)).toBe(false);
      ids.add(row.id);
      expect(row.place).toMatchObject({ name: area === "yonkers" ? "Hudson River Museum" : "The Picture House" });
    }
    expect(yonkersBreak(new Date("2027-01-10T16:00:00-05:00"), area)).toEqual([]);
  }
});

it("keeps Monday's four Dune screenings on the correct local day", () => {
  const dune = yonkersBreak(before, "bronxville").filter(row => row.id.startsWith("film:bronxville-dune:2026-12-28:"));
  expect(dune.map(row => row.start)).toEqual([
    "2026-12-28T16:30:00.000Z", "2026-12-28T19:45:00.000Z", "2026-12-28T23:00:00.000Z", "2026-12-29T02:00:00.000Z",
  ]);
});

it("respects the planetarium exception, weekday workshop hours and New Year's closure", () => {
  const rows = yonkersBreak(before, "yonkers");
  const sky = rows.filter(e => e.id.startsWith("show:hrm-holiday-sky:"));
  expect(sky).toHaveLength(7);
  expect(sky.some(e => e.start.startsWith("2026-12-26"))).toBe(false);
  expect(rows.some(e => e.start.startsWith("2027-01-01"))).toBe(false);
  const weekdays = rows.filter(e => e.id.startsWith("show:creature-cabinet:") && e.start.includes("T17:00"));
  expect(weekdays.map(e => e.start.slice(0, 10))).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]);
  const ornament = rows.find(e => e.id.startsWith("show:hrm-wooden-ornament:2026-12-29"));
  expect(ornament).toMatchObject({
    forKids: true, price: { min: 15 }, lateEntry: false,
    start: "2026-12-29T17:00:00.000Z", end: "2026-12-29T21:00:00.000Z",
  });
  expect(ornament?.minAge).toBeUndefined();
});

it("offers a reachable Bronxville screening without promising a finish, seats or price", () => {
  const movies = (time: string) => RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, travelMode: "walk", company: "date",
    windowMinutes: 160, eventsOnly: true, categories: ["cinema"], taste: [{ interest: "film", weight: 1 }],
  }, new Date(time + "-05:00"), [], policies, false)).items;
  const debut = movies("2026-12-26T16:00").find(item => item.name === "Film: The Debut");
  expect(debut).toMatchObject({
    placeName: "The Picture House", status: "check_first", price: { kind: "unknown" },
    event: { startsAt: "2026-12-26T21:30:00.000Z", endsAt: null, lateEntry: false },
    actions: { websiteUrl: "https://www.thepicturehouse.org/bronxville/movie/the-debut/" },
  });
  expect(debut?.copy.sentence).toContain("R, 105 min");
  expect(movies("2026-12-26T16:30").some(item => item.id === debut?.id)).toBe(false);
  expect(movies("2026-12-29T16:00").some(item => item.name === "Film: The Debut")).toBe(false);
});

it("shows the paid live sky program only when the party can get there before it starts", () => {
  const visits = (time: string) => RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.951, lon: -73.892 }, travelMode: "walk", company: "date",
    windowMinutes: 110, eventsOnly: true, taste: [{ interest: "museums", weight: 1 }],
  }, new Date("2026-12-27T" + time + ":00-05:00"), [], policies, false)).items;
  const sky = visits("13:30").find(item => item.name.includes("tonight’s planets"));
  expect(sky).toMatchObject({
    placeName: "Hudson River Museum", status: "check_first", price: { minCents: 2300 },
    event: { startsAt: "2026-12-27T19:00:00.000Z", endsAt: "2026-12-27T20:00:00.000Z", lateEntry: false },
    actions: { websiteUrl: "https://www.hrm.org/events/the-sky-tonight-holiday-edition/" },
  });
  expect(visits("13:59").some(item => item.id === sky?.id)).toBe(false);
});
