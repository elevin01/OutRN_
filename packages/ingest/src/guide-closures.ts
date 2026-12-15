import { fromLocal } from "@outrn/core";
import type { Queryable } from "@outrn/db";
import { writeFacts } from "@outrn/facts";

const ZONE = "America/New_York";
const readAt = fromLocal("2026-12-15", 0, ZONE);

const closures = [
  {
    id: "node/1705829296", name: "growlers", alias: "growlers beer bistro",
    evidence: "Growlers closed on December 28, 2025. Closing announcement and subsequent tenant report. " +
      "https://www.bars10.com/US/Tuckahoe/160733317318009/Growlers-Beer-Bistro " +
      "https://cindyschwallrealestate.com/blog/whats-open-whats-coming-eastchester-and-tuckahoes-fall-2026-food-map",
  },
  {
    id: "node/12505080430", name: "ernie's wine bar & eats", alias: "ernie's wine bar",
    evidence: "Former tenant of 7 Pondfield Road replaced by La Maison. Also closed in Overture 3c45b2a3-c9c8-4dee-857f-ce564e67c0ff. " +
      "https://garayteam.com/blog/bronxvilles-new-restaurants-are-run-by-people-who-never-really-left " +
      "https://restaurantguru.com/Ernies-Wine-Bar-Eastchester",
  },
];

/** Both captures contain these nodes. Never close a replacement tenant based on the address. */
export async function applyGuideClosures(tx: Queryable, areaSlug: string, runId: string, now: Date): Promise<string[]> {
  if (now < readAt || (areaSlug !== "bronxville" && areaSlug !== "white_plains")) return [];
  const changed: string[] = [];
  for (const entry of closures) {
    const { rows } = await tx.query<{ id: string }>(
      `select distinct v.id from source_entities s
         join entity_links l on l.source_entity_id = s.id and l.superseded_by is null and l.decision <> 'rejected'
         join venues v on v.id = l.venue_id and v.publish_state <> 'merged'
        where s.source_id = 'osm' and s.external_id = $1 and s.deleted_at is null
          and lower(s.raw->'tags'->>'name') = $2 and lower(v.canonical_name) in ($2, $3)`,
      [entry.id, entry.name, entry.alias],
    );
    if (rows.length !== 1) continue;
    const id = rows[0]!.id;
    const result = await writeFacts(tx, [{
      subjectKind: "venue", subjectId: id, sourceId: "local_guide", sourceRecord: "closure:osm:" + entry.id,
      attribute: "business_status", value: { status: "closed_permanently" }, evidenceClass: "published",
      evidence: entry.evidence, fetchedAt: readAt, confidence: 0.9, ingestionRunId: runId,
    }]);
    if (result.rejected.length) throw new Error(result.rejected.map((r) => r.reason).join(", "));
    if (result.inserted || result.superseded) changed.push(id);
  }
  return changed;
}
