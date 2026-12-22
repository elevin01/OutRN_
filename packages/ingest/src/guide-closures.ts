import { fromLocal } from "@outrn/core";
import type { Queryable } from "@outrn/db";
import { writeFacts } from "@outrn/facts";

const ZONE = "America/New_York";
const readAt = fromLocal("2026-12-15", 0, ZONE);

export interface GuideClosure {
  id: string;
  name: string;
  alias?: string;
  /** A relocation keeps the name. Only retire the former storefront. */
  formerPin?: { lat: number; lon: number };
  /** Local date the source reported the closure, independent of the guide import. */
  reported: string;
  reviewed?: string;
  evidence: string;
}

export const GUIDE_CLOSURES: readonly GuideClosure[] = [
  {
    // Same phone, different tenant. Never transfer the old menu, diet tags or schedule.
    id: "node/7938969566", name: "full moon pizza", reported: "2026-05-13", reviewed: "2026-12-21",
    formerPin: { lat: 40.9413492, lon: -73.8375695 },
    evidence: "Full Moon at 26 Palmer replaced by Bronxville Pizza Station. May 13 report, September Overture capture and current operator. " +
      "https://maps.roadtrippers.com/us/bronxville-ny/food-drink/bronxville-pizza-station-bronxville-ny--0 " +
      "https://bronxvillepizzastation.com/",
  },
  {
    id: "node/11515450682", name: "harkawik", reported: "2024-08-01",
    formerPin: { lat: 40.7156401, lon: -73.9913906 },
    evidence: "Harkawik moved from 30 Orchard Street to 88 Walker Street in Tribeca. " +
      "https://twocoatsofpaint.com/2024/08/nyc-selected-gallery-guide-august-2024.html " +
      "https://alexfeim.substack.com/p/2024-nyc-gallery-landscape-shifts " +
      "https://www.harkawik.com/about",
  },
  {
    id: "node/7191405785", name: "the grand delancey", alias: "grand delancey", reported: "2024-02-09",
    evidence: "The beer bar at 115 Delancey St closed before the rest of the Market Line. " +
      "https://ny.eater.com/2024/2/9/24067412/the-market-line-closing-essex-crossing " +
      "https://untappd.com/v/the-grand-delancey/9523460",
  },
  {
    // The same capture includes two other branches. Match only the City Center node.
    id: "node/3013650235", name: "barnes & noble", alias: "barnes and noble", reported: "2025-04-20",
    evidence: "The company announced April 20, 2025 as the final day at 230 Main Street in White Plains. " +
      "https://dailyvoice.com/article/barnes-noble-to-close-location-in-white-plains-heres-when/",
  },
  {
    id: "node/1705829296", name: "growlers", alias: "growlers beer bistro", reported: "2025-12-28",
    evidence: "Growlers closed on December 28, 2025. Closing announcement and subsequent tenant report. " +
      "https://www.bars10.com/US/Tuckahoe/160733317318009/Growlers-Beer-Bistro " +
      "https://cindyschwallrealestate.com/blog/whats-open-whats-coming-eastchester-and-tuckahoes-fall-2026-food-map",
  },
  {
    // The Bronxville Overture capture already listed the business as permanently closed on this date.
    id: "node/12505080430", name: "ernie's wine bar & eats", alias: "ernie's wine bar", reported: "2026-09-29",
    evidence: "Former tenant of 7 Pondfield Road replaced by La Maison. Also closed in Overture 3c45b2a3-c9c8-4dee-857f-ce564e67c0ff. " +
      "https://garayteam.com/blog/bronxvilles-new-restaurants-are-run-by-people-who-never-really-left " +
      "https://restaurantguru.com/Ernies-Wine-Bar-Eastchester",
  },
];

/** Captures can overlap across areas. Never close a replacement tenant based on the address. */
export async function applyGuideClosures(
  tx: Queryable, areaSlug: string, runId: string, now: Date, closures: readonly GuideClosure[] = GUIDE_CLOSURES,
): Promise<string[]> {
  if (now < readAt || !["bronxville", "white_plains", "les", "yonkers"].includes(areaSlug)) return [];
  const touched = new Set<string>();
  const kept: { id: string; sourceRecord: string }[] = [];
  for (const entry of closures) {
    const fetchedAt = entry.reviewed ? fromLocal(entry.reviewed, 0, ZONE) : readAt;
    if (now < fetchedAt) continue;
    const { rows } = await tx.query<{ id: string }>(
      `select distinct v.id from source_entities s
         join entity_links l on l.source_entity_id = s.id and l.superseded_by is null and l.decision <> 'rejected'
         join venues v on v.id = l.venue_id and v.publish_state <> 'merged'
        where s.source_id = 'osm' and s.external_id = $1 and s.deleted_at is null
          and lower(s.raw->'tags'->>'name') = $2 and lower(v.canonical_name) in ($2, $3)
          and ($4::float8 is null or (
            ST_DWithin(s.geom, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, 20)
            and ST_DWithin(v.geom, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, 20)
          ))`,
      [entry.id, entry.name, entry.alias ?? entry.name, entry.formerPin?.lon ?? null, entry.formerPin?.lat ?? null],
    );
    if (rows.length !== 1) continue;
    const id = rows[0]!.id;
    const sourceRecord = "closure:osm:" + entry.id;
    const result = await writeFacts(tx, [{
      subjectKind: "venue", subjectId: id, sourceId: "local_guide", sourceRecord,
      attribute: "business_status", value: { status: "closed_permanently" }, evidenceClass: "published",
      evidence: entry.evidence, sourceUpdatedAt: fromLocal(entry.reported, 0, ZONE),
      fetchedAt, confidence: 0.9, ingestionRunId: runId,
    }]);
    if (result.rejected.length) throw new Error(result.rejected.map((r) => r.reason).join(", "));
    kept.push({ id, sourceRecord });
    // The writer can correct source_updated_at even when the claim hash hasn't changed.
    touched.add(id);
  }
  // Match both halves of the claim. A node can be relinked to a different venue between imports.
  const retired = await tx.query<{ subject_id: string }>(
    `update facts f set superseded_at = now()
       where f.subject_kind = 'venue' and f.source_id = 'local_guide' and f.attribute = 'business_status'
         and f.fetched_at <= $3 and f.source_record like 'closure:osm:%' and f.evidence_class = 'published' and f.superseded_at is null
         and not exists (
           select 1 from unnest($1::uuid[], $2::text[]) as active(subject_id, source_record)
            where active.subject_id = f.subject_id and active.source_record = f.source_record
         )
       returning f.subject_id`,
    [kept.map((k) => k.id), kept.map((k) => k.sourceRecord), now],
  );
  for (const row of retired.rows) touched.add(row.subject_id);
  return [...touched];
}
