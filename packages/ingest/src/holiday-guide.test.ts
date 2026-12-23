import { expect, it } from "vitest";
import { fromLocal, interestsOf, isInterest } from "@outrn/core";
import { evaluateHours } from "@outrn/facts";
import { GUIDE } from "./guide-data.js";
import { guideFacts } from "./guide.js";
import { guideEvents } from "./seasonal.js";

const now = new Date("2026-12-19T23:30Z");

it("offers four complete Holiday Magic shows without duplicating another festival slot", () => {
  const shows = guideEvents(now, "yonkers").filter(e => e.url?.includes("planetarium-laser-show-"));
  expect(new Set(shows.map(e => e.start)).size).toBe(shows.length);
  const holiday = shows.filter(e => e.url?.endsWith("/planetarium-laser-show-holiday-magic/"));
  expect(holiday.map(e => e.start)).toEqual(["24", "26"].flatMap(day =>
    ["16:30", "19:00"].map(time => `2026-12-${day}T${time}:00.000Z`)));
  for (const e of holiday) {
    expect(Date.parse(e.end!) - Date.parse(e.start)).toBe(30 * 60000);
    expect(e).toMatchObject({ admission: "ticket", kinds: ["museums", "art"], price: { min: 25 } });
  }
});

it("prices single clinic days separately from drop-in play and requires time for the whole clinic", () => {
  const days = guideEvents(now, "white_plains").filter(e => e.id.startsWith("show:wttc-clinic:"));
  expect(days).toMatchObject(["29", "30"].map(day => ({
    start: `2026-12-${day}T15:00:00.000Z`, end: `2026-12-${day}T20:00:00.000Z`,
    kinds: ["sports"], lateEntry: false, price: { min: 95 },
  })));
  for (const e of days) {
    expect(e.selfPaced).toBeUndefined();
    expect(e.admission).toBeUndefined();
    expect(e.tip).toContain("at the door");
  }
});

it("keeps the all-ages Westchester table tennis party at its published start without inventing access or an end", () => {
  const parties = guideEvents(now, "white_plains").filter(e => e.id.startsWith("show:wttc-nye:"));
  expect(parties).toMatchObject([{
    start: "2027-01-01T01:00:00.000Z", end: null, minAge: 0, lateEntry: false,
    kinds: ["games", "food"], price: { min: 20, max: null },
    url: "https://www.westchestertabletennis.com/events.asp?id=216",
  }]);
  const party = parties[0]!;
  expect(party.admission).toBeUndefined();
  expect(party.selfPaced).toBeUndefined();
  expect(party.tip).toContain("registration, space");
  expect(party.tip).toContain("what $20 includes and end time");
  expect(guideEvents(new Date("2027-01-01T01:00:00.000Z"), "white_plains")
    .some(e => e.id.startsWith("show:wttc-nye:"))).toBe(false);
});

it("separates a DJ night from a concert, retaining age limits and unverified ticket totals", () => {
  const shows = guideEvents(now, "les").filter(e => /^show:(persian-after-dark|mert-firat):/.test(e.id));
  expect(shows).toMatchObject([
    { start: "2026-12-27T03:00:00.000Z", end: null, kinds: ["nightlife"], price: { min: 44, max: null } },
    { start: "2027-01-10T01:00:00.000Z", end: null, kinds: ["live_music"] },
  ]);
  const dj = shows[0]!;
  expect(interestsOf({ category: "event_site", title: dj.title, kinds: dj.kinds?.filter(isInterest) }).live_music).toBeUndefined();
  expect(shows[1]!.price).toBeUndefined();
  for (const e of shows) expect(e).toMatchObject({ minAge: 21, admission: "ticket" });
});

it("uses the studio schedule in Ardsley without inferring holiday access or project prices", () => {
  const studio = GUIDE.find(v => v.key === "honest_art_ardsley")!;
  const zone = "America/New_York";
  const open = (day: string, hour: number) =>
    evaluateHours({ osm: studio.hours }, fromLocal(day, hour * 60, zone), zone, studio).openNow;
  for (const day of ["2026-12-24", "2026-12-30", "2027-01-01"]) expect(open(day, 13)).toBeNull();
  expect(open("2027-01-08", 18)).toBe(false);
  expect(open("2027-01-09", 18)).toBe(true);
  const facts = guideFacts(studio, "studio", "test", fromLocal("2027-01-09", 720, zone));
  expect(facts.find(f => f.attribute === "admission")?.value).toEqual({ requirement: "walk_in" });
  expect(facts.some(f => f.attribute === "price")).toBe(false);
});
