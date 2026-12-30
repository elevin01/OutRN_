import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

type Screening = {
  date: string;
  hour: number;
  minute: number;
  detail?: string;
  soldOut?: true;
  checked?: string;
};
type Film = {
  key: string;
  title: string;
  path: string;
  runtime: number;
  detail: string;
  contentRating?: "G" | "PG" | "PG-13" | "R" | "NC-17" | "NR";
  family?: true;
  checked?: string;
  extraEvidence?: string;
  screenings: Screening[];
};

/**
 * Checked Dec 22–30, 2026 against each film's own Metrograph page and its
 * dated showtimes. Explicit sold-out listings are retained as tombstones;
 * clickable times do not verify seat inventory. The theater's
 * published general admission is $20; special event prices may differ:
 * https://metrograph.com/tickets/
 * The published runtime is useful for planning but does not establish when
 * trailers, introductions or the screening itself will finish.
 */
const FILMS: Film[] = [
  {
    key: "day-she-returns", title: "Film: The Day She Returns",
    path: "9999005144-the-day-she-returns", runtime: 84,
    detail: "New Hong Sangsoo drama.",
    screenings: [{ date: "2026-12-22", hour: 20, minute: 45 }, { date: "2026-12-23", hour: 17, minute: 45 }],
  },
  {
    key: "beauty-beast", title: "Film: Beauty and the Beast (35mm)",
    path: "9999005149-beauty-and-the-beast", runtime: 84,
    detail: "1991 Disney animation (G).", family: true, contentRating: "G",
    extraEvidence: "Disney lists this version as G-rated family animation: https://movies.disney.com/beauty-and-the-beast",
    screenings: [{ date: "2026-12-24", hour: 11, minute: 0 }],
  },
  {
    key: "umbrellas", title: "Film: The Umbrellas of Cherbourg",
    path: "9999000606-the-umbrellas-of-cherbourg", runtime: 92,
    detail: "1964 French musical.",
    screenings: [{ date: "2026-12-24", hour: 17, minute: 15 }],
  },
  {
    key: "land-before-time", title: "Film: The Land Before Time",
    path: "9999000637-the-land-before-time", runtime: 69,
    detail: "Animated dinosaur adventure.", family: true,
    extraEvidence: "Cinema introduces the film to young viewers.",
    screenings: [
      { date: "2026-12-25", hour: 11, minute: 0 },
      { date: "2027-01-02", hour: 11, minute: 0, checked: "Dec 27" },
    ],
  },
  {
    key: "totoro", title: "Film: My Neighbor Totoro",
    path: "9999000143-my-neighbor-totoro", runtime: 86,
    detail: "Miyazaki animation.", family: true,
    extraEvidence: "GKIDS describes family/all-ages animation: https://gkids.com/films/my-neighbor-totoro/",
    screenings: [
      { date: "2026-12-25", hour: 12, minute: 50, detail: "Japanese with subtitles." },
      { date: "2026-12-27", hour: 11, minute: 0, detail: "English dubbed." },
      { date: "2026-12-30", hour: 11, minute: 0, detail: "English dubbed." },
      { date: "2027-01-01", hour: 11, minute: 10, detail: "English dubbed.", checked: "Dec 27" },
      { date: "2027-01-10", hour: 11, minute: 0, detail: "Japanese with subtitles.", checked: "Dec 27" },
    ],
  },
  {
    key: "carol-dcp", title: "Film: Carol (DCP)",
    path: "9999000605-carol-dcp", runtime: 118,
    detail: "Holiday romance in DCP (R).", contentRating: "R",
    checked: "Dec 23",
    extraEvidence: "AFI lists Carol as R-rated: https://catalog.afi.com/Catalog/MovieDetails/70438",
    screenings: [
      { date: "2026-12-26", hour: 19, minute: 15, soldOut: true }, // Venue marks this time Sold Out.
      { date: "2026-12-28", hour: 12, minute: 45 },
      { date: "2026-12-30", hour: 18, minute: 50 },
    ],
  },
  {
    key: "the-train", title: "Film: The Train (35mm)",
    path: "9999005155-the-train", runtime: 133,
    detail: "1964 WWII thriller.",
    screenings: [{ date: "2026-12-29", hour: 19, minute: 0 }],
  },
  {
    key: "tabu", title: "Film: Tabu: A Story of the South Seas",
    path: "9999005160-tabu-a-story-of-the-south-seas", runtime: 86,
    detail: "1931 silent romance (35mm).", checked: "Dec 27",
    screenings: [
      { date: "2027-01-01", hour: 15, minute: 45 },
      { date: "2027-01-03", hour: 13, minute: 45 },
    ],
  },
  {
    key: "assault-on-precinct-13", title: "Film: Assault on Precinct 13",
    path: "9999002148-assault-on-precinct-13", runtime: 91,
    detail: "1976 Carpenter thriller (R).", contentRating: "R", checked: "Dec 27",
    extraEvidence: "AFI lists the 1976 film as R-rated: https://catalog.afi.com/Catalog/moviedetails/56075",
    screenings: [
      { date: "2027-01-01", hour: 17, minute: 35 },
      { date: "2027-01-02", hour: 18, minute: 15 },
      { date: "2027-01-10", hour: 22, minute: 0 },
    ],
  },
  {
    key: "die-hard-with-a-vengeance", title: "Film: Die Hard with a Vengeance",
    path: "9999000254-die-hard-with-a-vengeance", runtime: 128,
    detail: "1995 New York action thriller (R).", contentRating: "R", checked: "Dec 30",
    extraEvidence: "Distributor lists the R rating: https://www.20thcenturystudios.com/movies/die-hard-with-a-vengeance",
    screenings: [{ date: "2027-01-02", hour: 20, minute: 15 }],
  },
  {
    key: "the-magnificent-ambersons", title: "Film: The Magnificent Ambersons (35mm)",
    path: "9999000406-the-magnificent-ambersons", runtime: 88,
    detail: "1942 Orson Welles family drama.", checked: "Dec 30",
    screenings: [{ date: "2027-01-09", hour: 20, minute: 15 }],
  },
  {
    key: "the-spiders-stratagem", title: "Film: The Spider's Stratagem",
    path: "9999005170-the-spiders-stratagem", runtime: 100,
    detail: "Italian 4K mystery, English subs.", checked: "Dec 30",
    screenings: [{ date: "2027-01-09", hour: 20, minute: 20 }],
  },
];

