import { adultCompanionRule, ageOrHeight, contentHash, haversineMetres, isDrinkTitle, isInterest, websiteUrl, type FactInput, type Interest, type LatLon } from "@outrn/core";
import { assertSourceAllowed, audit, getArea, loadParkingRule, withTx, type Db, type Queryable } from "@outrn/db";
import { materializeSubjects, retractSourceFactsExcept, writeFacts } from "@outrn/facts";
import { eventSiteFor, matchKey } from "@outrn/identity";
import { finishRun, startRun } from "@outrn/sources";
import { youthRate } from "@outrn/core";
import { z } from "zod";
import { resolveVenueRef } from "./founder.js";
import { ingestExtentFor } from "./pipeline.js";

/**
 * Events from a file: what is happening, when and where, from any source allowed to keep what it
 * gives (the founder's own list today; NYC Parks, libraries and ticketing later, each converting its
 * feed to this shape). An event is held at a venue we know (by id or name), or at a place of its
 * own: a pier for fireworks, a street fair's block. That place becomes an event site, a venue shown
 * only through its events. Everything is checked before anything is written; an event that fails a
 * check is reported and left out, the rest are written.
 *
 *   { "source": "founder", "events": [{ "id": "...", "title": "...", "start": "...", "place": {...} }] }
 */

export const EVENTS_FILE_MAX = 2000;
/** The longest an event may run: a festival weekend, a fair's week. */
export const EVENT_MAX_DAYS = 14;
/** How far ahead an event may be listed. */
export const EVENT_MAX_AHEAD_DAYS = 400;
/** An event without an end is taken to last this long, for deciding it is over. */
const DEFAULT_EVENT_HOURS = 2;

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    // Control characters are not text: a NUL fails a whole write; the rest (C0, DEL, C1) hide what a
    // title says, and direction marks, overrides and isolates make it read as something else.
    .refine((s) => !/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(s), "contains control characters");

