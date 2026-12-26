import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

const ZONE = "America/New_York";
const museum = { name: "Hudson River Museum", lat: 40.95422, lon: -73.89635 };
const pictureHouse = { name: "The Picture House", lat: 40.9402626, lon: -73.8343812 };
const general = { min: 15, currency: "USD" } as const;
const museumSource = "Dated schedule at https://www.hrm.org/calendar/ and admission at https://www.hrm.org/plan-your-visit/";
type Listing = Omit<EventInput, "id" | "start" | "end" | "lateEntry" | "admission">;

/** Dec 26 venue calendars. Keep the break's extra weekday programs and holiday closures explicit. */
export function yonkersBreak(now: Date, area: string): EventInput[] {
  const events: EventInput[] = [];
  function add(key: string, date: string, at: number, finish: number | null, listing: Listing) {
    const start = fromLocal(date, at, ZONE);
    const end = finish === null ? null : fromLocal(date, finish, ZONE);
    if (now >= (end ?? start)) return;
    events.push({
      ...listing, id: `${key}:${date}:${at}`, admission: "ticket", lateEntry: false,
      start: start.toISOString(), end: end?.toISOString() ?? null,
    });
  }

  if (area === "bronxville") {
    // OSM node 6952593996, 84 Kraft Avenue. Use the shorter Sunday list on the
    // venue's home page where it differs from the individual film page.
    const screenings = [
      ["debut", "The Debut", "the-debut", "R", 105, [
        ["2026-12-26", [690, 840, 990, 1140]], ["2026-12-27", [690, 840, 990, 1140]],
        ["2026-12-28", [690, 840, 990, 1140]],
      ]],
      ["avengers", "Avengers: Doomsday", "avengers-doomsday", "PG-13", 165, [
        ["2026-12-26", [660, 870, 1080, 1290]], ["2026-12-27", [660, 870, 1080]],
        ["2026-12-28", [720, 930, 1140]],
      ]],
      ["dune", "Dune: Part Three", "dune-part-three", "PG-13", 150, [
        ["2026-12-26", [810, 1005, 1200]], ["2026-12-27", [630, 1080]],
        ["2026-12-28", [690, 885, 1080, 1260]],
      ]],
    ] as const;
    for (const [key, title, slug, contentRating, runtime, dates] of screenings) {
      for (const [date, starts] of dates) {
        for (const at of starts) add("film:bronxville-" + key, date, at, null, {
          place: pictureHouse, title: "Film: " + title, kinds: ["film"], contentRating,
          url: `https://www.thepicturehouse.org/bronxville/movie/${slug}/`,
          typicalMinutes: runtime + 20,
          tip: `${contentRating}, ${runtime} min film. Allow time for previews. Check seats and ticket prices before heading to Kraft Avenue.`,
          evidence: "The cinema lists this start on its film page or https://www.thepicturehouse.org/bronxville/home/ and gives the rating and runtime. No exact finish, price or availability confirmed.",
        });
      }
    }
  }

  if (area === "yonkers") {
    const weekends = ["2026-12-26", "2026-12-27", "2027-01-02", "2027-01-03"];
    const weekdays = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"];
    for (const date of [...weekends, ...weekdays]) {
      const weekend = weekends.includes(date);
      add("show:creature-cabinet", date, weekend ? 660 : 720, 1020, {
        place: museum, title: "Draw a new species for the museum’s cabinet of creatures",
        kinds: ["art", "museums"], forAdults: true, selfPaced: true, price: general,
        url: weekend ? "https://www.hrm.org/events/art-nature-workshop-cabinet-of-colorful-creatures/"
          : "https://www.hrm.org/events/art-and-nature-workshop-cabinet-of-colorful-creatures/",
        tip: "Start with an insect silhouette in the Greene Education Center. Your framed drawing joins the lobby installation.",
        evidence: museumSource + " The adult workshop starts at 11 am on weekends and noon on break weekdays.",
      });
      // One highlights tour per day. Keep the 3 pm slot open for the last family backpack checkout.
      add("show:hrm-highlights", date, 780, null, {
        place: museum, title: "See Christopher Marley’s Exquisite Creatures on a guided museum tour",
        kinds: ["museums", "art"], price: general,
        url: "https://www.hrm.org/events/museum-highlights-tour-2/",
        tip: "Look for patterns in the insects on the Museum Highlights Tour. Included with admission, $15 adults and $8 ages 3–18.",
        evidence: museumSource + " The museum lists a 1 pm tour with no published end.",
      });
      if (date !== "2026-12-26") add("show:hrm-holiday-sky", date, 840, 900, {
        place: museum, title: "Find tonight’s planets over Yonkers in a live planetarium show",
        kinds: ["museums"], price: { min: 23, currency: "USD" },
        url: "https://www.hrm.org/events/the-sky-tonight-holiday-edition/",
        tip: "The Sky Tonight explores winter stars and holiday traditions. Best for 8+. Book ahead. Museum and show $23, ages 3–18 $14.",
        evidence: museumSource + " Live 60-minute show at 2 pm except Dec 26. No late entry per https://www.hrm.org/planetarium/",
      });
    }

    // Keep Dec 26–27 for the confirmed origami drop-in in localShows.
    // These other projects have recommended ages but no guaranteed late entry.
    const projects = [
      ["waving-snowman", "family-art-workshop-waving-snowman", "Build a waving snowman from cups and straws",
        4, weekdays],
      ["wooden-ornament", "family-art-workshop-wooden-winter-ornament", "Make a wooden winter ornament with felt and buttons",
        4, ["2026-12-29", "2026-12-31", "2027-01-03"]],
      ["structural-color", "family-science-workshop-the-magic-of-structural-color", "Discover how butterfly wings make color without pigment",
        6, ["2027-01-02", "2027-01-03", "2027-01-09", "2027-01-10"]],
    ] as const;
    for (const [key, slug, title, age, dates] of projects) {
      for (const date of dates) add("show:hrm-" + key, date, 720, 960, {
        place: museum, title, kinds: ["museums", "art"], price: general,
        forKids: true, childProgram: {}, selfPaced: true, url: `https://www.hrm.org/events/${slug}/`,
        tip: `Best for ages ${age}+. Head to the Greene Education Center. The workshop is included with entry, $15 adults and $8 ages 3–18.`,
        evidence: museumSource + " The noon–4 pm family workshop is included with general admission.",
      });
    }
  }
  return events;
}