// Existing LES OpenStreetMap capture, node 11087509305 (7 Ludlow Street).
const METROGRAPH = { name: "The Metrograph", lat: 40.7150975, lon: -73.991025 };

export function metrographFilms(now: Date, area?: string): EventInput[] {
  if (area !== undefined && area !== "les") return [];
  return FILMS.flatMap(film => film.screenings.flatMap(({ date, hour, minute, detail, soldOut, checked }) => {
    const start = fromLocal(date, hour * 60 + minute, "America/New_York");
    if (start <= now) return [];
    const screeningDetail = detail ?? film.detail;
    return [{
      id: `show:metrograph-${film.key}:${date}:${hour * 60 + minute}`,
      place: METROGRAPH, title: film.title, start: start.toISOString(), end: null,
      ...(soldOut && { status: "sold_out" as const }),
      kinds: ["film"], admission: "ticket" as const, lateEntry: false as const,
      price: { min: 20, max: null, currency: "USD" as const },
      ...(film.family && { forKids: true as const }),
      ...(film.contentRating && { contentRating: film.contentRating }),
      typicalMinutes: film.runtime + 20,
      url: `https://metrograph.com/film/${film.path}/`,
      tip: `${screeningDetail} ${film.runtime} min film; allow time for previews. $20 general admission; check final fees and seats.`,
      evidence: `${checked ?? film.checked ?? "Dec 22"} check: film page lists this dated start${soldOut ? " as sold out" : ""} and ${film.runtime} min runtime, not a finish time. Planning allows 20 extra minutes for arrival and previews. General admission $20: https://metrograph.com/tickets/.${film.extraEvidence ? " " + film.extraEvidence : ""}`,
    }];
  }));
}