const Place = z.union([
  z.object({ venue: text(120) }).strict(),
  z.object({ name: text(120), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).strict(),
]);

const EventInput = z
  .object({
    /** Stable for the source: the same id updates the same event. */
    id: z.string().min(1).max(120).regex(/^[\w.:@/-]+$/, "letters, digits and . : @ / - _ only"),
    title: text(200),
    start: z.string().datetime({ offset: true }),
    end: z.string().datetime({ offset: true }).nullable().optional(),
    status: z.enum(["scheduled", "cancelled", "sold_out"]).optional(),
    /** A mandatory purchase on top of the stated ticket floor. No amount is inferred. */
    extraPurchaseRequired: z.literal(true).optional(),
    /** False for fixed entry. True only for a documented drop-in window. */
    lateEntry: z.boolean().optional(),
    /** Published last admission within a documented drop-in window. */
    entryCutoff: z.string().datetime({ offset: true }).optional(),
    /** The event's own page: https, a public host. */
    url: z.string().max(2000).optional(),
    /** What it is, as interest ids (live_music, festivals…). */
    kinds: z.array(z.string()).min(1).max(4).optional(),
    /** The organizer identifies the program itself as a gallery exhibition. */
    programCategory: z.literal("gallery").optional(),
    /** Made for children, as the source says ("Best for Kids"). */
    forKids: z.literal(true).optional(),
    /** A child needs an adult, without restricting adult-only parties. */
    requiresAdultCompanion: adultCompanionRule.optional(),
    /** A ticketed guide event that requires an adult and a child to enter together. */
    familyOnly: z.literal(true).optional(),
    ageOrHeight: ageOrHeight.optional(),
    /** An open session where a shorter visit is meaningful. No permission for late entry. */
    selfPaced: z.literal(true).optional(),
    outdoors: z.literal(true).optional(),
    /** The organizer says its published schedule may change with the weather. */
    weatherDependent: z.literal(true).optional(),
    tip: text(125).optional(),
    /** Local guide estimate for a set without a published finish. */
    typicalMinutes: z.number().int().min(1).max(480).optional(),
    /** Oldest intended child in a published audience range, distinct from admission. */
    audienceMaxAge: z.number().int().min(0).max(17).optional(),
    /** The guide's source explicitly directs participation to children. */
    childProgram: z.object({ supervisionUnder: z.number().int().min(1).max(18).optional() }).strict().optional(),
    /** The guide's source targets adults without necessarily restricting admission. */
    forAdults: z.literal(true).optional(),
    /** The guide's source targets teens and adults without necessarily restricting admission. */
    forTeensAndAdults: z.literal(true).optional(),
    /** Minimum age to get in, as the event states it. */
    minAge: z.number().int().min(0).max(25).optional(),
    /** A film's US MPA rating, separate from venue-specific admission rules. */
    contentRating: z.enum(["G", "PG", "PG-13", "R", "NC-17", "NR"]).optional(),
    /** Held in a bar, pub or brewery. Its site is only a name and a point, so nothing else says so:
     * with no age stated, it is probably 21+ for a party with a minor (an estimate, never an exclusion). */
    atBar: z.literal(true).optional(),
    admission: z.enum(["walk_in", "ticket", "reservation"]).optional(),
    /** Omit max for a fixed price. Explicit null means the source lists only a starting price. */
    price: z.union([
      z.object({ free: z.literal(true) }).strict(),
      z.object({
        min: z.number().min(0).max(10_000), max: z.number().min(0).max(10_000).nullish(),
        currency: z.literal("USD"), youthRate: youthRate.optional(),
      }).strict().refine(p => !p.youthRate || ((p.max === undefined || p.max === p.min) && p.youthRate.amount < p.min),
        "youth rate needs a higher fixed price"),
    ]).optional(),
    place: Place,
    /** How much demand there is for it, 0 to 1, as the source measures it (SeatGeek's score). */
    popularity: z.number().min(0).max(1).optional(),
    /** How this is known (the founder's own list needs it: "flyer at the pier, 10/1"). */
    evidence: text(500).optional(),
  })
  .strict()
  .refine((e) => e.lateEntry !== true || (e.selfPaced && e.kinds?.length && e.end && Date.parse(e.end) > Date.parse(e.start) && e.url && e.evidence),
    "lateEntry: a drop-in window needs a self-paced event kind, published end, source link and evidence")
  .refine((e) => !e.entryCutoff || (e.lateEntry === true && e.end &&
    Date.parse(e.start) < Date.parse(e.entryCutoff) && Date.parse(e.entryCutoff) < Date.parse(e.end)),
    "entryCutoff: expected a published last admission between the drop-in opening and closing")
  .refine((e) => !e.contentRating || e.kinds?.includes("film"),
    "contentRating: expected a film event")
  .refine((e) => !e.programCategory || (e.kinds?.includes("art") && e.url && e.evidence),
    "programCategory: a gallery exhibition needs an art kind, source link and evidence")
  .refine((e) => !e.weatherDependent || (e.outdoors && e.kinds?.length && e.url && e.evidence),
    "weatherDependent: expected an outdoor event with a kind, source link and evidence")
  .refine((e) => !e.extraPurchaseRequired || (e.price && "min" in e.price && e.price.max === null),
    "price: extra purchase needs a ticket floor with no known total");

export const EventsFile = z.object({ source: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/), events: z.array(z.unknown()).max(EVENTS_FILE_MAX) }).strict();
export type EventInput = z.infer<typeof EventInput>;
export { EventInput as eventInputSchema };

export interface EventsSummary {
  runId: string;
  source: string;
  area: string;
  events: number;
  written: number;
  sitesCreated: number;
  /** Events an earlier listing had that no area's listing has any more (complete listings only). */
  withdrawn: number;
  rejected: { index: number; id: string | null; reason: string }[];
}

/** An event's own words for an age limit: "21+", "18 +". */
const TITLE_AGE = /\b(18|21)\s?\+(?!\d)/;

interface Checked {
  index: number;
  input: EventInput;
  start: Date;
  end: Date | null;
  url: string | null;
  kinds: Interest[];
  venueId: string | null;
}

