import { haversineMetres, isInterest, localClock } from "@outrn/core";
import { describe, expect, it } from "vitest";
import { seasonalEvents } from "./seasonal.js";

const visits = seasonalEvents(new Date("2026-12-15T05:00:00Z"));
const on = (date: string) => visits.filter((e) => localClock(new Date(e.start), "America/New_York").date === date);

describe("Westchester seasonal visits", () => {
  it("gives each visit a stable identity, published source and site inside the White Plains capture", () => {
    expect(new Set(visits.map((e) => e.id)).size).toBe(visits.length);
    for (const e of visits) {
      expect(e.url).toMatch(/^https:\/\//);
      expect(e.evidence).toBeTruthy();
      expect(e.kinds?.every(isInterest)).toBe(true);
      if ("venue" in e.place) throw new Error("Expected an event site");
      expect(haversineMetres(e.place, { lat: 41.034, lon: -73.764 })).toBeLessThan(13_800);
    }
    const later = new Date("2026-12-19T21:45:00Z");
    expect(seasonalEvents(later)).toEqual(visits.filter((e) => new Date(e.end!) > later));
  });

  it("only offers the Yonkers hike on its published route, with a fixed start and no implied walk-in", () => {
    const hike = seasonalEvents(new Date("2026-12-15T15:00:00Z"), "yonkers").filter(e => e.id.startsWith("saw-mill-first-day:"));
    expect(hike).toMatchObject([{
      start: "2027-01-01T15:30:00.000Z", end: "2027-01-01T18:00:00.000Z",
      outdoors: true, price: { free: true },
    }]);
    expect(hike[0]!.admission).toBeUndefined();
    expect(seasonalEvents(new Date(hike[0]!.end!), "yonkers").filter(e => e.id.startsWith("saw-mill-first-day:"))).toEqual([]);
    expect(seasonalEvents(new Date(hike[0]!.start), "les")).toEqual([]);
  });

  it("keeps the 4:30–5 pm overlap, then removes the exhibition exactly at closing", () => {
    const active = (at: string) => seasonalEvents(new Date(at)).filter((e) => e.start <= at);
    const overlap = active("2026-12-19T21:30:00.000Z");
    expect(overlap).toMatchObject([
      { id: "world-builders:2026-12-19", start: "2026-12-19T17:00:00.000Z", end: "2026-12-19T22:00:00.000Z", admission: "walk_in", selfPaced: true, lateEntry: true, price: { free: true } },
      { id: "untermyer-lights:2026-12-19", start: "2026-12-19T21:30:00.000Z", end: "2026-12-20T01:00:00.000Z", admission: "walk_in", price: { free: true } },
    ]);
    expect(active("2026-12-19T22:00:00.000Z")).toEqual([overlap[1]]);
    expect(active("2026-12-20T00:30:00.000Z")).toEqual([overlap[1]]);
  });

  it("keeps Peckham Gallery off the list throughout its holiday closure, then resumes at noon on Jan 2", () => {
    const gallery = visits.filter((e) => e.id.startsWith("world-builders:"));
    expect(gallery.filter((e) => e.start >= "2026-12-23" && e.start < "2027-01-03").map((e) => e.start)).toEqual([
      "2026-12-23T17:00:00.000Z", "2027-01-02T17:00:00.000Z",
    ]);
    expect(on("2026-12-26").map((e) => e.id)).toContain("untermyer-lights:2026-12-26");
  });

  it("observes holiday exceptions and closes each season without repeating it next year", () => {
    expect(on("2026-12-25")).toMatchObject([{ id: "untermyer-lights:2026-12-25", status: "cancelled" }]);
    expect(on("2026-12-24")).toMatchObject([{ id: "untermyer-lights:2026-12-24", status: "cancelled" }]);
    for (const date of ["2026-12-21", "2026-12-24"]) {
      expect(on(date).map((e) => e.id)).toEqual([`untermyer-lights:${date}`]);
    }
    expect(on("2027-01-01")).toMatchObject([
      { id: "wttc-new-year-open-play:2027-01-01", start: "2027-01-01T17:00:00.000Z", end: "2027-01-02T03:00:00.000Z",
        admission: "walk_in", selfPaced: true, lateEntry: true, price: { min: 20, youthRate: { under: 20, amount: 15 } } },
      { id: "untermyer-lights:2027-01-01" },
    ]);
    for (const date of ["2027-01-02", "2027-01-03"]) {
      expect(on(date).filter(e => e.id.startsWith("bowlero-family-unlimited:"))).toMatchObject([{
        id: `bowlero-family-unlimited:${date}`, start: `${date}T16:00:00.000Z`, end: `${date}T20:00:00.000Z`,
        selfPaced: true, lateEntry: true, price: { min: 22.99, max: null },
      }]);
    }
    expect(visits.filter(e => e.id.startsWith("bowlero-family-unlimited:"))).toHaveLength(2);
    expect(seasonalEvents(new Date("2027-01-03T20:00:00Z")).some(e => e.id.startsWith("bowlero-family-unlimited:"))).toBe(false);
    expect(on("2027-01-03")).toHaveLength(4);
    expect(on("2027-01-04")).toEqual([]);
    expect(on("2027-01-17").map((e) => e.id)).toEqual(["world-builders:2027-01-17", "ebersole-afternoon:2027-01-17"]);
    expect(seasonalEvents(new Date("2027-01-17T22:00:00Z")).map((e) => e.id)).toEqual(["ebersole-afternoon:2027-01-18"]);
    expect(seasonalEvents(new Date("2027-01-18T20:00:00Z"))).toEqual([]);
    expect(seasonalEvents(new Date("2027-12-15T12:00:00Z"))).toEqual([]);
  });

  it("marks all four Christmas Eve Cross County skate sessions cancelled without dropping later dates", () => {
    const rink = seasonalEvents(new Date("2026-12-23T23:30:00Z"), "yonkers")
      .filter(e => e.id.startsWith("cross-rink:"));
    expect(rink.filter(e => e.id.includes("2026-12-24"))).toMatchObject([12, 13, 14, 15].map(hour => ({
      id: `cross-rink:2026-12-24:${hour}`, status: "cancelled",
    })));
    expect(rink.some(e => e.id === "cross-rink:2026-12-26:13" && e.status !== "cancelled")).toBe(true);
    expect(rink.some(e => e.id === "cross-rink:2026-12-30:12" && e.status !== "cancelled")).toBe(true);
  });

  it("splits the rink's day and night sessions and makes no claim that skaters can walk in", () => {
    const skating = visits.filter((e) => e.id.startsWith("murray-") && e.id.includes(":2026-"));
    expect(skating).toHaveLength(10);
    expect(skating.every((e) => e.admission === undefined)).toBe(true);
    expect(skating.slice(3)).toMatchObject([
      { start: "2026-12-18T15:00:00.000Z", end: "2026-12-18T17:00:00.000Z", price: { min: 14, currency: "USD" } },
      { start: "2026-12-19T01:30:00.000Z", end: "2026-12-19T03:30:00.000Z" },
      { start: "2026-12-19T17:00:00.000Z", end: "2026-12-19T19:00:00.000Z" },
      { start: "2026-12-20T01:30:00.000Z", end: "2026-12-20T03:30:00.000Z" },
      { start: "2026-12-20T18:00:00.000Z", end: "2026-12-20T20:00:00.000Z" },
      { start: "2026-12-22T15:00:00.000Z", end: "2026-12-22T17:00:00.000Z" },
      { start: "2026-12-23T15:00:00.000Z", end: "2026-12-23T17:00:00.000Z" },
    ]);
  });

  it("restores Murray's regular weekday and Sunday sessions after school recess", () => {
    const sessions = visits.filter((e) => e.id.startsWith("murray-") && e.id.includes(":2027-"));
    expect(sessions.map((e) => e.id)).toEqual([
      "murray-morning:2027-01-05",
      "murray-morning:2027-01-06",
      "murray-morning:2027-01-07",
      "murray-morning:2027-01-08",
      "murray-evening:2027-01-08",
      "murray-afternoon:2027-01-10",
    ]);
    expect(sessions[4]).toMatchObject({
      start: "2027-01-09T01:30:00.000Z", end: "2027-01-09T03:30:00.000Z",
      price: { min: 14, max: 21, currency: "USD" },
    });
    expect(sessions.every((e) => e.admission === undefined && e.lateEntry === undefined)).toBe(true);
    expect(visits.some((e) => e.id.startsWith("murray-") && e.id.includes(":2026-12-29"))).toBe(false);
  });

  it("only includes unrestricted Ebersole sessions and ends the discount at the end of the hour", () => {
    const skating = visits.filter((e) => e.id.startsWith("ebersole-"));
    expect(skating.every((e) => e.admission === undefined && e.outdoors && e.selfPaced)).toBe(true);
    expect(skating.slice(0, 4)).toMatchObject([
      { start: "2026-12-18T22:50:00.000Z", end: "2026-12-18T23:50:00.000Z", price: { min: 6 } },
      { start: "2026-12-19T01:15:00.000Z", end: "2026-12-19T03:15:00.000Z", price: { min: 12 } },
      { start: "2026-12-19T18:00:00.000Z", end: "2026-12-19T20:00:00.000Z", price: { min: 12 } },
      { start: "2026-12-20T18:00:00.000Z", end: "2026-12-20T20:00:00.000Z", price: { min: 12 } },
    ]);
    expect(skating.slice(4, 12)).toMatchObject(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29",
      "2026-12-30", "2026-12-31", "2027-01-02", "2027-01-03"].map((date) => ({
      start: date + "T18:00:00.000Z", end: date + "T20:00:00.000Z", price: { min: 12 },
    })));
    expect(seasonalEvents(new Date(skating[0]!.end!)).some((e) => e.id === skating[0]!.id)).toBe(false);
  });

  it("bounds Ebersole's rechecked January sessions and uses the dated MLK Day opening", () => {
    const now = new Date("2027-01-04T16:00:00Z");
    const skating = seasonalEvents(now).filter(e => e.id.startsWith("ebersole-"));
    expect(skating.map(e => e.id)).toEqual([
      "ebersole-half-price:2027-01-08", "ebersole-late:2027-01-08",
      "ebersole-afternoon:2027-01-09", "ebersole-afternoon:2027-01-10",
      "ebersole-half-price:2027-01-15", "ebersole-late:2027-01-15",
      "ebersole-afternoon:2027-01-16", "ebersole-afternoon:2027-01-17",
      "ebersole-afternoon:2027-01-18",
    ]);
    expect(skating.at(-1)).toMatchObject({
      start: "2027-01-18T18:00:00.000Z", end: "2027-01-18T20:00:00.000Z",
      url: "https://fliphtml5.com/ghehn/obnv/#p=26",
    });
    expect(skating.every(e => e.admission === undefined && e.lateEntry === undefined)).toBe(true);
    expect(skating.every(e => e.tip && e.tip.length <= 125)).toBe(true);
  });
});
