import SunCalc from "suncalc";
import { DEFAULT_MAX_TRAVEL_MINUTES, fromLocal, haversineMetres, localClock, matchKey, maxReachMetres, parkingBufferAt, PROGRAMME_CATEGORIES, VERIFIED_AT_SQL, withoutStatusLabel, type Attribute, type Category, type LatLon, type TravelMode } from "@outrn/core";
import { loadCategoryPolicies, loadParkingRule, type Queryable } from "@outrn/db";
import { identifiesVenue } from "@outrn/facts";
import { loadNearbyParking } from "./parking.js";
import type { Candidate, CategoryPolicy, FactView, NearbyParking, OccurrenceView, RequestContext, Shortlist } from "./types.js";

/**
 * Loads candidates from the materialized tables. The request path reads current_facts, venues,
 * occurrences, overrides and derived parking only — never raw source records and never an external API.
 */


interface VenueRow {
  id: string;
  canonical_name: string;
  category: Category;
  lat: number;
  lon: number;
  timezone: string;
  parent_venue_id: string | null;
  facts: Record<string, { value: unknown; confidence: string; evidence_class: FactView["evidenceClass"]; valid_until: string | null; independent_sources: number; sources: string[] | null; conflict: boolean | null; verified_at: string | null }>;
  boost: string | null;
  excluded: boolean;
  has_landmark: boolean;
  brand: string | null;
}

interface OccRow {
  id: string;
  venue_id: string;
  title: string;
  start_at: Date;
  end_at: Date | null;
  entry_cutoff_at: Date | null;
  late_entry: boolean | null;
  status: OccurrenceView["status"];
}

export type ListingFacts = Record<string, Pick<VenueRow["facts"][string], "sources" | "valid_until" | "evidence_class" | "value">>;

/** Until the expiry job runs, use the same identity check as materialization. A fresh report
 * about an expired venue must not bring it back without its admission rules. */
export function expiredGuideListing(doc: ListingFacts, now: Date): boolean {
  let expired = false;
  for (const [attribute, f] of Object.entries(doc)) {
    if (f.valid_until && new Date(f.valid_until) <= now) {
      if (f.sources?.includes("local_guide")) expired = true;
    } else if (identifiesVenue(attribute, f.evidence_class, f.sources, f.value)) return false;
  }
  return expired;
}

function toFacts(raw: VenueRow["facts"], now: Date): Partial<Record<Attribute, FactView>> {
  const out: Partial<Record<Attribute, FactView>> = {};
  for (const [k, v] of Object.entries(raw ?? {})) {
    const validUntil = v.valid_until ? new Date(v.valid_until) : null;
    if (validUntil && validUntil <= now) continue; // expiry enforced at request time even if the job is late
    out[k as Attribute] = { value: v.value, confidence: Number(v.confidence), evidenceClass: v.evidence_class, validUntil, independentSources: v.independent_sources, sources: v.sources ?? [], conflict: v.conflict ?? false, verifiedAt: v.verified_at ? new Date(v.verified_at) : null };
  }
  return out;
}

