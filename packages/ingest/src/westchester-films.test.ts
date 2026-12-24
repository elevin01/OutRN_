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
  const screenings = westchesterFilms(before, "yonkers");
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
  expect(westchesterFilms(new Date(film.end!), "yonkers")).toEqual([]);
});

it("keeps Alamo's two Christmas starts, published age rules and estimated planning time", () => {
  const christmas = new Date("2026-12-25T00:00:00-05:00");
  const screenings = westchesterFilms(christmas, "yonkers")
    .filter(film => film.id.startsWith("film:alamo-"))
    .map(film => eventInputSchema.parse(film));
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
  expect(westchesterFilms(new Date("2026-12-26T00:00:00-05:00"), "yonkers")
    .some(film => film.id.startsWith("film:alamo-"))).toBe(false);
});
