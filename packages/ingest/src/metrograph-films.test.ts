import { expect, it } from "vitest";
import { eventInputSchema } from "./events.js";
import { filmTitleKey } from "./films.js";
import { metrographFilms } from "./metrograph-films.js";

it("lists each checked showtime once, only in the LES, with an estimated runtime and no confirmed finish", () => {
  const now = new Date("2026-12-22T19:00:00Z");
  const films = metrographFilms(now, "les");
  expect(films).toHaveLength(23);
  expect(films).toEqual(metrographFilms(now));
  expect(new Set(films.map(f => f.id)).size).toBe(films.length);
  expect(metrographFilms(now, "yonkers")).toEqual([]);
  expect(metrographFilms(new Date("2027-01-11T03:00:00Z"), "les")).toEqual([]);
  for (const film of films) {
    expect(() => eventInputSchema.parse(film)).not.toThrow();
    expect(film).toMatchObject({
      end: null, lateEntry: false, admission: "ticket", price: { min: 20, max: null },
      kinds: ["film"], url: expect.stringMatching(/^https:\/\/metrograph\.com\/film\//),
    });
    expect(film.minAge).toBeUndefined();
    expect(metrographFilms(new Date(film.start), "les").some(f => f.id === film.id)).toBe(false);
  }
  expect(films.filter(f => filmTitleKey(f.title) === "my neighbor totoro").map(f => ({
    start: f.start, runtime: f.typicalMinutes,
  }))).toEqual([
    { start: "2026-12-25T17:50:00.000Z", runtime: 106 },
    { start: "2026-12-27T16:00:00.000Z", runtime: 106 },
    { start: "2026-12-30T16:00:00.000Z", runtime: 106 },
    { start: "2027-01-01T16:10:00.000Z", runtime: 106 },
    { start: "2027-01-10T16:00:00.000Z", runtime: 106 },
  ]);
  expect(films.some(f => filmTitleKey(f.title) === "beauty and the beast" && f.forKids)).toBe(true);
  expect(films.find(f => filmTitleKey(f.title) === "beauty and the beast")?.contentRating).toBe("G");
  expect(films.filter(f => filmTitleKey(f.title) === "carol").map(f => ({
    start: f.start, runtime: f.typicalMinutes, rating: f.contentRating, status: f.status,
  }))).toEqual([
    { start: "2026-12-27T00:15:00.000Z", runtime: 138, rating: "R", status: "sold_out" },
    { start: "2026-12-28T17:45:00.000Z", runtime: 138, rating: "R" },
    { start: "2026-12-30T23:50:00.000Z", runtime: 138, rating: "R" },
  ]);
  expect(films.find(f => f.status === "sold_out")?.evidence).toContain("sold out");
  expect(eventInputSchema.safeParse({ ...films[0], kinds: ["art"], contentRating: "PG" }).success).toBe(false);
});

it("ages out the December program and keeps only published January dates", () => {
  const films = metrographFilms(new Date("2026-12-30T23:50:00Z"), "les");
  expect(films.map(f => f.start).sort()).toEqual([
    "2027-01-01T16:10:00.000Z",
    "2027-01-01T20:45:00.000Z",
    "2027-01-01T22:35:00.000Z",
    "2027-01-02T16:00:00.000Z",
    "2027-01-02T23:15:00.000Z",
    "2027-01-03T01:15:00.000Z",
    "2027-01-03T18:45:00.000Z",
    "2027-01-10T01:15:00.000Z",
    "2027-01-10T01:20:00.000Z",
    "2027-01-10T16:00:00.000Z",
    "2027-01-11T03:00:00.000Z",
  ]);
  expect(films.filter(f => f.evidence.includes("Dec 30 check")).map(f => [f.start, f.typicalMinutes])).toEqual([
    ["2027-01-03T01:15:00.000Z", 148],
    ["2027-01-10T01:15:00.000Z", 108],
    ["2027-01-10T01:20:00.000Z", 120],
  ]);
});