// A separately pinned event_site and a directory venue can host the same
// performance. Keep their venue facts separate. Only share negative evidence
// for one matching show, and never pass a warning through a chain of pins.
function applyShowWarnings(rows: OccRow[], venues: Map<string, VenueRow>, checks: Map<string, string>): void {
  type Warnings = Map<string, "cancelled" | "sold_out">;
  const warnings = new Map<string, Warnings>();
  // matchKey drops non-Latin letters. Preserve those names rather than
  // treating unrelated titles (including mixed-script titles) as identical.
  const identity = (value: string) => {
    const plain = value.normalize("NFKD").replace(/\p{M}/gu, "");
    return /[\p{L}\p{N}]/u.test(plain.replace(/[a-z0-9]/gi, "")) ? value : matchKey(value) || value;
  };
  const key = (o: OccRow) => Math.floor(+o.start_at / 60_000) + "|" + identity(withoutStatusLabel(o.title));
  for (const o of rows) {
    const check = checks.get(o.id);
    const status = o.status === "cancelled" || check === "cancelled" ? "cancelled"
      : o.status === "sold_out" || check === "sold_out" ? "sold_out" : null;
    if (!status) continue;
    const show = key(o);
    const hosts = warnings.get(show) ?? new Map<string, "cancelled" | "sold_out">();
    if (hosts.get(o.venue_id) !== "cancelled") hosts.set(o.venue_id, status);
    warnings.set(show, hosts);
  }
  if (!warnings.size) return;

  const groups = new Map<string, { hosts: Warnings; pins: Map<string, VenueRow> }>();
  for (const o of rows) {
    const show = key(o);
    const hosts = warnings.get(show);
    if (!hosts) continue;
    const v = venues.get(o.venue_id)!;
    const name = identity(v.canonical_name);
    if (!name) continue;
    const group = JSON.stringify([show, name]);
    const entry = groups.get(group) ?? { hosts, pins: new Map<string, VenueRow>() };
    entry.pins.set(v.id, v);
    groups.set(group, entry);
  }
  for (const { hosts, pins } of groups.values()) {
    if (pins.size < 2) continue;
    const list = [...pins.values()];
    // Use the same 75 m limit as eventSiteFor. Reject multiple nearby matches in either direction.
    for (const site of list) {
      if (site.category !== "event_site") continue;
      const matches = list.filter(v => v.category !== "event_site" && haversineMetres(site, v) <= 75);
      if (matches.length !== 1) continue;
      const venue = matches[0]!;
      if (list.some(v => v.id !== site.id && v.category === "event_site" && haversineMetres(v, venue) <= 75)) continue;
      const left = hosts.get(site.id), right = hosts.get(venue.id);
      const status = left === "cancelled" || right === "cancelled" ? "cancelled" : left ?? right;
      if (status) hosts.set(site.id, status).set(venue.id, status);
    }
  }
  for (const o of rows) {
    if (o.status === "scheduled") o.status = warnings.get(key(o))?.get(o.venue_id) ?? o.status;
  }
}

