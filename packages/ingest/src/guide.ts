import { ACTIVITY_OF_CATEGORY, contentHash, fromLocal, websiteUrl, type Category, type DestinationKind, type FactInput, type IdeaBudget, type GameRates, type LaneRates, type ReducedAdmission } from "@outrn/core";
import { assertSourceAllowed, getArea, withTx, type Db } from "@outrn/db";
import { materializeSubjects, retractSourceFactsExcept, writeFacts } from "@outrn/facts";
import { matchKey, resolveOne } from "@outrn/identity";
import type { RoomHourPeak, RoomHourSchedule } from "@outrn/core";
import { finishRun, startRun } from "@outrn/sources";
import type { AdultCompanionRule, YouthRate } from "@outrn/core";
import { ingestEvents } from "./events.js";
import { ownSiteUrl } from "./firstparty-job.js";
import { applyGuideClosures } from "./guide-closures.js";
import { GUIDE } from "./guide-data.js";
import { guideEvents } from "./seasonal.js";

type GuideSeason = Pick<GuideVenue, "reviewed" | "through" | "hours" | "price" | "tip" | "solo" | "tipBudget" | "menu"> & {
  starts: string;
  url?: GuideVenue["url"];
  admission?: GuideVenue["admission"];
  nextSeason?: GuideSeason;
};

export interface GuideVenue {
  key: string;
  area: "white_plains" | "bronxville" | "les" | "yonkers" | "smithtown" | "bronx" | "tarrytown" | "new_rochelle";
  reviewed?: string;
  destination?: { kind: DestinationKind; note: string };
  name: string;
  category: Category;
  lat: number;
  lon: number;
  pin: string;
  /** A sourced correction for place details. Keep it out of the identity keys it corrects. */
  address?: string;
  url: string;
  sources?: string[];
  phone?: string;
  /** Same operator at a renamed storefront. Only use the legacy name for a matching map record. */
  renamedFrom?: { node: string; name: string; phone: string };
  kitchenHours?: string;
  cuisines?: string[];
  menu?: { url: string; items: { name: string; cents: number }[] };
  /** Sidewalk art has a daylight viewing window but no posted opening hours. */
  hours: string | null;
  /** Inclusive local last day for the published schedule. A replay cannot extend this. */
  through: string;
  /** A published schedule and rate change, under the same venue identity. */
  nextSeason?: GuideSeason;
  admission: "walk_in" | "reservation_available" | "reservation" | "ticket" | "unknown";
  tip: string;
  tipBudget?: IdeaBudget;
  /** Cheapest published project for a plan where each participant makes one. */
  projectMinimum?: number;
  /** Local arrival weekdays for the idea only. Sunday = 0. */
  tipDays?: number[];
  solo?: string;
  date?: string;
  family?: string;
  friends?: string;
  subtype?: string;
  wheelchair?: "yes" | "limited" | "no";
  minAge?: number;
  price?: { free: true } | { unknown: true; gameRates: GameRates; gameRatesMayVary?: true } | { unknown: true; lane: LaneRates }
    | { unknown: true; roomHour: number; roomCapacity?: number; roomHourIsMinimum?: true; roomHourPeak?: RoomHourPeak; roomHourSchedule?: RoomHourSchedule }
    | { unknown: true; min: number }
    | { min: number; max?: number; extraPurchaseRequired?: true; rangeIncludesRental?: true; reducedAdmission?: ReducedAdmission; forTwo?: {
    standard: number; peak: number; peakAfterHour: { weekday: number; hour: number }[];
  }; youthRate?: YouthRate };
  minimum?: number;
  /** Cheapest published cost of doing the suggested outing alone, when group prices are unknown. */
  soloMinimum?: number;
  /** Published cutoff for admission, in minutes before each day's closing. */
  lastEntryOffset?: number;
  /** Editorial time for a self-guided stop, distinct from a published session length. */
  suggestedMinimum?: number;
  typical?: number;
  /** An optional recommendation with a published schedule. Never a ticket guarantee. */
  session?: { dates: string[]; start: number; minutes: number; extraPerPerson?: number; text: string };
  /** Evening door rules can be stricter than afternoon family hours. */
  adultsFromHour?: number;
  /** Earlier parent/guardian requirement before the 21+ cutoff. */
  guardianAfter?: { underAge: number; hour: number; source: string };
  requires21PlusGuest?: true;
  requiresAdultBooker?: true;
  familyOnly?: true;
  requiresGroup?: true;
  /** Applies independently of a minimum age for entry. */
  requiresAdultCompanion?: AdultCompanionRule;
  /** Local school sessions when a school-aged visitor must check written permission. */
  schoolPermissionHours?: string;
  leadMinutes?: number;
}

