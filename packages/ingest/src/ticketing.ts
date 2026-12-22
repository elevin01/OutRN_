import { readFile, writeFile } from "node:fs/promises";
import { type Interest, type LatLon } from "@outrn/core";
import { assertSourceAllowed, getArea, loadParkingRule, type Db, type Queryable } from "@outrn/db";
import { matchKey } from "@outrn/identity";
import { fetchTicketedEvents, parseTicketingCapture, type TicketedEvent, type TicketingCapture, type TicketingSource } from "@outrn/sources";
import { placeOf } from "./calendars.js";
import { ingestEvents, type EventInput, type EventsSummary, type WrittenEvent } from "./events.js";
import { ingestExtentFor } from "./pipeline.js";

/**
 * Ticketed events (Ticketmaster, SeatGeek) as events of an area: the ones within its reach for the
 * next TICKETING_DAYS, in the events file's shape, written by ingestEvents like any other source's.
 * An event is held at the venue we know by its name or address near where the API puts it, or at a
 * place of its own (an event site) when we know none there. A read of every page is the area's whole
 * listing, so an event the API no longer lists (taken down, moved) is withdrawn.
 */

export const TICKETING_DAYS = 14;
/** How far from the API's point a venue we know may stand and still be the event's venue. */
const VENUE_MATCH_M = 200;
/** The same event from the other API: at the same venue, starting within this many minutes. */
const SAME_EVENT_MINUTES = 30;

/** The environment variable each API's key is read from. */
export const TICKETING_KEYS: Readonly<Record<TicketingSource, string>> = { ticketmaster: "TICKETMASTER_API_KEY", seatgeek: "SEATGEEK_CLIENT_ID" };