/** Everything about one event that can be checked without writing; a reason when it fails. */
async function check(q: Queryable, raw: unknown, index: number, ctx: { source: string; areaId: string; areaSlug: string; center: LatLon; radiusM: number; now: Date }): Promise<Checked | { index: number; id: string | null; reason: string }> {
  const id = raw && typeof raw === "object" && typeof (raw as { id?: unknown }).id === "string" ? String((raw as { id: string }).id).slice(0, 120) : null;
  const fail = (reason: string) => ({ index, id, reason });
  const parsed = EventInput.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues.map((i) => `${i.path.join(".") || "event"}: ${i.message}`).join("; "));
  const e = parsed.data;
  // A separate event site has no venue rules to inherit. Never overwrite a real venue's rules.
  if (e.ageOrHeight && (ctx.source !== "local_guide" || "venue" in e.place || e.admission !== "walk_in" ||
    e.minAge !== undefined || TITLE_AGE.test(e.title) || !e.evidence || !e.tip)) {
    return fail("ageOrHeight: expected a sourced walk-in guide site without a hard age limit");
  }
  if (e.familyOnly && (ctx.source !== "local_guide" || "venue" in e.place || e.admission !== "ticket" || !e.evidence || !e.tip)) {
    return fail("familyOnly: expected a ticketed guide site with a sourced entry rule and visitor instructions");
  }
  if (e.requiresAdultCompanion && (ctx.source !== "local_guide" || "venue" in e.place || e.familyOnly || e.ageOrHeight ||
    !e.url || !e.evidence || !e.tip)) {
    return fail("requiresAdultCompanion: expected a guide site with a distinct sourced rule and instructions");
  }
  if (ctx.source === "founder" && !e.evidence) return fail("evidence: say how you know about this event");
  const start = new Date(e.start);
  const end = e.end ? new Date(e.end) : null;
  if (end && end < start) return fail("end: before the start");
  if (end && end.getTime() - start.getTime() > EVENT_MAX_DAYS * 86_400_000) return fail(`end: runs more than ${EVENT_MAX_DAYS} days`);
  if (start.getTime() - ctx.now.getTime() > EVENT_MAX_AHEAD_DAYS * 86_400_000) return fail(`start: more than ${EVENT_MAX_AHEAD_DAYS} days ahead`);
  if ((end ?? new Date(start.getTime() + DEFAULT_EVENT_HOURS * 3_600_000)) < ctx.now) return fail("already over");
  const url = e.url === undefined ? null : websiteUrl(e.url);
  if (e.url !== undefined && (!url || !url.startsWith("https://"))) return fail("url: not an https link to a public site");
  if ((e.audienceMaxAge !== undefined || e.childProgram) && (!e.forKids || ctx.source !== "local_guide" || !url || !e.evidence)) {
    return fail("audienceMaxAge or childProgram: expected a sourced guide program for kids");
  }
  if (e.forAdults && (e.forKids || e.familyOnly || ctx.source !== "local_guide" || !url || !e.evidence)) {
    return fail("forAdults: expected a sourced guide program for adults");
  }
  if (e.forTeensAndAdults && (e.forAdults || e.forKids || e.familyOnly || ctx.source !== "local_guide" || !url || !e.evidence)) {
    return fail("forTeensAndAdults: expected a sourced guide program for teens and adults");
  }
  const kinds = e.kinds ?? [];
  const unknown = kinds.filter((k) => !isInterest(k));
  if (unknown.length) return fail(`kinds: not interests: ${unknown.join(", ")}`);
  if (new Set(kinds).size !== kinds.length) return fail("kinds: listed twice");
  if (e.price && "max" in e.price && e.price.max != null && e.price.max < e.price.min) return fail("price: max below min");
  let venueId: string | null = null;
  if ("venue" in e.place) {
    try {
      const v = await resolveVenueRef(q, e.place.venue, { areaSlug: ctx.areaSlug });
      if (v.area !== ctx.areaSlug) return fail(`place: ${v.name} is not in ${ctx.areaSlug}`);
      venueId = v.id;
    } catch (err) {
      return fail(`place: ${(err as Error).message.split("\n")[0]}`);
    }
  } else if (haversineMetres({ lat: e.place.lat, lon: e.place.lon }, ctx.center) > ctx.radiusM) {
    return fail(`place: outside ${ctx.areaSlug}`);
  }
  return { index, input: e, start, end, url, kinds: kinds as Interest[], venueId };
}

