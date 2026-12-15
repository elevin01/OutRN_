import { contentHash, fromLocal, websiteUrl, type Category, type FactInput } from "@outrn/core";
import { assertSourceAllowed, getArea, withTx, type Db } from "@outrn/db";
import { materializeSubjects, retractSourceFactsExcept, writeFacts } from "@outrn/facts";
import { resolveOne } from "@outrn/identity";
import { finishRun, startRun } from "@outrn/sources";
import { ingestEvents } from "./events.js";
import { applyGuideClosures } from "./guide-closures.js";
import { GUIDE } from "./guide-data.js";
import { seasonalEvents } from "./seasonal.js";

export interface GuideVenue {
  key: string;
  area: "white_plains" | "bronxville" | "les";
  name: string;
  category: Category;
  lat: number;
  lon: number;
  pin: string;
  url: string;
  sources?: string[];
  hours: string;
  /** Inclusive local last day for the published schedule. A replay cannot extend this. */
  through: string;
  admission: "walk_in" | "reservation_available" | "reservation" | "ticket" | "unknown";
  tip: string;
  subtype?: string;
  minAge?: number;
  price?: { free: true } | { min: number; max?: number };
  minimum?: number;
  typical?: number;
  /** An optional recommendation with a published schedule. Never a ticket guarantee. */
  session?: { dates: string[]; start: number; minutes: number; extraPerPerson?: number; text: string };
  /** Evening door rules can be stricter than afternoon family hours. */
  adultsFromHour?: number;
  familyOnly?: true;
  requiresGroup?: true;
  leadMinutes?: number;
}

const SOURCE = "local_guide";
const ZONE = "America/New_York";
const readAt = fromLocal("2026-12-15", 0, ZONE);

/** Trace every card back to its own venue. No verification timestamp or live slot claim. */
export function guideFacts(v: GuideVenue, venueId: string, runId: string, now: Date): FactInput[] {
  const until = fromLocal(v.through, 1440, ZONE);
  if (now < readAt || now >= until) return [];
  if (!websiteUrl(v.url)?.startsWith("https://") || !Number.isFinite(+until)) throw new Error("Invalid guide entry " + v.key);
  const facts: FactInput[] = [];
  const add = (attribute: FactInput["attribute"], value: unknown, estimate = false) => {
    facts.push({
      subjectKind: "venue", subjectId: venueId, sourceRecord: v.key, sourceId: SOURCE,
      attribute, value, evidenceClass: estimate ? "estimate" : "published",
      evidence: [v.url, ...(v.sources ?? [])].join(" "), fetchedAt: readAt,
      lineageGroup: "firstparty:" + new URL(v.url).hostname, ingestionRunId: runId,
      validUntil: until, confidence: estimate ? 0.6 : 0.8,
    });
  };
  add("name", { value: v.name });
  add("category", { value: v.category });
  add("website", { value: v.url });
  add("opening_hours", { osm: v.hours });
  add("admission", { requirement: v.admission });
  add("indoor_outdoor", { value: v.category === "park" ? "outdoor" : "indoor" });
  add("outing_tip", { text: v.tip, ...(v.typical ? { typical: v.typical } : {}), ...(v.session ? { session: v.session } : {}) }, true);
  // A listing is not proof that a business is operating. A reported closure wins.
  add("business_status", { status: "operating" }, true);
  if (v.subtype) add("subtype", { value: v.subtype });
  const { familyOnly, requiresGroup, leadMinutes, adultsFromHour } = v;
  if (familyOnly || requiresGroup || leadMinutes || adultsFromHour) {
    add("entry_rules", {
      ...(familyOnly && { familyOnly }), ...(requiresGroup && { requiresGroup }),
      ...(leadMinutes && { leadMinutes }), ...(adultsFromHour && { adultsFromHour }),
    });
  }
  if (v.minAge !== undefined) add("age_limit", { minAge: v.minAge });
  if (v.minimum) add("min_useful_minutes", { minutes: v.minimum });
  if (v.price) add("price", { ...v.price, currency: "USD", basis: "per_person" });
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
      for (const v of entries) {
        if (now < readAt || now >= fromLocal(v.through, 1440, ZONE)) continue;
        active.push(v.key);
        const point = { lat: v.lat, lon: v.lon };
        const raw = { ...v, tags: { name: v.name, website: v.url } };
        const entity = await tx.query<{ id: string }>(
          `insert into source_entities (source_id, external_id, kind, raw, content_hash, geom, first_seen_run_id, last_seen_run_id, fetched_at)
           values ($1, $2, 'venue', $3, $4, ST_SetSRID(ST_MakePoint($5, $6),4326)::geography, $7, $7, $8)
           on conflict (source_id, external_id) do update set raw = excluded.raw, content_hash = excluded.content_hash,
             geom = excluded.geom, last_seen_run_id = excluded.last_seen_run_id, fetched_at = excluded.fetched_at
           returning id`,
          [SOURCE, v.key, JSON.stringify(raw), contentHash(raw), v.lon, v.lat, runId, readAt],
        );
        const resolved = await resolveOne(tx, {
          sourceEntityId: entity.rows[0]!.id, areaId: area.id, timezone: area.timezone,
          record: { name: v.name, category: v.category, point, website: v.url, phone: null, housenumber: null, street: null, brand: null, xids: {} },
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
        `update facts f set superseded_at = now() from source_entities se
          where f.subject_kind = 'venue' and f.source_id = $1 and se.source_id = $1 and f.source_record = se.external_id
            and se.raw->>'area' = $2 and f.superseded_at is null and not (f.source_record = any($3::text[]))
          returning f.subject_id`,
        [SOURCE, areaSlug, active],
      );
      for (const row of retired.rows) touched.add(row.subject_id);
      if (touched.size) await materializeSubjects(tx, "venue", [...touched], now);
      return { venues: active.length, inserted, retired: retired.rows.length };
    });
    const events = areaSlug === "white_plains" ? seasonalEvents(now) : [];
    const listing = areaSlug === "white_plains"
      ? await ingestEvents(db, { source: SOURCE, events }, { areaSlug, replay: true, now, complete: true })
      : null;
    if (listing?.rejected.length) throw new Error(JSON.stringify(listing.rejected));
    const result = { ...counts, events: listing?.written ?? 0 };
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