/** What the APIs file events under, as interests: the first that fits each word, most specific first. */
const KIND_INTERESTS: readonly [RegExp, Interest][] = [
  [/\b(comedy|stand-?up|improv)\b/, "comedy"],
  [/\b(film|movies?|cinema|screenings?)\b/, "film"],
  [/\b(theat(?:re|er)|broadway|musicals?|opera|dance|ballet|cabaret|magic|circus|performance art)\b/, "theatre"],
  [/\b(fine art|multimedia|exhibits?|exhibitions?)\b/, "art"],
  [/\b(literary|lectures?|spoken word|talks?)\b/, "books"],
  [/\b(festivals?|fairs?)\b/, "festivals"],
  [/\b(sports?|basketball|baseball|football|hockey|soccer|tennis|boxing|wrestling|mma|nba|mlb|nfl|nhl|mls|wnba|ncaa\w*|wwe|ufc|racing)\b/, "sports"],
  [/\b(music|concerts?|classical|rock|pop|jazz|hip-hop|rap|r&b|country|electronic|folk|blues|latin|metal|alternative|indie|band|dj)\b/, "live_music"],
];
/** A segment that says only "a show": a comedy night is filed under Arts & Theatre too. */
const BROAD = new Set(["arts & theatre", "miscellaneous", "undefined", "other"]);
const FOR_KIDS = /\b(family|children'?s|kids)\b/;

export function ticketedKinds(kinds: readonly string[]): { kinds: Interest[]; forKids: boolean } {
  const specific = kinds.filter((k) => !BROAD.has(k));
  const words = specific.length ? specific : kinds;
  const out: Interest[] = [];
  for (const w of words) {
    const hit = KIND_INTERESTS.find(([re]) => re.test(w));
    if (hit && !out.includes(hit[1])) out.push(hit[1]);
  }
  // A comedy show is not also theatre because it is filed under Arts & Theatre's "Theatre" genre.
  const kept = out.includes("comedy") ? out.filter((k) => k !== "theatre") : out;
  return { kinds: kept.slice(0, 4), forKids: kinds.some((k) => FOR_KIDS.test(k)) };
}

/** At most `max` characters, cut at a word. */
function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).trimEnd()}…`;
}

/** The event in the events file's shape, its place still to be found. */
export function ticketedEventInput(e: TicketedEvent): Omit<EventInput, "place"> {
  const { kinds, forKids } = ticketedKinds(e.kinds);
  return {
    id: e.id,
    title: clip(e.title, 200),
    start: e.start,
    end: null,
    ...(e.status === "cancelled" ? { status: "cancelled" as const } : {}),
    ...(e.url?.startsWith("https://") ? { url: e.url } : {}),
    ...(kinds.length ? { kinds } : {}),
    ...(forKids ? { forKids: true as const } : {}),
    ...(e.adultsOnly ? { minAge: 21 } : {}),
    admission: "ticket",
    ...(e.price ? { price: { min: e.price.min, max: Math.max(e.price.min, e.price.max), currency: "USD" as const } } : {}),
    ...(e.popularity !== null ? { popularity: e.popularity } : {}),
  };
}

/** Words that join a title or bill unnamed extras, not name the show ("Celtics at Knicks", "Knicks vs. Celtics", "Mitski with Special Guests"). */
const JOINING = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "vs", "with", "featuring", "feat", "presents", "live", "special", "guest", "guests"]);
const titleWords = (title: string) => new Set(matchKey(title).split(" ").filter((w) => w && !JOINING.has(w)));

/**
 * Whether two titles name the same show: every word of one is in the other, a one-word title at most
 * one word shorter ("Hamlet", "Hamlet (Shakespeare)"), and nothing added that tells two apart (a
 * number: "Night 2", "Part II"). A word in common is not enough: "Late Night Jazz" is not "Late Night
 * Comedy" in the next room.
 */
function sameShow(a: string, b: string): boolean {
  const [x, y] = [titleWords(a), titleWords(b)];
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  if (!small.size || ![...small].every((w) => big.has(w))) return false;
  if (small.size === 1 && big.size > 2) return false;
  return ![...big].some((w) => !small.has(w) && /^(?:\d+|ii|iii|iv|vi{0,3}|ix|x|part)$/.test(w));
}

/**
 * The other API's listings of this event at this venue: starting within SAME_EVENT_MINUTES,
 * the same show by its title (sameShow). A cancelled listing still carries its age rule:
 * an age-less copy must not replace the listing that says the show is adults-only.
 */
async function otherListings(q: Queryable, source: TicketingSource, venueId: string, title: string, start: string | Date): Promise<string[]> {
  const other = source === "ticketmaster" ? "seatgeek" : "ticketmaster";
  const r = await q.query<{ id: string; title: string }>(
    `select o.id, o.title from occurrences o where o.venue_id = $1 and o.recurrence_key like $2
        and (o.status in ('scheduled', 'sold_out') or (o.status = 'cancelled' and exists (select 1 from current_facts f
          where f.subject_kind = 'occurrence' and f.subject_id = o.id and f.attribute = 'age_limit')))
        and o.start_at between $3::timestamptz - make_interval(mins => $4) and $3::timestamptz + make_interval(mins => $4)`,
    [venueId, `${other}:%`, start, SAME_EVENT_MINUTES],
  );
  return r.rows.filter((x) => sameShow(x.title, title)).map((x) => x.id);
}

export type TicketingSkip = "far" | "another_area" | "listed_by_other";

export interface TicketingIngestOptions {
  source: TicketingSource;
  areaSlug: string;
  /** Replay a saved read (`--save`) instead of asking the API. */
  fromFile?: string;
  saveTo?: string;
  /** Where the key is read from (default: process.env). */
  env?: Readonly<Record<string, string | undefined>>;
  now?: Date;
  log?: (line: string) => void;
}

export interface TicketingIngestSummary extends EventsSummary {
  read: number;
  skipped: Record<string, number>;
}

export async function ingestTicketedEvents(db: Db, opts: TicketingIngestOptions): Promise<TicketingIngestSummary> {
  const log = opts.log ?? (() => undefined);
  const { source } = opts;
  await assertSourceAllowed(db, source, "derive");
  if (!opts.fromFile) await assertSourceAllowed(db, source, "fetch");
  const area = await getArea(db, opts.areaSlug);
  const { radiusM } = ingestExtentFor(area, await loadParkingRule(db, area.slug));
  const center: LatLon = { lat: Number(area.lat), lon: Number(area.lon) };
  const now = opts.now ?? new Date();

  let capture: TicketingCapture;
  if (opts.fromFile) {
    capture = parseTicketingCapture(JSON.parse(await readFile(opts.fromFile, "utf8")), opts.fromFile);
    if (capture.source !== source) throw new Error(`${opts.fromFile} is a ${capture.source} capture, not ${source}`);
  } else {
    const keyName = TICKETING_KEYS[source];
    const key = (opts.env ?? process.env)[keyName]?.trim();
    if (!key) throw new Error(`${source}: set ${keyName} in the environment (a free key from the API's developer site)`);
    const read = await fetchTicketedEvents(source, { center, radiusM, from: now, until: new Date(now.getTime() + TICKETING_DAYS * 86_400_000), key });
    log(`read ${read.events.length} ${source} events within ${(radiusM / 1000).toFixed(1)} km${Object.keys(read.skipped).length ? ` (skipped: ${Object.entries(read.skipped).map(([k, n]) => `${k} ${n}`).join(", ")})` : ""}${read.complete ? "" : " (not every page: nothing withdrawn)"}`);
    capture = { outrn_capture: "ticketed-events", source, fetchedAt: read.fetchedAt.toISOString(), area: area.slug, complete: read.complete, events: read.events };
    if (opts.saveTo) await writeFile(opts.saveTo, JSON.stringify(capture), "utf8");
  }

  const skipped: Record<string, number> = {};
  const skip = (k: TicketingSkip) => (skipped[k] = (skipped[k] ?? 0) + 1);
  const memo = new Map<string, Awaited<ReturnType<typeof placeOf>>>();
  const events: EventInput[] = [];
  // A cancellation is evidence for the loader's exact show match, never a reason to
  // suppress another set within the looser 30-minute duplicate window. Pages may overlap.
  const cancelled = new Set(capture.events.filter((e) => e.status === "cancelled").map((e) => e.id));
  // A cancellation on an overlapping page may omit the same ID's age flag.
  // Keep a stated adult limit instead of treating that omission as all-ages entry.
  const adultIds = new Set(capture.events.filter((e) => e.adultsOnly).map((e) => e.id));
  const shadowed: { key: string; venue: string; start: string }[] = [];
  for (const e of capture.events) {
    if (e.status === "scheduled" && cancelled.has(e.id)) continue;
    const at = { lat: e.venue.lat, lon: e.venue.lon };
    const placed = await placeOf(db, [e.venue.name, ...(e.venue.address ? [e.venue.address] : [])], at, VENUE_MATCH_M, memo);
    if (placed && placed.area !== area.slug) {
      // That area's own read places it.
      skip("another_area");
      continue;
    }
    // Never one the API says is for adults: the other's listing (SeatGeek says nothing of age) must
    // not stand in for the one that carries the limit.
    if (placed && e.status === "scheduled" && !e.adultsOnly && (await otherListings(db, source, placed.venueId, e.title, e.start)).length) {
      shadowed.push({ key: `${source}:${e.id}`, venue: placed.venueId, start: e.start });
      skip("listed_by_other");
      continue;
    }
    events.push({ ...ticketedEventInput(adultIds.has(e.id) ? { ...e, adultsOnly: true } : e), place: placed ? { venue: placed.venueId } : { name: clip(e.venue.name, 120), lat: e.venue.lat, lon: e.venue.lon } });
  }
  if (Object.keys(skipped).length) log(`left out: ${Object.entries(skipped).map(([k, n]) => `${k} ${n}`).join(", ")}`);
  // Every page read is the area's whole listing, even an empty one (the API said there are none, not
  // that it failed: a failure throws above). A replay saved for another area holds that area's only.
  const sameArea = capture.area === area.slug;
  const complete = capture.complete && sameArea;
  // And the other's copy of an adults-only event, listed before this one, gives way to it in the same
  // transaction: it says nothing of age (SeatGeek never does), so a party with a minor would see it.
  // Cancellation does not establish that a nearby age-less copy admits children.
  const adultsOnly = events.filter((e) => e.minAge !== undefined).map((e) => `${source}:${e.id}`);
  const afterWrite = async (tx: Queryable, written: readonly WrittenEvent[]) => {
    // A provider has explicitly relisted its own cancelled ID. When another listing
    // already represents it, retire the warning without reviving an age-less copy.
    // A moved performance is not confirmation of the original time or location.
    if (shadowed.length) {
      await tx.query(
        `update occurrences o set status = 'withdrawn', updated_at = now()
           from unnest($1::text[], $2::uuid[], $3::timestamptz[]) as corrected(key, venue, starts)
          where o.recurrence_key = corrected.key and o.status = 'cancelled' and o.venue_id = corrected.venue
            and date_trunc('minute', o.start_at) = date_trunc('minute', corrected.starts)
            and not exists (select 1 from facts f where f.subject_kind = 'occurrence' and f.subject_id = o.id
              and f.source_id = $4 and f.superseded_at is null and f.fetched_at > $5)`,
        [shadowed.map((s) => s.key), shadowed.map((s) => s.venue), shadowed.map((s) => s.start), source, capture.fetchedAt],
      );
    }
    if (!adultsOnly.length) return;
    const mine = await tx.query<{ venue_id: string; title: string; start_at: Date }>(
      `select venue_id, title, start_at from occurrences where id = any($1::uuid[]) and recurrence_key = any($2::text[])`,
      [written.map((w) => w.occurrenceId), adultsOnly],
    );
    const copies: string[] = [];
    for (const o of mine.rows) copies.push(...(await otherListings(tx, source, o.venue_id, o.title, o.start_at)));
    if (copies.length) await tx.query(`update occurrences set status = 'withdrawn', updated_at = now() where id = any($1::uuid[]) and status in ('scheduled', 'sold_out')`, [copies]);
  };
  const s = await ingestEvents(db, { source, events }, {
    areaSlug: area.slug, now, actor: source, complete, trackListings: sameArea, afterWrite, replay: opts.fromFile !== undefined,
  });
  return { ...s, read: capture.events.length, skipped };
}