const SOURCE = "local_guide";
const ZONE = "America/New_York";
const reviewedAt = (v: GuideVenue) => fromLocal(v.reviewed ?? "2026-12-15", 0, ZONE);

export function guideVenueAt(venue: GuideVenue, now: Date): GuideVenue {
  if (!venue.nextSeason) return venue;
  const { nextSeason, ...current } = venue;
  const { starts, ...next } = nextSeason;
  return now < fromLocal(starts, 0, ZONE) ? current : guideVenueAt({ ...current, ...next }, now);
}

// An article about a mural is a useful card link. Its publisher does not own the viewing spot.
function guideWebsite(v: GuideVenue) {
  return v.subtype === "public_art" || v.subtype === "installation_art" ? null : ownSiteUrl(v.url);
}

/** Trace every card back to its own venue. No verification timestamp or live slot claim. */
export function guideFacts(venue: GuideVenue, venueId: string, runId: string, now: Date): FactInput[] {
  const v = guideVenueAt(venue, now);
  if (v.guardianAfter && (!v.adultsFromHour || v.guardianAfter.hour >= v.adultsFromHour)) {
    throw new Error("Expected a guardian rule before 21+ hours for " + v.key);
  }
  const readAt = reviewedAt(v);
  const until = fromLocal(v.through, 1440, ZONE);
  if (now < readAt || now >= until) return [];
  if (!websiteUrl(v.url)?.startsWith("https://") || !Number.isFinite(+until)) throw new Error("Invalid guide entry " + v.key);
  if (v.requiresAdultCompanion === true && !v.minAge) throw new Error("Missing participant age floor for " + v.key);
  const own = guideWebsite(v);
  const facts: FactInput[] = [];
  const add = (attribute: FactInput["attribute"], value: unknown, estimate = false) => {
    facts.push({
      subjectKind: "venue", subjectId: venueId, sourceRecord: v.key, sourceId: SOURCE,
      attribute, value, evidenceClass: estimate ? "estimate" : "published",
      evidence: [v.url, ...(v.menu ? [v.menu.url] : []), ...(v.sources ?? []),
        ...(attribute === "entry_rules" && v.guardianAfter ? [v.guardianAfter.source] : [])].join(" "), fetchedAt: readAt,
      lineageGroup: own ? "firstparty:" + new URL(own).hostname : SOURCE, ingestionRunId: runId,
      validUntil: attribute === "entry_rules" ? null : until, confidence: estimate ? 0.6 : 0.8,
    });
  };
  add("name", { value: v.name });
  add("category", { value: v.category });
  if (v.destination) add("destination", v.destination);
  if (v.address) add("address", { value: v.address });
  add("website", { value: v.url });
  if (v.phone) add("phone", { value: v.phone });
  if (v.kitchenHours) add("kitchen_hours", { osm: v.kitchenHours });
  if (v.cuisines) add("cuisine", { values: v.cuisines });
  if (v.menu) {
    add("menu_preview", { items: v.menu.items });
    add("links", { menu: v.menu.url });
  }
  if (v.projectMinimum !== undefined) {
    if (v.price || v.category !== "activity") throw new Error("Invalid project minimum for " + v.key);
    add("price", { currency: "USD", basis: "per_person", unknown: true, projectMinimum: v.projectMinimum });
  }
  if (v.hours) add("opening_hours", { osm: v.hours });
  else if (v.category !== "viewpoint" || v.subtype !== "public_art") throw new Error("Missing hours for " + v.key);
  add("admission", { requirement: v.admission });
  add("indoor_outdoor", { value: ACTIVITY_OF_CATEGORY[v.category] === "outdoors" ? "outdoor" : "indoor" });
  add("outing_tip", {
    text: v.tip,
    ...(v.tipBudget && { budget: v.tipBudget }),
    ...(v.tipDays && { weekdays: v.tipDays }),
    ...(v.solo && { solo: v.solo }),
    ...(v.date && { date: v.date }),
    ...(v.friends && { friends: v.friends }),
    ...(v.family && { family: v.family }),
    ...(v.typical && { typical: v.typical }),
    ...(v.suggestedMinimum && { suggestedMinimum: v.suggestedMinimum }),
    ...(v.session && { session: v.session }),
  }, true);
  // A listing is not proof that a business is operating. A reported closure wins.
  add("business_status", { status: "operating" }, true);
  if (v.wheelchair) add("wheelchair", { value: v.wheelchair });
  if (v.subtype) add("subtype", { value: v.subtype });
  const { familyOnly, requiresGroup, requires21PlusGuest, requiresAdultBooker, leadMinutes, adultsFromHour } = v;
  if (familyOnly || requiresGroup || requires21PlusGuest || requiresAdultBooker || leadMinutes || adultsFromHour || v.requiresAdultCompanion || v.schoolPermissionHours || v.minAge) {
    add("entry_rules", {
      reviewAfter: until.toISOString(), ...(v.minAge && { ageFloor: v.minAge }),
      ...(v.requiresAdultCompanion && { requiresAdultCompanion: v.requiresAdultCompanion }),
      ...(v.schoolPermissionHours && { schoolPermissionHours: { osm: v.schoolPermissionHours } }),
      ...(familyOnly && { familyOnly }), ...(requiresGroup && { requiresGroup }),
      ...(requires21PlusGuest && { requires21PlusGuest }), ...(requiresAdultBooker && { requiresAdultBooker }),
      ...(leadMinutes && { leadMinutes }), ...(adultsFromHour && { adultsFromHour }),
      ...(v.guardianAfter && { guardianAfter: { underAge: v.guardianAfter.underAge, hour: v.guardianAfter.hour } }),
    });
  }
  if (v.minAge !== undefined) add("age_limit", { minAge: v.minAge });
  if (v.minimum) add("min_useful_minutes", { minutes: v.minimum });
  if (v.lastEntryOffset !== undefined) add("last_entry_offset", { minutes: v.lastEntryOffset });
  if (v.price && v.soloMinimum !== undefined) throw new Error("Conflicting price rules for " + v.key);
  if (v.price) add("price", { ...v.price, currency: "USD", basis: "per_person" });
  else if (v.soloMinimum !== undefined) {
    add("price", { currency: "USD", basis: "per_person", unknown: true, soloMinimum: v.soloMinimum });
  }
  return facts;
}