/** The facts an event states about itself, and the one age estimate a drink event, or one held in a bar, at a site of its own gets. */
export function eventFacts(c: Checked, occurrenceId: string, atSite: boolean, sourceId: string, runId: string, now: Date): FactInput[] {
  const e = c.input;
  const evidence = e.evidence ? `${sourceId}: ${e.evidence}` : `${sourceId} event ${e.id}`;
  const pub = (attribute: FactInput["attribute"], value: unknown, confidence: number): FactInput => ({
    subjectKind: "occurrence",
    subjectId: occurrenceId,
    attribute,
    value,
    evidenceClass: "published",
    sourceId,
    evidence,
    sourceUpdatedAt: now,
    fetchedAt: now,
    confidence,
    lineageGroup: sourceId,
    ingestionRunId: runId,
  });
  const out: FactInput[] = [];
  if (c.kinds.length) out.push(pub("event_kind", {
    interests: c.kinds,
    ...(e.programCategory && { programCategory: e.programCategory }),
    ...(e.selfPaced && { selfPaced: true }),
    ...(e.weatherDependent && { weatherDependent: true }),
  }, 0.8));
  if (e.contentRating) out.push(pub("content_rating", { system: "MPA", rating: e.contentRating }, 0.9));
  if (e.tip && sourceId === "local_guide") out.push({ ...pub("outing_tip", { text: e.tip, ...(!e.end && e.typicalMinutes && { typical: e.typicalMinutes }) }, 0.6), evidenceClass: "estimate" });
  if (e.outdoors) out.push(pub("indoor_outdoor", { value: "outdoor" }, 0.8));
  if (e.forAdults) {
    out.push(pub("audience", { adults: true }, 0.8));
  } else if (sourceId === "local_guide" && e.forTeensAndAdults) {
    out.push(pub("audience", { teensAndAdults: true }, 0.8));
  } else if (e.childProgram || e.audienceMaxAge !== undefined) {
    out.push(pub("audience", {
      kids: true,
      ...(e.childProgram && { childProgram: e.childProgram }),
      ...(e.audienceMaxAge !== undefined && { maxAge: e.audienceMaxAge }),
    }, 0.8));
  } else
  if (e.forKids || e.familyOnly) out.push(pub("audience", { kids: true }, 0.8));
  if (e.ageOrHeight) out.push(pub("entry_rules", { ageOrHeight: e.ageOrHeight }, 0.9));
  if (e.familyOnly) out.push(pub("entry_rules", { familyOnly: true }, 0.9));
  if (e.requiresAdultCompanion) out.push(pub("entry_rules", { requiresAdultCompanion: e.requiresAdultCompanion }, 0.9));
  if (c.url) out.push(pub("website", { value: c.url }, 0.8));
  if (e.admission) out.push(pub("admission", { requirement: e.admission }, 0.8));
  if (e.price) out.push(pub("price", "free" in e.price ? { currency: "USD", free: true } : {
    ...(e.price.youthRate && { youthRate: e.price.youthRate, basis: "per_person" }),
    currency: "USD", min: e.price.min, ...(e.price.max !== null && { max: e.price.max ?? e.price.min }),
    ...(e.extraPurchaseRequired && { extraPurchaseRequired: true }),
  }, 0.8));
  if (e.popularity !== undefined) out.push(pub("popularity", { score: e.popularity, source: sourceId }, 0.7));
  const titleAge = TITLE_AGE.exec(e.title);
  if (e.minAge !== undefined) out.push(pub("age_limit", { minAge: e.minAge }, 0.9));
  else if (titleAge) out.push({ ...pub("age_limit", { minAge: Number(titleAge[1]) }, 0.8), evidence: `title: ${JSON.stringify(e.title)}` });
  // Drink is the event: with no age stated, it is probably 21+ (the engine reads any event so, wherever
  // it is held; a site of its own keeps the estimate on record). So is one held in a bar: its site is a
  // separate event_site, so the bar's own caution for a party with a minor would not reach it.
  else if (atSite && (isDrinkTitle(e.title) || e.kinds?.includes("drinks"))) {
    out.push({ ...pub("age_limit", { minAge: 21 }, 0.5), evidenceClass: "estimate", sourceId: "category_policy", lineageGroup: "category_policy", evidence: `drink event at a site of its own, no age stated: ${JSON.stringify(e.title)}` });
  } else if (atSite && e.atBar) {
    out.push({ ...pub("age_limit", { minAge: 21 }, 0.5), evidenceClass: "estimate", sourceId: "category_policy", lineageGroup: "category_policy", evidence: `held in a bar, no age stated: ${JSON.stringify(e.title)}` });
  }
  return out;
}

export interface IngestEventsOptions {
  areaSlug: string;
  now?: Date;
  actor?: string;
  /**
   * The file is everything the source lists for the area (a feed read whole, not a hand-made list):
   * an event this area's previous listing had and this one does not loses the area's listing, and
   * one that has not ended and that no area lists any more is withdrawn.
   */
  complete?: boolean;
  /** Record what a partial area read did see, without withdrawing what it missed. */
  trackListings?: boolean;
  /** Calendar feeds share one source. Track all observations, retire only within a feed's complete read. */
  calendarCoverage?: { feeds: string[]; until: Date; fetchedAt: Date };
  /**
   * Run in the same transaction once the events are written, with each one written (its venue,
   * title and start): what replaces an older record of the same events retires it here, so both
   * happen or neither does.
   */
  afterWrite?: (tx: Queryable, written: readonly WrittenEvent[]) => Promise<void>;
  /** The events come from a saved read (`--from-file`), not the source now: the run says so, and is not news (see outrn refresh). */
  replay?: boolean;
}

