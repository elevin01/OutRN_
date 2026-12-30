import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

const ZONE = "America/New_York";
type Listing = Omit<EventInput, "id" | "start" | "end" | "kinds" | "lateEntry">;

/** Screenings on dated calendar or showtime-guide listings. Never infer recurring
 * showtimes, ticket stock, or a screening finish from a film's running time. */
export function westchesterFilms(now: Date, area?: string): EventInput[] {
  const events: EventInput[] = [];
  function screening(key: string, date: string, at: number, finish: number | null, listing: Listing) {
    const start = fromLocal(date, at, ZONE);
    const end = finish === null ? null : fromLocal(date, finish, ZONE);
    if (now >= (end ?? start)) return;
    events.push({
      ...listing, kinds: ["film"], lateEntry: false,
      id: `film:${key}:${date}:${at}`, start: start.toISOString(), end: end?.toISOString() ?? null,
    });
  }
  if (area === undefined || area === "new_rochelle") {
    // 33 Le Count Place, OpenStreetMap node 1419725355. Use Regal's own runtimes.
    const place = { name: "Regal New Roc", lat: 40.91104, lon: -73.77966 };
    const fandango = "https://www.fandango.com/regal-new-roc-4dx-imax-and-rpx-aanlc/theater-page";
    for (const date of ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]) {
      screening("new-roc-angry-birds", date, 19 * 60 + 10, null, {
        place, title: "Film: The Angry Birds Movie 3", admission: "ticket", forKids: true, contentRating: "PG",
        url: `${fandango}?date=${date}`, typicalMinutes: 118,
        tip: "PG, 98 min film. Allow time for previews and check price and seats before leaving.",
        evidence: `Checked Dec 28. Regal lists 98 min. Tribute and BigScreen list the PG film's 7:10 pm standard show on ${date}. ` +
          "No ticket price, seat stock or exact finish confirmed. https://www.regmovies.com/theatres/regal-new-roc-0297 " +
          "https://www.regmovies.com/movies/the-angry-birds-movie-3-ho00022016 " +
          "https://www.tributemovies.com/cinema/New-York/New-Rochelle/Regal-New-Roc-4DX-IMAX--RPX/10887/ " +
          `https://www.bigscreen.com/Marquee.php?showdate=${date}&theater=6565`,
      });
    }
    // Regal advertises $7.99 Encore admission, with final fees and seats still to check.
    const matinees = [
      { key: "land-before-time", title: "The Land Before Time", dates: ["2027-01-02", "2027-01-03"],
        at: 11 * 60 + 5, listedTime: "11:05 am", rating: "G", runtime: 69 },
      { key: "iron-giant", title: "The Iron Giant", dates: ["2027-01-09", "2027-01-10"],
        at: 11 * 60 + 35, listedTime: "11:35 am", rating: "PG", runtime: 86 },
    ] as const;
    for (const { key, title, dates, at, listedTime, rating, runtime } of matinees) {
      for (const date of dates) {
        screening(`new-roc-${key}`, date, at, null, {
          place, title: `Film: ${title}`, admission: "ticket", forKids: true, contentRating: rating,
          url: `${fandango}?date=${date}`,
          price: { min: 7.99, max: null, currency: "USD" }, typicalMinutes: runtime + 20,
          tip: `${rating}, ${runtime} min film. $7.99 base ticket. Allow time for previews and check fees and seats.`,
          evidence: `Checked Dec 28. Regal New Roc lists ${date} and ${runtime} min. Tribute lists the ${listedTime} standard showing. Regal Encore advertises $7.99 admission. https://www.regmovies.com/theatres/regal-new-roc-0297 https://www.regmovies.com/classic-movies https://www.tributemovies.com/cinema/New-York/New-Rochelle/Regal-New-Roc-4DX-IMAX--RPX/10887/`,
        });
      }
    }

    const encoreEvenings = [
      { key: "space-odyssey", title: "2001: A Space Odyssey", date: "2027-01-03", at: 18 * 60 + 35,
        rating: "G", runtime: 143,
        tip: "G, Regal lists 143 min. $7.99 base ticket. Allow time for previews and check fees and seats.",
        evidence: "Tribute (Fandango ticketing) and BigScreen list the Jan 3 6:35 pm standard show and G rating. Regal lists 143 min, longer than the guides. https://www.bigscreen.com/Marquee.php?showdate=2027-01-03&theater=6565" },
      { key: "rear-window", title: "Rear Window", date: "2027-01-10", at: 18 * 60 + 20,
        rating: "PG", runtime: 112,
        tip: "PG suspense, 112 min. Check suitability for younger kids, fees and seats. $7.99 base ticket; allow time for previews.",
        evidence: "Tribute (Fandango ticketing) lists the Jan 10 6:20 pm standard show and PG rating. Regal lists 112 min and cautions for young children. https://www.regmovies.com/movies/enc27-rear-window-ho00023439" },
    ] as const;
    for (const { key, title, date, at, rating, runtime, tip, evidence } of encoreEvenings) {
      screening(`new-roc-${key}`, date, at, null, {
        place, title: `Film: ${title}`, admission: "ticket", contentRating: rating,
        url: `${fandango}?date=${date}`,
        price: { min: 7.99, max: null, currency: "USD" }, typicalMinutes: runtime + 20, tip,
        evidence: `Checked Dec 28. Regal lists the dated Encore engagement and $7.99 series admission. ${evidence} ` +
          "No exact finish, fees or seat availability confirmed. https://www.regmovies.com/theatres/regal-new-roc-0297 " +
          "https://www.regmovies.com/classic-movies https://www.tributemovies.com/cinema/New-York/New-Rochelle/Regal-New-Roc-4DX-IMAX--RPX/10887/",
      });
    }
  }
  if (area === undefined || area === "bronxville") {
    // Bronxville capture, OpenStreetMap node 6952593996, 84 Kraft Avenue.
    const place = { name: "The Picture House", lat: 40.9402626, lon: -73.8343812 };
    const superhero = "https://www.thepicturehouse.org/bronxville/movie/avengers-doomsday/";
    // The theater's own film page gives the longer 165-minute runtime.
    // Reserve an additional 20 minutes for pre-show content; this is planning time, not a posted end.
    for (const date of ["2026-12-22", "2026-12-23"]) {
      screening("bronxville-avengers", date, 17 * 60 + 45, null, {
        place, title: "Film: Avengers: Doomsday", admission: "ticket", contentRating: "PG-13",
        url: superhero, typicalMinutes: 185,
        tip: "PG-13, listed runtime 165 min. Allow extra time for previews. Check seats, price and arrival instructions.",
        evidence: "The Bronxville film page lists 5:45 pm on Dec 22 and 23, with PG-13 and PT2H45M. No show-specific price or exact finish confirmed.",
      });
    }
    screening("bronxville-dune", "2026-12-22", 18 * 60 + 15, null, {
      place, title: "Film: Dune: Part Three", admission: "ticket", contentRating: "PG-13",
      url: "https://www.thepicturehouse.org/bronxville/movie/dune-part-three/",
      typicalMinutes: 170,
      tip: "PG-13, listed runtime 150 min. Allow extra time for previews. Check today's seats, price and start on the cinema site.",
      evidence: "https://www.thepicturehouse.org/bronxville/home/ lists Tuesday Dec 22 at 6:15 pm. The film page lists PG-13 and PT2H30M. No show-specific price or exact finish confirmed.",
    });
  }
  if (area === undefined || area === "yonkers") {
    // White Plains capture, OSM node 6914094137. 59 Fitzgerald Street, Ridge Hill.
    // Both dated showtime guides agree for these holiday starts. Showcase confirms
    // the title, rating and runtime but advance inventory is not verified.
    const place = { name: "Showcase Cinema de Lux Ridge Hill", lat: 40.9667975, lon: -73.8571328 };
    for (const date of ["2026-12-23", "2026-12-24", "2026-12-25"]) {
      for (const at of [15 * 60 + 40, 18 * 60 + 15]) {
        screening("ridge-hill-angry-birds", date, at, null, {
          place, title: "Film: The Angry Birds Movie 3", admission: "ticket", forKids: true, contentRating: "PG",
          url: "https://www.showcasecinemas.com/theatre-info/x0l42-showcase-cinema-de-lux-ridge-hill/",
          typicalMinutes: 118,
          tip: "PG, 98 min film. Guides list this start; confirm showtime, price and seats. Allow time for previews.",
          evidence: `BigScreen and Tribute list standard 3:40 and 6:15 pm shows at Ridge Hill on ${date}. Showcase lists 98 min and PG: https://www.showcasecinemas.com/movies/1000004507-the-angry-birds-movie-3/. No live inventory or exact end. https://www.bigscreen.com/Marquee.php?showdate=${date}&theater=27362 https://www.tributemovies.com/cinema/New-York/Yonkers/Showcase-Cinema-de-Lux-Ridge-Hill/9648/`,
        });
      }
    }

    const ridgeHill = "https://www.showcasecinemas.com/theatre-info/x0l42-showcase-cinema-de-lux-ridge-hill/";
    const pendulum = "https://www.showcasecinemas.com/movies/1000014420-pendulum/";
    const ridgeHillShowtimes = "https://www.tributemovies.com/cinema/New-York/Yonkers/Showcase-Cinema-de-Lux-Ridge-Hill/9648/";
    // Date-specific listings agree on the New Year's Eve preview and the two evening starts on Jan 1 and 2.
    for (const [date, starts] of [
      ["2026-12-31", [20 * 60 + 45]],
      ["2027-01-01", [19 * 60 + 20, 22 * 60 + 5]],
      ["2027-01-02", [19 * 60 + 20, 22 * 60 + 5]],
    ] as const) {
      for (const at of starts) {
        screening("ridge-hill-pendulum", date, at, null, {
          place, title: "Film: Pendulum", admission: "ticket", contentRating: "R",
          url: ridgeHill, typicalMinutes: 129,
          tip: "Retreat-set horror, R, 109 min. Allow time for previews and confirm the showtime, price and seats at Ridge Hill.",
          evidence: `Checked Dec 30. Tribute and BigScreen agree on the dated standard screenings. Showcase lists R and 109 minutes. ${pendulum} ${ridgeHillShowtimes} https://www.bigscreen.com/Marquee.php?showdate=${date}&theater=27362`,
        });
      }
    }

    // White Plains capture, OpenStreetMap way 232194703. 2548 Central Park Avenue.
    const alamo = { name: "Alamo Drafthouse Yonkers", lat: 40.9825843, lon: -73.8244718 };
    for (const [key, title, at, runtime] of [
      ["dune-part-three", "Dune: Part Three", 16 * 60 + 45, 150],
      ["jumanji-open-world", "Jumanji: Open World", 18 * 60 + 45, 121],
    ] as const) {
      screening(`alamo-${key}`, "2026-12-25", at, null, {
        place: alamo, title: `Film: ${title}`, admission: "ticket", contentRating: "PG-13",
        minAge: 6, requiresAdultCompanion: true,
        url: `https://drafthouse.com/yonkers/show/${key}`, typicalMinutes: runtime + 20,
        tip: `PG-13, ${runtime} min. Ages 6+; under 18 with an adult. Arrive before showtime. Check holiday price and reserved seats.`,
        evidence: "Alamo's Yonkers calendar and Tribute agree on the Dec 25 standard screening. Tribute lists the runtime and PG-13 rating. Age, reserved seat and no-late-entry rules: https://drafthouse.com/theater/yonkers. https://tix.drafthouse.com/yonkers?showCalendar=true https://www.tributemovies.com/cinema/New-York/Yonkers/Alamo-Drafthouse-Yonkers/9646/?date=12%2F25%2F2026",
      });
    }

    const alamoPolicy = "https://drafthouse.com/theater/yonkers";
    const alamoCalendar = "https://tix.drafthouse.com/yonkers?showCalendar=true";
    const alamoShowtimes = "https://showtimes.cc/us/yonkers/";
    for (const { key, title, date, at, rating, runtime, sessionId, film, detail } of [
      { key: "warriors", title: "The Warriors", date: "2027-01-01", at: 22 * 60 + 30, rating: "R", runtime: 94,
        sessionId: 122613, film: "https://drafthouse.com/yonkers/show/the-warriors", detail: "NYC gang thriller" },
      { key: "streets-of-fire", title: "Streets of Fire", date: "2027-01-02", at: 22 * 60 + 30, rating: "PG", runtime: 93,
        sessionId: 122615, film: "https://cf.drafthouse.com/show/streets-of-fire", detail: "Rock-and-roll action fable" },
      { key: "streets-of-fire", title: "Streets of Fire", date: "2027-01-06", at: 19 * 60 + 15, rating: "PG", runtime: 93,
        sessionId: 122618, film: "https://cf.drafthouse.com/show/streets-of-fire", detail: "Rock-and-roll action fable" },
    ] as const) {
      screening(`alamo-${key}`, date, at, null, {
        place: alamo, title: `Film: ${title}`, admission: "ticket", contentRating: rating,
        minAge: 6, requiresAdultCompanion: true,
        url: `https://drafthouse.com/ticketing/0901/${sessionId}`, typicalMinutes: runtime + 20,
        tip: `${detail}. ${rating}, ${runtime} min. Ages 6+, under 18 with an adult. Arrive early. Check price and seats.`,
        evidence: `Checked Dec 30. The Alamo Yonkers calendar and dated showtime listings agree on the session. Alamo lists rating, runtime, and separate Yonkers admission rules. ${film} ${alamoCalendar} ${alamoShowtimes} ${alamoPolicy}`,
      });
    }

    // One Larkin Center, same entrance as the Yonkers Riverfront Library guide.
    screening("riverfront-best-man-holiday", "2026-12-27", 14 * 60, 16 * 60 + 30, {
      place: { name: "Riverfront Library", lat: 40.93621, lon: -73.90127 },
      title: "Film: The Best Man Holiday", contentRating: "R",
      url: "https://www.ypl.org/event/movies-your-library-best-man-holiday-122449",
      tip: "R-rated holiday comedy in the first-floor auditorium. Call 914-375-7940 to check cost, seating and entry rules.",
      evidence: "Checked Dec 23. YPL lists the R-rated film in Riverfront Auditorium, Dec 27 from 2 to 4:30 pm. No price or entry terms posted.",
    });
  }
  return events;
}