/** Import a linked guide alongside the normal captures. Never change an area's launch state. */
export async function ingestGuide(db: Db, areaSlug: string, now = new Date()) {
  await assertSourceAllowed(db, SOURCE, "retain");
  const area = await getArea(db, areaSlug);
  const entries = GUIDE.filter((v) => v.area === areaSlug);
  const runId = await startRun(db, { sourceId: SOURCE, areaId: area.id, kind: "replay", params: { areaSlug } });
  try {
    const counts = await withTx(db, async (tx) => {
      const touched = new Set(await applyGuideClosures(tx, areaSlug, runId, now));
      const active: string[] = [];
      let inserted = 0;
      const reviewPrefix = `pending:${areaSlug}:`;
      const restricted: { id: string; key: string }[] = [];
      for (const entry of entries) {
        const v = guideVenueAt(entry, now);
        const readAt = reviewedAt(v);
        if (now < readAt) continue;
        if (now >= fromLocal(v.through, 1440, ZONE)) {
          // A lapsed timetable is no evidence a group or age rule was lifted. Even on a
          // fresh database, guard an independently listed venue if its identity is unambiguous.
          // Never create a place, restore its hours, or apply a rule to a replacement tenant.
          if (!(v.familyOnly || v.requiresGroup || v.requires21PlusGuest || v.requiresAdultBooker || v.adultsFromHour || v.requiresAdultCompanion || v.minAge)) continue;
          const matches = await tx.query<{ id: string }>(
            `select v.id from venues v
              where v.publish_state = 'eligible' and v.name_key = $1
                and ST_DWithin(v.geom, ST_SetSRID(ST_MakePoint($2, $3),4326)::geography, 100)
                and exists (select 1 from facts f where f.subject_id = v.id and f.subject_kind = 'venue'
                  and f.attribute = 'name' and f.source_id <> 'local_guide' and f.evidence_class='published'
                  and f.superseded_at is null and (f.valid_until is null or f.valid_until > $4)) limit 2`,
            [matchKey(v.name), v.lon, v.lat, now],
          );
          if (matches.rows.length !== 1) continue;
          const id = matches.rows[0]!.id;
          const rule = guideFacts(v, id, runId, readAt).find((f) => f.attribute === "entry_rules");
          if (!rule) continue;
          const key = reviewPrefix + v.key;
          const result = await writeFacts(tx, [{ ...rule, sourceRecord: key }]);
          if (result.rejected.length) throw new Error(v.key + ": invalid entry rule");
          inserted += result.inserted;
          restricted.push({ id, key });
          touched.add(id);
          continue;
        }
        active.push(v.key);
        const point = { lat: v.lat, lon: v.lon };
        // Retain the card link but never use a shared ordering platform to
        // match this venue, either now or when a later source reads its tags.
        const website = guideWebsite(v);
        const raw = { ...v, tags: { name: v.name, ...(website && { website }) } };
        const entity = await tx.query<{ id: string }>(
          `insert into source_entities (source_id, external_id, kind, raw, content_hash, geom, first_seen_run_id, last_seen_run_id, fetched_at)
           values ($1, $2, 'venue', $3, $4, ST_SetSRID(ST_MakePoint($5, $6),4326)::geography, $7, $7, $8)
           on conflict (source_id, external_id) do update set raw = excluded.raw, content_hash = excluded.content_hash,
             geom = excluded.geom, last_seen_run_id = excluded.last_seen_run_id, fetched_at = excluded.fetched_at
           returning id`,
          [SOURCE, v.key, JSON.stringify(raw), contentHash(raw), v.lon, v.lat, runId, readAt],
        );
        let matchName = v.name;
        if (v.renamedFrom) {
          const legacy = await tx.query(
            `select 1 from source_entities s join entity_links l on l.source_entity_id=s.id
             join venues v on v.id=l.venue_id
             where s.source_id='osm' and s.external_id=$1 and s.deleted_at is null
               and l.superseded_by is null and l.decision <> 'rejected' and v.publish_state='eligible'
               and v.canonical_name=$2 and s.raw->'tags'->>'name'=$2
               and s.raw->'tags'->>'contact:phone'=$3
               and ST_DWithin(v.geom, ST_SetSRID(ST_MakePoint($4,$5),4326)::geography, 15)`,
            [v.renamedFrom.node, v.renamedFrom.name, v.renamedFrom.phone, v.lon, v.lat],
          );
          if (legacy.rows.length === 1) matchName = v.renamedFrom.name;
        }
        const resolved = await resolveOne(tx, {
          sourceEntityId: entity.rows[0]!.id, areaId: area.id, timezone: area.timezone,
          record: { name: matchName, category: v.category, point, website, phone: v.phone ?? null, housenumber: null, street: null, brand: null, xids: {} },
        });
        const id = resolved.venueId;
        const facts = guideFacts(v, id, runId, now);
        const result = await writeFacts(tx, facts);
        if (result.rejected.length) throw new Error(v.key + ": " + result.rejected.map((r) => r.reason).join(", "));
        inserted += result.inserted;
        await retractSourceFactsExcept(tx, "venue", id, SOURCE, facts.map((f) => f.attribute), v.key);
        touched.add(id);
      }
      // Retire this area's previous guide entries without touching other records of the same place.
      const retired = await tx.query<{ subject_id: string }>(
        `update facts f set superseded_at = now()
          where f.subject_kind = 'venue' and f.source_id = $1 and f.superseded_at is null and (
            (not (f.source_record = any($3::text[])) and exists (
              select 1 from source_entities se where se.source_id = $1 and se.external_id = f.source_record
                and se.raw->>'area' = $2
            ))
            or (starts_with(f.source_record, $4) and not exists (
              select 1 from unnest($5::uuid[], $6::text[]) as r(id,key)
                where f.subject_id=r.id and f.source_record=r.key
            ))
          ) returning f.subject_id`,
        [SOURCE, areaSlug, active, reviewPrefix, restricted.map((r) => r.id), restricted.map((r) => r.key)],
      );
      for (const row of retired.rows) touched.add(row.subject_id);
      if (touched.size) await materializeSubjects(tx, "venue", [...touched], now);
      return { venues: active.length, inserted, retired: retired.rows.length };
    });
    const events = guideEvents(now, areaSlug);
    const listing = await ingestEvents(db, { source: SOURCE, events }, { areaSlug, replay: true, now, complete: true });
    if (listing.rejected.length) throw new Error(JSON.stringify(listing.rejected));
    const result = { ...counts, events: listing.written };
    await finishRun(db, runId, { status: "succeeded", counts: result });
    return result;
  } catch (e) {
    await finishRun(db, runId, { status: "failed", error: (e as Error).message });
    throw e;
  }
}

/** Let independent evidence take over when guide claims expire, even on long-running servers.
 * Never replay a guide, refresh its read date or fetch its URLs as part of this sweep. */
export async function expireGuideFacts(db: Db, now: Date): Promise<number> {
  await assertSourceAllowed(db, SOURCE, "derive");
  return withTx(db, async (tx) => {
    const due = await tx.query<{ id: string }>(
      `select v.id from venues v
        where v.id in (
          select subject_id from current_facts
           where subject_kind = 'venue' and valid_until <= $1 and $2 = any(source_ids)
        )
        order by v.id limit 100 for update of v skip locked`,
      [now, SOURCE],
    );
    const ids = due.rows.map((r) => r.id);
    if (ids.length) await materializeSubjects(tx, "venue", ids, now);
    return ids.length;
  });
}
