import { expect, it } from "vitest";
import { eventInputSchema } from "./events.js";
import { westchesterFilms } from "./westchester-films.js";

it("keeps only the checked standard Ridge Hill starts on Christmas Eve and Christmas Day", () => {
  const films = westchesterFilms(new Date("2026-12-24T00:00:00-05:00"), "yonkers")
    .filter(film => film.id.startsWith("film:ridge-hill-angry-birds:"))
    .map(film => eventInputSchema.parse(film));
  expect(films.map(film => film.start)).toEqual([
    "2026-12-24T20:40:00.000Z", "2026-12-24T23:15:00.000Z",
    "2026-12-25T20:40:00.000Z", "2026-12-25T23:15:00.000Z",
  ]);
  for (const film of films) {
    expect(film).toMatchObject({ contentRating: "PG", admission: "ticket", end: null, lateEntry: false, typicalMinutes: 118 });
    expect(film.price).toBeUndefined();
    expect(film.minAge).toBeUndefined();
  }
});

it("keeps the Riverfront library screening on its published date with price and entry unconfirmed", () => {
  const before = new Date("2026-12-27T18:25:00Z");
  const riverfront = (at: Date) => westchesterFilms(at, "yonkers")
    .filter(film => film.id.startsWith("film:riverfront-best-man-holiday:"));
  const screenings = riverfront(before);
  expect(screenings).toHaveLength(1);
  const film = eventInputSchema.parse(screenings[0]);
  expect(film).toMatchObject({
    title: "Film: The Best Man Holiday",
    place: { name: "Riverfront Library" },
    kinds: ["film"],
    contentRating: "R",
    start: "2026-12-27T19:00:00.000Z",
    end: "2026-12-27T21:30:00.000Z",
    lateEntry: false,
  });
  expect(film.price).toBeUndefined();
  expect(film.admission).toBeUndefined();
  expect(film.minAge).toBeUndefined();
  expect(westchesterFilms(before, "les")).toEqual([]);
  expect(riverfront(new Date(film.end!))).toEqual([]);
});

it("keeps Alamo's two Christmas starts, published age rules and estimated planning time", () => {
  const christmas = new Date("2026-12-25T00:00:00-05:00");
  const christmasFilms = (at: Date) => westchesterFilms(at, "yonkers")
    .filter(film => /^film:alamo-.*:2026-12-25:/.test(film.id));
  const screenings = christmasFilms(christmas).map(film => eventInputSchema.parse(film));
  expect(screenings.map(film => [film.title, film.start, film.typicalMinutes])).toEqual([
    ["Film: Dune: Part Three", "2026-12-25T21:45:00.000Z", 170],
    ["Film: Jumanji: Open World", "2026-12-25T23:45:00.000Z", 141],
  ]);
  for (const film of screenings) {
    expect(film).toMatchObject({
      admission: "ticket", contentRating: "PG-13", minAge: 6, requiresAdultCompanion: true, end: null, lateEntry: false,
    });
    expect(film.price).toBeUndefined();
  }
  expect(westchesterFilms(christmas, "les")).toEqual([]);
  expect(christmasFilms(new Date("2026-12-26T00:00:00-05:00"))).toEqual([]);
});

it("accepts the eight dated New Year's screenings without pricing or inventing a finish", () => {
  const screenings = westchesterFilms(new Date("2026-12-30T16:00:00Z"), "yonkers")
    .map(film => eventInputSchema.parse(film));
  expect(screenings.map(film => [film.title, film.start, film.typicalMinutes])).toEqual([
    ["Film: Pendulum", "2027-01-01T01:45:00.000Z", 129],
    ["Film: Pendulum", "2027-01-02T00:20:00.000Z", 129],
    ["Film: Pendulum", "2027-01-02T03:05:00.000Z", 129],
    ["Film: Pendulum", "2027-01-03T00:20:00.000Z", 129],
    ["Film: Pendulum", "2027-01-03T03:05:00.000Z", 129],
    ["Film: The Warriors", "2027-01-02T03:30:00.000Z", 114],
    ["Film: Streets of Fire", "2027-01-03T03:30:00.000Z", 113],
    ["Film: Streets of Fire", "2027-01-07T00:15:00.000Z", 113],
  ]);
  for (const film of screenings) {
    expect(film).toMatchObject({ admission: "ticket", end: null, lateEntry: false });
    expect(film.price).toBeUndefined();
    expect(film.status).toBeUndefined();
  }
  expect(westchesterFilms(new Date("2027-01-07T00:15:00.000Z"), "yonkers")).toEqual([]);
});