/** An event as ingestEvents wrote it. */
export interface WrittenEvent {
  occurrenceId: string;
  venueId: string;
  title: string;
  start: Date;
}

export async function ingestEvents(db: Db, file: unknown, opts: IngestEventsOptions): Promise<EventsSummary> {
  const f = EventsFile.safeParse(file);
  if (!f.success) throw new Error(`events file: ${f.error.issues.map((i) => `${i.path.join(".") || "file"}: ${i.message}`).join("; ")}`);
  const { source, events } = f.data;
  await assertSourceAllowed(db, source, "retain");
  const now = opts.now ?? new Date();
  const area = await getArea(db, opts.areaSlug);
  const { radiusM } = ingestExtentFor(area, await loadParkingRule(db, area.slug));
  const center = { lat: Number(area.lat), lon: Number(area.lon) };
  const coverage = source === "calendars" ? opts.calendarCoverage : undefined;
  const observedAt = coverage?.fetchedAt ?? now;
  const params = { events: events.length, ...(coverage && { observedAt: observedAt.toISOString() }) };
  const runId = await startRun(db, { sourceId: source, areaId: area.id, kind: opts.replay ? "replay" : "events", params });
  const summary: EventsSummary = { runId, source, area: area.slug, events: events.length, written: 0, sitesCreated: 0, withdrawn: 0, rejected: [] };
  try {
    const checked: Checked[] = [];
    for (const [i, raw] of events.entries()) {
      const c = await check(db, raw, i, { source, areaId: area.id, areaSlug: area.slug, center, radiusM, now });
      if ("reason" in c) summary.rejected.push(c);
      else checked.push(c);
    }
    const ids = checked.map((c) => c.input.id);
    for (const [i, id] of ids.entries()) if (ids.indexOf(id) !== i) summary.rejected.push({ index: checked[i]!.index, id, reason: "id: listed twice in this file" });
    const unique = checked.filter((c, i) => ids.indexOf(c.input.id) === i);

    await withTx(db, async (tx) => {
      const venues = new Set<string>();
      const occurrences: string[] = [];
      const written: WrittenEvent[] = [];
      for (const c of unique) {
        const e = c.input;
        let venueId = c.venueId;
        const atSite = !venueId;
        if (!venueId && "name" in e.place) {
          const point = { lat: e.place.lat, lon: e.place.lon };
          // One source record per site: the same name at (nearly) the same point.
          const raw = { name: e.place.name, point };
          const se = await tx.query<{ id: string }>(
            `insert into source_entities (source_id, external_id, kind, raw, content_hash, geom, first_seen_run_id, last_seen_run_id, source_updated_at, fetched_at)
             values ($1, $2, 'venue', $3, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography, $7, $7, $8, $8)
             on conflict (source_id, external_id) do update set last_seen_run_id = excluded.last_seen_run_id, fetched_at = excluded.fetched_at
             returning id`,
            [source, `site/${matchKey(e.place.name)}@${point.lat.toFixed(4)},${point.lon.toFixed(4)}`, JSON.stringify(raw), contentHash(raw), point.lon, point.lat, runId, now],
          );
          const site = await eventSiteFor(tx, { sourceEntityId: se.rows[0]!.id, areaId: area.id, timezone: area.timezone, record: { name: e.place.name, category: "event_site", point, website: null, phone: null, housenumber: null, street: null, brand: null, xids: {} } });
          venueId = site.venueId;
          if (site.created) summary.sitesCreated++;
          const siteFact = (attribute: FactInput["attribute"], value: unknown): FactInput => ({ subjectKind: "venue", subjectId: site.venueId, attribute, value, evidenceClass: "published", sourceId: source, evidence: `${source}: where its events are held`, sourceUpdatedAt: now, fetchedAt: now, confidence: 0.8, lineageGroup: source, ingestionRunId: runId });
          const w = await writeFacts(tx, [siteFact("name", { value: e.place.name }), siteFact("category", { value: "event_site" }), siteFact("business_status", { status: "operating" })]);
          if (w.rejected.length) throw new Error(`site facts rejected: ${w.rejected.map((r) => `${r.attribute}: ${r.reason}`).join("; ")}`);
        }
        venues.add(venueId!);
        const occ = await tx.query<{ id: string }>(
          `insert into occurrences (venue_id, title, start_at, end_at, status, recurrence_key, late_entry, entry_cutoff_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8)
           on conflict (recurrence_key) where recurrence_key is not null
           do update set venue_id = excluded.venue_id, title = excluded.title, start_at = excluded.start_at, end_at = excluded.end_at,
             status = excluded.status, late_entry = excluded.late_entry, entry_cutoff_at = excluded.entry_cutoff_at
           returning id`,
          [venueId, e.title, c.start, c.end, e.status ?? "scheduled", `${source}:${e.id}`, e.lateEntry ?? null, e.entryCutoff ?? null],
        );
        const occurrenceId = occ.rows[0]!.id;
        occurrences.push(occurrenceId);
        written.push({ occurrenceId, venueId: venueId!, title: e.title, start: c.start });
        const facts = eventFacts(c, occurrenceId, atSite, source, runId, observedAt);
        const w = await writeFacts(tx, facts);
        if (w.rejected.length) throw new Error(`event ${e.id}: facts rejected: ${w.rejected.map((r) => `${r.attribute}: ${r.reason}`).join("; ")}`);
        // This source's record replaces its previous claims, including derived age estimates.
        // Other sources and events omitted from the file keep their own facts.
        for (const from of new Set([source, "category_policy"])) {
          await retractSourceFactsExcept(tx, "occurrence", occurrenceId, from, facts.filter((f) => f.sourceId === from).map((f) => f.attribute));
        }
        summary.written++;
      }
      if (opts.complete || opts.trackListings || coverage) {
        // Track partial reads too, so a later full read can retire these observations.
        await tx.query(
          `insert into event_listings (source_id, area_id, occurrence_id, run_id, seen_at) select $1, $2, o, $4, $5 from unnest($3::uuid[]) o
           on conflict (source_id, area_id, occurrence_id) do update set run_id = excluded.run_id, seen_at = excluded.seen_at`,
          [source, area.id, occurrences, runId, observedAt],
        );
      }
      if (opts.complete || coverage) {
        // Calendar recurrence keys are calendars:<feed-id>/<hash>. A refusal or cap on another
        // host must neither erase that host's shows nor keep a removed event here alive forever.
        const rejected = new Set(summary.rejected.map((r) => r.id?.split("/")[0]));
        const covered = coverage?.feeds.filter((id) => !rejected.has(undefined) && !rejected.has(id)).map((id) => `calendars:${id}`);
        const unlisted = (await tx.query<{ occurrence_id: string }>(
          `delete from event_listings l using occurrences o
            where l.source_id = $1 and l.area_id = $2 and l.run_id <> $3 and o.id = l.occurrence_id
              and ($4::text[] is null or (split_part(o.recurrence_key, '/', 1) = any($4) and o.start_at <= $5))
            returning l.occurrence_id`,
          [source, area.id, runId, covered ?? null, coverage?.until ?? null],
        )).rows.map((r) => r.occurrence_id);
        // Withdrawn once no area lists it, unless it is already over (its record stands as it was).
        const withdrawn = await tx.query(
          `update occurrences o set status = 'withdrawn', updated_at = now()
            where o.id = any($1::uuid[]) and o.status in ('scheduled', 'sold_out') and coalesce(o.end_at, o.start_at + interval '${DEFAULT_EVENT_HOURS} hours') > $2
              and not exists (select 1 from event_listings l where l.occurrence_id = o.id and l.source_id = $3)`,
          [unlisted, now, source],
        );
        summary.withdrawn = withdrawn.rowCount ?? 0;
      }
      if (opts.afterWrite) await opts.afterWrite(tx, written);
      if (occurrences.length) await materializeSubjects(tx, "occurrence", occurrences, now);
      if (venues.size) await materializeSubjects(tx, "venue", [...venues], now);
      await audit(tx, { actor: opts.actor ?? source, action: "events.ingest", targetKind: "area", targetId: area.id, after: { source, written: summary.written, sites_created: summary.sitesCreated, withdrawn: summary.withdrawn, rejected: summary.rejected.length } });
    });
    await finishRun(db, runId, { status: summary.rejected.length && !summary.written ? "failed" : summary.rejected.length ? "partial" : "succeeded", counts: { events: summary.events, written: summary.written, sites_created: summary.sitesCreated, withdrawn: summary.withdrawn, rejected: summary.rejected.length } });
    return summary;
  } catch (err) {
    await finishRun(db, runId, { status: "failed", error: (err as Error).message.slice(0, 500) });
    throw err;
  }
}
