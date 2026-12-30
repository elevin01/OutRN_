import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

// Film Forum confirms 209 West Houston Street: https://filmforum.org/map_directions
// Entrance coordinates: https://cloud.expcinema.org/site/es/venues/film-forum
const FILM_FORUM = { name: "Film Forum", lat: 40.728322, lon: -74.004507 };
const UN_FLIC_TIMES = [
  ["2027-01-01", 18, 50],
  ["2027-01-01", 21, 0],
  ["2027-01-02", 18, 50],
  ["2027-01-02", 21, 0],
  ["2027-01-03", 19, 30],
  ["2027-01-04", 19, 40],
] as const;

export function filmForumFilms(now: Date, area?: string): EventInput[] {
  if (area !== undefined && area !== "les") return [];
  return UN_FLIC_TIMES.flatMap(([date, hour, minute]) => {
    const start = fromLocal(date, hour * 60 + minute, "America/New_York");
    if (start <= now) return [];
    return [{
      id: `show:film-forum-un-flic:${date}:${hour * 60 + minute}`,
      place: FILM_FORUM, title: "Film: Un Flic (4K restoration)",
      start: start.toISOString(), end: null, typicalMinutes: 120,
      kinds: ["film"], admission: "ticket" as const,
      price: { min: 18, max: 19.50, currency: "USD" as const },
      url: "https://filmforum.org/film/un-flic",
      tip: "French heist film, English subtitles, about 100 min. $18 box office, $19.50 online until 15 min before. Check seats.",
      evidence: "Dec 30 check: Film Forum lists these evening starts and an approximately 100 min running time. " +
        "Allow 20 extra minutes in the plan. The $18 general ticket and $1.50 online fee are published. " +
        "https://filmforum.org/ https://filmforum.org/about/ticket-information",
    }];
  });
}
