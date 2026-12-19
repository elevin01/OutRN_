import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

const zone = "America/New_York";
const today = "2026-12-19";

// Public schedules checked Dec 19. A flexible session can be joined in progress.
// Shows without a posted finish use an estimate and drop out at the advertised start.
export function smithtownPrograms(now: Date): EventInput[] {
  const events: EventInput[] = [];
  function add(id: string, date: string, hour: number, until: number | null, event: Omit<EventInput, "id" | "start" | "end">) {
    const start = fromLocal(date, hour * 60, zone);
    const end = until === null ? null : fromLocal(date, until * 60, zone);
    if (now < (end ?? start)) events.push({
      ...event, id: "smithtown:" + id + ":" + date, start: start.toISOString(), end: end?.toISOString() ?? null,
    });
  }

  add("mills-pond", today, 12, 16, {
    title: "Catch the last day of Small but Still Mighty",
    place: { name: "Mills Pond Gallery", lat: 40.8964967, lon: -73.1492304 },
    url: "https://www.millspondgallery.org/small-but-still-mighty-1",
    admission: "walk_in", selfPaced: true, price: { free: true }, kinds: ["art"],
    tip: "Look closely at the small works in this historic house. Use the rear lot at 176 Mills Pond Rd in St. James.",
    evidence: "Exhibition ends Dec 19. Saturday hours, free entry and parking at https://www.millspondgallery.org/contact",
  });
  for (const date of [today, "2026-12-26", "2027-01-02"]) {
    add("tabletop", date, 15, 23, {
      title: "Join a table at Long Island Tabletop",
      place: { name: "First Presbyterian Church, 175 E Main St", lat: 40.85672, lon: -73.18786 },
      url: date === today ? "https://www.meetup.com/longislandtabletop/events/317633240/" : "https://www.meetup.com/longislandtabletop/",
      admission: "walk_in", selfPaced: true, kinds: ["games"],
      tip: "Use the rear entrance and go upstairs to rooms 30 and 31. First visit free. $10 donation requested on later visits.",
      evidence: "Organizer lists three Saturday open gaming sessions, 3–11 pm through Jan 2. Games provided.",
    });
  }

  add("broken-nails", today, 19, null, {
    title: "See Broken Nails at Katie’s", place: { name: "Katie’s of Smithtown", lat: 40.855781, lon: -73.19975 },
    url: "https://happeningnext.com/event/broken-nails-rocks-the-holidays-at-katie%E2%80%99s-eid3a0ef8sjca",
    price: { min: 10, currency: "USD" }, kinds: ["live_music"], atBar: true, lateEntry: false, typicalMinutes: 120,
    tip: "Doors at 6, band at 7. $10 cover. Call 631-360-8556 about age rules and space at 145 W Main St.",
    evidence: "Band’s Dec 19 announcement gives doors, start and cover only.",
  });
  add("jingle-ball", today, 20, null, {
    title: "The Warped Tour Band’s pop-punk Jingle Ball",
    place: { name: "Napper Tandy’s, 15 E Main St", lat: 40.85548, lon: -73.1938853 },
    url: "https://happeningnext.com/event/emo-pop-punk-jingle-ball-with-the-warped-tour-band-eid3a0eenawvn",
    kinds: ["live_music"], atBar: true, lateEntry: false, typicalMinutes: 150,
    tip: "8 pm is doors. Call 631-360-0606 about the cover, set time and age requirement before heading out.",
    evidence: "Dec 20 at 01:00 UTC is Dec 19 at 8 pm in Smithtown. Band listing at https://linktr.ee/thewarpedtourband",
  });
  add("gioia", today, 20, null, {
    title: "Hear Jill Gioia sing Barbra Streisand with a live band",
    place: { name: "Live On The Porch, 602 Smithtown Bypass", lat: 40.83647, lon: -73.18571 },
    url: "https://liveontheporch.com/events/", price: { min: 35, max: null, currency: "USD" },
    kinds: ["live_music"], admission: "ticket", lateEntry: false, typicalMinutes: 120,
    tip: "Lobby opens at 6 for the 8 pm show. Check tickets and age rules. General admission seating is first come, first served.",
    evidence: "Venue lists 8 pm and tickets from $35. No guaranteed general admission seat or published end time.",
  });
  return events;
}
