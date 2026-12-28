import { fromLocal, localClock } from "@outrn/core";
import { GUIDE } from "./guide-data.js";
import { guideVenueAt } from "./guide.js";
import { guideEvents } from "./seasonal.js";

const ZONE = "America/New_York";

interface ReviewItem {
  area: string;
  kind: "hours and tip" | "session" | "season";
  name: string;
  sources: string[];
  expires: Date;
  expired: boolean;
}

/** Review the published files, even if the last session has already dropped out of the database.
 * Include today and the next seven New York dates. Never extend a listing by re-reading it. */
export function guideReview(now = new Date()) {
  const today = localClock(now, ZONE).date;
  const cutoff = fromLocal(today, 8 * 1440, ZONE);
  const through = localClock(new Date(+cutoff - 1), ZONE).date;
  const items: ReviewItem[] = [];
  function add(item: Omit<ReviewItem, "expired">) {
    if (item.expires <= cutoff) items.push({ ...item, expired: item.expires <= now });
  }

  for (const entry of GUIDE) {
    const v = guideVenueAt(entry, now);
    const venue = { area: v.area, name: v.name, sources: [v.url, ...(v.sources ?? [])] };
    const expires = fromLocal(v.through, 1440, ZONE);
    add({ ...venue, kind: "hours and tip", expires });
    const session = v.session;
    const last = session?.dates.slice().sort().at(-1);
    if (session && last) {
      const end = fromLocal(last, session.start + session.minutes, ZONE);
      if (end < expires) add({ ...venue, kind: "session", expires: end });
    }
  }

  // Start before the first listing to include expired seasons. One review per activity, not per visit.
  const seasons = new Map<string, Omit<ReviewItem, "expired">>();
  for (const area of ["white_plains", "yonkers", "bronxville", "les", "smithtown", "bronx", "new_rochelle"]) for (const event of guideEvents(new Date(0), area)) {
    if (!event.url) continue;
    const key = event.url + " " + event.title;
    const expires = new Date(event.end ?? event.start);
    const prior = seasons.get(key);
    if (!prior || prior.expires < expires) {
      seasons.set(key, { area, kind: "season", name: event.title, sources: [event.url], expires });
    }
  }
  for (const season of seasons.values()) add(season);

  items.sort((a, b) => +a.expires - +b.expires || a.name.localeCompare(b.name));
  const expired = items.filter((item) => item.expired).length;
  const areas = [...new Set(items.map((item) => item.area))].sort();
  const summary = items.length
    ? `Guide review (${areas.join(", ")}): ${expired} expired, ${items.length - expired} with a last day by ${through} ET. Run pnpm outrn ops guide for sources.`
    : `No guide listings need review through ${through} ET.`;
  return { items, summary };
}