export async function loadCandidates(q: Queryable, origin: LatLon, mode: TravelMode, now: Date, windowEnd: Date, maxTravelMinutes?: number, parkingBufferMinutes?: number, destinationMaxTravelMinutes?: number): Promise<Candidate[]> {
  // Search exactly as far as the travel estimate could ever call reachable, plus 5%; for destinations
  // and potential longer outings, fetch a superset. maxTravelFor enforces the limit per candidate.
  const buffer = parkingBufferMinutes === undefined ? {} : { parkingBufferForHour: () => parkingBufferMinutes };
  const radius = maxReachMetres(mode, maxTravelMinutes ?? DEFAULT_MAX_TRAVEL_MINUTES[mode], buffer) * 1.05;
  const destinationRadius = Math.max(radius, destinationMaxTravelMinutes ? maxReachMetres(mode, destinationMaxTravelMinutes, buffer) * 1.05 : 0);
  const venues = (
    await q.query<VenueRow>(
      // facts_doc is the venue's current facts, kept by materialization (VENUE_FACTS_DOC_SQL): one read per venue.
      `select v.id, v.canonical_name, v.category, ST_Y(v.geom::geometry) as lat, ST_X(v.geom::geometry) as lon, v.timezone, v.parent_venue_id,
              v.facts_doc as facts,
              (select sum(weight) from venue_overrides o where o.venue_id = v.id and o.kind = 'boost' and (o.expires_at is null or o.expires_at > $4)) as boost,
              exists(select 1 from venue_overrides o where o.venue_id = v.id and o.kind = 'exclude' and (o.expires_at is null or o.expires_at > $4)) as excluded,
              exists(select 1 from entity_links l join source_entities se on se.id = l.source_entity_id where l.venue_id = v.id and l.superseded_by is null and se.raw->'tags' ? 'wikidata') as has_landmark,
              (select se.raw->'tags'->>'brand' from entity_links l join source_entities se on se.id = l.source_entity_id where l.venue_id = v.id and l.superseded_by is null and se.raw->'tags' ? 'brand' limit 1) as brand
         from venues v
        where v.publish_state = 'eligible'
          and ST_DWithin(v.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $5)
          and (ST_DWithin(v.geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3) or v.facts_doc ? 'destination'
            or ($6 and (v.facts_doc ? 'outing_tip' or exists (
              select 1 from occurrences o where o.venue_id = v.id and o.start_at < $7 and o.end_at > $4
                and o.status = 'scheduled'))))`,
      [origin.lon, origin.lat, radius, now, destinationRadius, mode === "drive" && destinationRadius > radius, windowEnd],
    )
  ).rows.filter((v) => !expiredGuideListing(v.facts, now));
  const byVenue = new Map(venues.map((v) => [v.id, v]));
  const candidates: Candidate[] = venues.map((v) => ({
    kind: "venue",
    id: v.id,
    venueId: v.id,
    name: v.canonical_name,
    category: v.category,
    point: { lat: v.lat, lon: v.lon },
    timezone: v.timezone,
    facts: toFacts(v.facts, now),
    parentVenueId: v.parent_venue_id,
    boost: Number(v.boost ?? 0),
    excluded: v.excluded,
    hasLandmarkId: v.has_landmark,
    brand: v.brand,
  }));
  if (!venues.length) return candidates;
  // Where a driver would park, for every venue (occurrences share their venue's).
  const parking = mode === "drive" ? await loadNearbyParking(q, venues.map((v) => v.id)) : new Map<string, NearbyParking[]>();
  for (const c of candidates) c.parkingOptions = parking.get(c.venueId) ?? [];
  const occ = (
    await q.query<OccRow>(
      `select id, venue_id, title, start_at, end_at, entry_cutoff_at, late_entry, status from occurrences
        where venue_id = any($1::uuid[]) and status not in ('ended', 'withdrawn')
          and coalesce(end_at, start_at + interval '2 hours') > $2 and start_at < $3`,
      [venues.map((v) => v.id), now, windowEnd],
    )
  ).rows;
  // A programme venue with occurrences in the window is represented by them, not by a venue row;
  // the venue row stays only when nothing is loaded, and the engine excludes it as NO_PROGRAMME.
  const withProgramme = new Set(occ.map((o) => o.venue_id));
  const kept = candidates.filter((c) => !(withProgramme.has(c.venueId) && PROGRAMME_CATEGORIES.has(c.category)));
  // One query for every occurrence's facts, not one per occurrence.
  const occFactRows = occ.length
    ? (
        await q.query<{ subject_id: string; attribute: Attribute; value: unknown; confidence: string; evidence_class: FactView["evidenceClass"]; valid_until: Date | null; independent_sources: number; source_ids: string[]; conflict: boolean; verified_at: Date | null }>(
          `select cf.subject_id, cf.attribute, cf.value, cf.confidence, cf.evidence_class, cf.valid_until, cf.independent_sources, cf.source_ids, cf.conflict, ${VERIFIED_AT_SQL} as verified_at
             from current_facts cf where cf.subject_kind = 'occurrence' and cf.subject_id = any($1::uuid[])`,
          [occ.map((o) => o.id)],
        )
      ).rows
    : [];
  const factsByOccurrence = new Map<string, typeof occFactRows>();
  for (const f of occFactRows) factsByOccurrence.set(f.subject_id, [...(factsByOccurrence.get(f.subject_id) ?? []), f]);
  const checks = new Map<string, string>();
  for (const f of occFactRows) {
    if (f.attribute !== "admission_status" || f.conflict || (f.valid_until && f.valid_until <= now)) continue;
    const status = (f.value as { status?: string } | null)?.status;
    if (status === "cancelled" || status === "sold_out") checks.set(f.subject_id, status);
  }
  applyShowWarnings(occ, byVenue, checks);
  for (const o of occ) {
    const v = byVenue.get(o.venue_id)!;
    const facts = toFacts(v.facts, now);
    delete facts.opening_hours; // an occurrence has its own times
    delete facts.outing_tip; // the host's drop-in idea and duration do not describe its show
    // A free venue may charge for a show. Keep house restrictions (age, members
    // only, tickets, closures), but only the event can grant entry or quote a price.
    delete facts.price;
    const door = (facts.admission?.value as { requirement?: string } | undefined)?.requirement;
    if (door === "walk_in" || door === "reservation_available") delete facts.admission;
    if ((facts.admission_status?.value as { status?: string } | undefined)?.status === "confirmed") delete facts.admission_status;
    for (const f of factsByOccurrence.get(o.id) ?? []) {
      if (f.valid_until && f.valid_until <= now) continue; // expiry enforced at request time, as for venue facts
      // Walk-in or ticketed can describe a members' event. Neither opens a private venue to the public.
      if (f.attribute === "admission" && door === "members_only") continue;
      facts[f.attribute] = { value: f.value, confidence: Number(f.confidence), evidenceClass: f.evidence_class, validUntil: f.valid_until, independentSources: f.independent_sources, sources: f.source_ids, conflict: f.conflict, verifiedAt: f.verified_at };
    }
    kept.push({
      kind: "occurrence",
      id: o.id,
      venueId: o.venue_id,
      name: o.title,
      venueName: v.canonical_name,
      category: v.category,
      point: { lat: v.lat, lon: v.lon },
      timezone: v.timezone,
      facts,
      occurrence: { id: o.id, title: o.title, start: o.start_at, end: o.end_at, entryCutoff: o.entry_cutoff_at, lateEntry: o.late_entry, status: o.status },
      parentVenueId: v.parent_venue_id,
      boost: Number(v.boost ?? 0),
      excluded: v.excluded,
      hasLandmarkId: v.has_landmark,
      brand: v.brand,
      parkingOptions: parking.get(o.venue_id) ?? [],
    });
  }
  return kept;
}

