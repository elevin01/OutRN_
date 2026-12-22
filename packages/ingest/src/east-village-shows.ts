import type { EventInput } from "./events.js";

type Show = (key: string, date: string, start: number, end: number | null,
  listing: Omit<EventInput, "id" | "start" | "end">) => void;

/** Venue pages checked December 19, 2026. Use the performance time, not doors. */
export function addEastVillageShows(show: Show) {
  // LES capture, OpenStreetMap node 9147146733, 505 E 6th St.
  const club = { name: "Club Cumming", lat: 40.7253473, lon: -73.9834179 };
  for (const [key, date, start, end, slug, title, tip] of [
    ["review-mode", "2026-12-23", 1170, 1260, "2026/12/23/review-mode-with-carson-olshansky",
      "Watch comics rewrite awkward encounters at Review Mode", "Doors at 7. You can submit your own story or just listen."],
    ["braided", "2026-12-30", 1140, 1230, "2026/12/30/grace-bahlers-braided",
      "Catch standup and improv together at Grace Bahler’s Braided", "Doors at 6:30. Olivia Von Blue hosts the show."],
  ] as const) {
    show(key, date, start, end, {
      place: club, title, kinds: ["comedy"], atBar: true, minAge: 21, admission: "ticket",
      price: { min: 15, max: null, currency: "USD" }, url: "https://clubcummingnyc.com/schedule/" + slug,
      tip: tip + " Bring ID, 21+. Check Eventbrite for tickets and fees.",
      evidence: "Club Cumming lists a 90-minute show, $15 general admission and ages 21+.",
    });
  }

  // LES capture, OpenStreetMap node 7167147108, 25 Avenue A.
  const berlin = { name: "Berlin Under A", lat: 40.7230062, lon: -73.9860348 };
  for (const [slug, date, start, ticket, title] of [
    ["absolutely-not-second-adolescence", "2026-12-29", 1140, 13.22, "Catch Absolutely Not’s shoegaze debut with Second Adolescence"],
    ["freeda-lou-amelia-saul", "2026-12-30", 1110, 20.07, "Hear Freeda Lou and Amelia Saul on a double bill"],
  ] as const) {
    show(slug, date, start, null, {
      place: berlin, title, kinds: ["live_music"], atBar: true, minAge: 21, admission: "ticket",
      price: { min: ticket, max: null, currency: "USD" }, url: "https://berlin.nyc/tm-event/" + slug + "/",
      tip: "Doors at 6 at 25 Avenue A. Bring ID, 21+. Check tickets, fees and the last set before going.",
      evidence: "Berlin lists ticket price, age and show time with no published finish. Dates at https://berlin.nyc/calendar/",
    });
  }
}
