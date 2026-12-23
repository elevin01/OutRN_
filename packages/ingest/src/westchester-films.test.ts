import { expect, it } from "vitest";
import { eventInputSchema } from "./events.js";
import { westchesterFilms } from "./westchester-films.js";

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