export async function loadPolicies(q: Queryable): Promise<Map<string, CategoryPolicy>> {
  const rows = await loadCategoryPolicies(q);
  const out = new Map<string, CategoryPolicy>();
  for (const [k, r] of rows) out.set(k, { category: r.category, minUsefulMinutes: r.min_useful_minutes, admissionBufferMinutes: r.admission_buffer_minutes, kitchenCloseOffsetMinutes: r.kitchen_close_offset_minutes, lastEntryDefaultMinutes: r.last_entry_default_minutes, activityType: r.activity_type });
  return out;
}

/** Parking buffer for a drive departing at `now`, from the area's parking rule (undefined = engine default). */
export async function loadParkingBuffer(q: Queryable, areaSlug: string, now: Date, timezone: string): Promise<number | undefined> {
  const rule = await loadParkingRule(q, areaSlug);
  return rule ? parkingBufferAt(rule, localClock(now, timezone).hour) : undefined;
}

export function sunsetAt(p: LatLon, date: Date): Date | null {
  const t = SunCalc.getTimes(date, p.lat, p.lon).sunset;
  return t && !Number.isNaN(t.getTime()) ? t : null;
}

/** Sunset on the local calendar day of `at` (at 10pm in New York the UTC day is already tomorrow). */
export function sunsetOn(p: LatLon, at: Date, timezone: string): Date | null {
  return sunsetAt(p, fromLocal(localClock(at, timezone).date, 12 * 60, timezone));
}

/**
 * Persist a run for replay and the debug view. Context is coarsened: no precise coordinates, and a
 * device's seen/dismissed history and taste are reduced to counts, so runs never become an activity log.
 */
export async function persistRun(q: Queryable, areaId: string | null, ctx: RequestContext, s: Shortlist, durationMs: number): Promise<string> {
  // A taste is learned from what this person did: a run keeps only how many interests it weighed.
  const { seenIds, dismissedIds, taste, ...rest } = ctx;
  const coarse = { ...rest, origin: { lat: +ctx.origin.lat.toFixed(2), lon: +ctx.origin.lon.toFixed(2) }, offset: s.offset, seenCount: seenIds?.length ?? 0, dismissedCount: dismissedIds?.length ?? 0, tasteCount: taste?.size ?? 0 };
  const results = s.all.map((e) => ({
    item_kind: e.candidate.kind,
    item_id: e.candidate.id,
    class: e.class,
    excluded_by: e.excludedBy,
    reasons: e.reasons,
    unresolved: e.unresolved,
    // Without the taste match: across every candidate it would spell out the taste.
    scores: { evidence: e.scores.evidence, fit: e.scores.fit, appeal: e.scores.appeal, novelty: e.scores.novelty },
    useful_minutes: e.timing?.usefulMinutes ?? null,
    travel_minutes: e.timing?.travel.minutes ?? null,
  }));
  const shortlist = s.items.map((e) => ({ item_kind: e.candidate.kind, item_id: e.candidate.id, class: e.class, reason_codes: e.reasons, cta: e.cta }));
  const r = await q.query<{ id: string }>(
    `insert into recommendation_runs (area_id, context, candidate_count, results, shortlist, engine_version, weights_version, duration_ms)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [areaId, JSON.stringify(coarse), s.all.length, JSON.stringify(results), JSON.stringify(shortlist), s.engineVersion, s.weightsVersion, durationMs],
  );
  return r.rows[0]!.id;
}

/** How long recommendation runs are kept (they hold coarsened request context). */
export const RUN_RETENTION_DAYS = 30;

/** Delete runs older than the retention period, oldest first, at most `limit` per call. Returns how many. */
export async function pruneRuns(q: Queryable, now: Date, limit = 500): Promise<number> {
  const cutoff = new Date(now.getTime() - RUN_RETENTION_DAYS * 86_400_000);
  const r = await q.query(
    `delete from recommendation_runs where id in (select id from recommendation_runs where created_at < $1 order by created_at limit $2)`,
    [cutoff, limit],
  );
  return r.rowCount ?? 0;
}
