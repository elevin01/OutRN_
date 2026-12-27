import { resolve } from "node:path";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { localClock } from "@outrn/core";
import { getArea, reset, testDatabaseAvailable, withTx } from "@outrn/db";
import { materializeSubjects, retractSourceFacts, writeFacts } from "@outrn/facts";
import { resolveOne } from "@outrn/identity";
import { startRun } from "@outrn/sources";
import { discoverSites } from "../src/firstparty-job.js";
import { applyGuideClosures } from "../src/guide-closures.js";
import { expireGuideFacts, ingestGuide } from "../src/guide.js";
import { GUIDE } from "../src/guide-data.js";
import { ingestOsmArea } from "../src/pipeline.js";
import { guideEvents } from "../src/seasonal.js";

const BASE = process.env["DATABASE_URL"] ?? "postgres://outrn@127.0.0.1:54329/outrn";
const available = await testDatabaseAvailable(BASE);
const now = new Date("2026-12-15T19:00:00Z");
let db: pg.Pool;
beforeAll(async () => {
  if (!available) return;
  const admin = new pg.Pool({ connectionString: BASE });
  try {
    if (!(await admin.query("select 1 from pg_database where datname = 'outrn_test'")).rowCount) await admin.query("create database outrn_test");
  } finally {
    await admin.end();
  }
  db = new pg.Pool({ connectionString: BASE.replace(/\/[^/]+$/, "/outrn_test") });
  await db.query("create extension if not exists postgis; create extension if not exists pgcrypto;");
  await reset(db);
});
afterAll(async () => { if (db) await db.end(); });

describe.skipIf(!available)("local guide replay", () => {
  it("materializes venue facts and dated sessions once, preserves launch state and retires expired listings", async () => {
    const area = "white_plains";
    const before = await getArea(db, "yonkers");
    // Replaying an earlier date must not import a later review, even if it is still in the file.
    const day = localClock(now, "America/New_York").date;
    const active = GUIDE.filter(v => v.area === area && (!v.reviewed || v.reviewed <= day) && day <= v.through);
    const n = active.length;
    const listing = guideEvents(now);
    const initial = await ingestGuide(db, area, now);
    expect(initial).toMatchObject({ venues: n, events: listing.length });
    expect(initial.inserted).toBeGreaterThan(0);
    await discoverSites(db, { areaSlug: area });
    const mural = await db.query(
      `select s.raw->'tags'->>'website' as identity_url, fp.id as registered, v.facts_doc->'website'->'value'->>'value' as card_url
         from source_entities s join entity_links l on l.source_entity_id = s.id and l.superseded_by is null
         join venues v on v.id = l.venue_id left join firstparty_sites fp on fp.venue_id = v.id
        where s.source_id = 'local_guide' and s.external_id in ('city_center_atrium_art', 'vash_church_street') order by s.external_id`,
    );
    expect(mural.rows).toEqual(["city_center_atrium_art", "vash_church_street"].map((key) => ({ identity_url: null, registered: null, card_url: GUIDE.find((v) => v.key === key)!.url })));
    expect(await ingestGuide(db, area, now)).toMatchObject({ inserted: 0, retired: 0 });
    expect((await db.query("select id from occurrences where recurrence_key like 'local_guide:%'")).rowCount).toBe(listing.length);
    expect((await db.query("select id from venues where publish_state='eligible' and facts_doc ? 'outing_tip'")).rowCount).toBe(n);
    expect((await getArea(db, "yonkers")).launch_state).toBe(before.launch_state);
    // A server running past midnight must refresh the winners without another manual import.
    const cutover = new Date("2026-12-21T05:00:00Z");
    const expired = active.filter(v => v.through < "2026-12-21").length;
    expect(expired).toBeGreaterThan(0);
    expect(await expireGuideFacts(db, new Date(+cutover - 1))).toBe(0);
    expect(await expireGuideFacts(db, cutover)).toBe(expired);
    expect(await expireGuideFacts(db, cutover)).toBe(0);
    expect((await db.query("select id from venues where publish_state='eligible' and facts_doc ? 'outing_tip'")).rowCount).toBe(n - expired);
    const after = await ingestGuide(db, area, new Date("2027-02-01T18:00:00Z"));
    expect(after).toMatchObject({ venues: 0, events: 0, retired: initial.inserted });
    expect((await db.query("select id from venues where facts_doc ? 'outing_tip'")).rowCount).toBe(0);
  }, 30_000);

  it("guards a separately listed venue without restoring expired guide details or restricting a replacement tenant", async () => {
    const v = GUIDE.find((g) => g.area === "white_plains" && g.requiresGroup)!;
    // This review postdates the historical replay. Seed the venue before testing expiry.
    await ingestGuide(db, v.area, new Date((v.reviewed ?? "2026-12-15") + "T19:00:00Z"));
    const after = new Date("2027-02-01T18:00:00Z");
    const { id } = (await db.query<{id: string}>(`select id from venues where canonical_name = $1`, [v.name])).rows[0]!;
    const publish = async (name: string) => {
      await writeFacts(db, [{
        sourceId: "founder", subjectKind: "venue", subjectId: id, attribute: "name", value: { value: name },
        evidenceClass: "published", evidence: "checked name on sign", fetchedAt: after, confidence: 1,
      }]);
      await withTx(db, (tx) => materializeSubjects(tx, "venue", [id], after));
    };
    const attrs = async () => (await db.query(
      `select attribute, value from current_facts where subject_kind='venue' and subject_id=$1 and 'local_guide'=any(source_ids)`, [id],
    )).rows;
    await ingestGuide(db, v.area, after);
    await publish(v.name);
    await ingestGuide(db, v.area, after);
    expect(await attrs()).toMatchObject([{ attribute: "entry_rules", value: { requiresGroup: true } }]);
    await publish("New tenant");
    await ingestGuide(db, v.area, after);
    expect(await attrs()).toEqual([]);
  });

  it("dates closures by report, respects later checks, and withdraws unmatched or removed claims", async () => {
    const areaSlug = "bronxville";
    await ingestOsmArea(db, {
      areaSlug, fromFile: resolve(__dirname, "../../../fixtures/live/bronxville.json"),
      clock: () => new Date("2026-09-30T12:00:00Z"),
    });
    await ingestGuide(db, areaSlug, now);
    // These are the map listings seen in Expo. A new guide-only copy would leave
    // the old, hours-unknown card in the deck, even after the kitchen closed.
    const restaurants = await db.query(
      `select s.external_id, v.canonical_name, v.facts_doc->'menu_preview'->'value'->'items' as menu,
        v.facts_doc->'opening_hours'->'value'->>'osm' as hours
       from source_entities s join entity_links l on l.source_entity_id=s.id and l.superseded_by is null
       join venues v on v.id=l.venue_id where s.source_id='osm' and s.external_id=any($1::text[])
       order by s.external_id`,
      [["node/6393154641", "node/7938969567", "node/8600254142", "node/12222666168"]],
    );
    expect(restaurants.rows.map((r) => r.canonical_name)).toEqual([
      "Rosie's Bistro Italiano", "East Harbor Seafood Restaurant", "Whitebird Tavern", "Tuck'd Away Bar and Grill",
    ]);
    for (const row of restaurants.rows) {
      if (row.external_id === "node/12222666168") expect(row.menu).toBeNull();
      else expect(row.menu.length).toBeGreaterThan(0);
      expect(row.hours).toContain(row.external_id === "node/6393154641" ? "22:30" : "23:");
    }
    const closures = async () => (await db.query<{
      source_record: string; subject_id: string; source_updated_at: Date; ingestion_run_id: string;
    }>(`select source_record, subject_id, source_updated_at, ingestion_run_id from facts
         where source_id = 'local_guide' and source_record like 'closure:osm:%' and superseded_at is null
         order by source_record`)).rows;
    const state = async (id: string) => (await db.query(
      `select publish_state, facts_doc->'business_status'->'value'->>'status' as status from venues where id = $1`, [id],
    )).rows[0];
    const initial = await closures();
    expect(initial).toMatchObject([
      { source_record: "closure:osm:node/12505080430", source_updated_at: new Date("2026-09-29T04:00:00Z") },
      { source_record: "closure:osm:node/1705829296", source_updated_at: new Date("2025-12-28T05:00:00Z") },
    ]);
    const ernies = initial[0]!.subject_id;
    const growlers = initial[1]!.subject_id;
    const open = { publish_state: "eligible", status: "operating" };
    const closed = { publish_state: "excluded", status: "closed_permanently" };
    expect(await state(growlers)).toEqual(closed);
    expect(await state(ernies)).toEqual(closed);

    // Simulate a previous import missing its report date. An in-place correction must refresh search.
    await db.query(`update facts set source_updated_at = null where source_id = 'local_guide' and subject_id = $1`, [growlers]);
    const checked = new Date("2026-06-01T16:00:00Z");
    await writeFacts(db, [{
      subjectKind: "venue", subjectId: growlers, sourceId: "founder", attribute: "business_status",
      value: { status: "operating" }, evidenceClass: "published", evidence: "visited",
      sourceUpdatedAt: checked, fetchedAt: checked, confidence: 0.85,
    }]);
    await materializeSubjects(db, "venue", [growlers], now);
    expect(await state(growlers)).toEqual(closed);
    await ingestGuide(db, areaSlug, now);
    expect(await state(growlers)).toEqual(open);
    expect((await db.query(`select id from facts where source_id = 'local_guide' and source_record like 'closure:osm:%'`)).rowCount).toBe(2);
    await retractSourceFacts(db, "venue", growlers, "founder");
    await materializeSubjects(db, "venue", [growlers], now);
    expect(await state(growlers)).toEqual(closed);

    // A replacement tenant at the same OSM node invalidates the match, leaving the other closure intact.
    await db.query(`update source_entities set raw = jsonb_set(raw, '{tags,name}', '"Replacement"')
                     where source_id = 'osm' and external_id = 'node/12505080430'`);
    await ingestGuide(db, areaSlug, now);
    expect(await state(ernies)).toEqual(open);
    expect(await state(growlers)).toEqual(closed);
    const remaining = await closures();
    expect(remaining.map((r) => r.subject_id)).toEqual([growlers]);

    // An empty guide withdraws its last closure while the independent OSM status survives.
    await withTx(db, async (tx) => {
      const ids = await applyGuideClosures(tx, areaSlug, remaining[0]!.ingestion_run_id, now, []);
      expect(ids).toEqual([growlers]);
      await materializeSubjects(tx, "venue", ids, now);
      expect(await applyGuideClosures(tx, areaSlug, remaining[0]!.ingestion_run_id, now, [])).toEqual([]);
    });
    expect(await closures()).toEqual([]);
    expect(await state(growlers)).toEqual(open);
  });

  it("resolves the station café and bar to separate map listings despite the shared phone", async () => {
    const areaSlug = "bronxville";
    await ingestOsmArea(db, {
      areaSlug, fromFile: resolve(__dirname, "../../../fixtures/live/bronxville.json"),
      clock: () => new Date("2026-09-30T12:00:00Z"),
    });
    // Replay after both station listings have been reviewed.
    await ingestGuide(db, areaSlug, new Date("2026-12-26T13:00:00Z"));
    const { rows } = await db.query(
      `select g.external_id as guide, o.external_id as pin, v.facts_doc->'opening_hours'->'value'->>'osm' as hours
       from source_entities g join entity_links gl on gl.source_entity_id=g.id and gl.superseded_by is null
       join venues v on v.id=gl.venue_id
       join entity_links ol on ol.venue_id=v.id and ol.superseded_by is null
       join source_entities o on o.id=ol.source_entity_id
       where g.source_id='local_guide' and g.external_id in ('bxvl_coffeehouse', 'whistling_rail')
         and o.source_id='osm' and o.external_id in ('node/12179109031', 'node/12179324756')
       order by g.external_id`,
    );
    expect(rows).toEqual([
      { guide: "bxvl_coffeehouse", pin: "node/12179109031", hours: expect.stringContaining("06:00-14:00") },
      { guide: "whistling_rail", pin: "node/12179324756", hours: expect.stringContaining("17:30") },
    ]);
  }, 30_000);

  it("keeps neighbouring restaurants separate when they link to the same ordering platform", async () => {
    const area = await getArea(db, "yonkers");
    const guide = GUIDE.find((g) => g.key === "capis_pizza")!;
    const point = { lat: guide.lat + 0.00009, lon: guide.lon };
    const website = "https://www.ubereats.com/store/another-pizza/xyz";
    const runId = await startRun(db, { sourceId: "osm", areaId: area.id, kind: "replay", params: {} });
    const neighbour = await db.query<{ id: string }>(
      `insert into source_entities (source_id, external_id, kind, raw, content_hash, geom, first_seen_run_id, last_seen_run_id, fetched_at)
       values ('osm', 'node/990000074', 'venue', $1, 'other-store', ST_SetSRID(ST_MakePoint($2, $3),4326)::geography, $4, $4, $5)
       returning id`,
      [JSON.stringify({ tags: { name: "Pizza", amenity: "restaurant", website } }), point.lon, point.lat, runId, now],
    );
    const other = await resolveOne(db, {
      sourceEntityId: neighbour.rows[0]!.id, areaId: area.id, timezone: area.timezone,
      record: { name: "Pizza", category: "restaurant", point, website, phone: null, housenumber: null, street: null, brand: null, xids: {} },
    });
    await ingestGuide(db, "yonkers", now);
    const links = await db.query(
      `select l.venue_id, s.raw->'tags'->>'website' as identity_url, f.value->>'value' as card_url
         from source_entities s join entity_links l on l.source_entity_id = s.id and l.superseded_by is null
         join facts f on f.subject_id = l.venue_id and f.source_id = s.source_id and f.source_record = s.external_id
        where s.source_id = 'local_guide' and s.external_id = $1 and f.attribute = 'website' and f.superseded_at is null`,
      [guide.key],
    );
    expect(links.rows).toHaveLength(1);
    expect(links.rows[0].venue_id).not.toBe(other.venueId);
    expect(links.rows[0]).toMatchObject({ identity_url: null, card_url: guide.url });
    expect((await db.query("select canonical_name from venues where id = $1", [other.venueId])).rows[0].canonical_name).toBe("Pizza");
  });

  it("retires only the old Palmer Avenue tenant when the new shop is reviewed", async () => {
    const areaSlug = "bronxville";
    await ingestOsmArea(db, {
      areaSlug, fromFile: resolve(__dirname, "../../../fixtures/live/bronxville.json"),
      clock: () => new Date("2026-09-30T12:00:00Z"),
    });
    const at = new Date("2026-12-21T17:00:00Z");
    await ingestGuide(db, areaSlug, at);
    const shops = async () => (await db.query(
      `select canonical_name, publish_state from venues where canonical_name in
       ('Full Moon Pizza', 'Bronxville Pizza Station', 'Dumpling + Noodle') order by canonical_name`,
    )).rows;
    expect(await shops()).toEqual([
      { canonical_name: "Bronxville Pizza Station", publish_state: "eligible" },
      { canonical_name: "Dumpling + Noodle", publish_state: "eligible" },
      { canonical_name: "Full Moon Pizza", publish_state: "excluded" },
    ]);
  }, 30_000);

  it("reuses the existing table tennis venue when the published pass rates change", async () => {
    const area = "white_plains";
    const venue = async () => (await db.query(
      `select v.id, v.facts_doc->'price'->'value' as price, v.facts_doc->'opening_hours'->'value' as hours
        from source_entities s join entity_links l on l.source_entity_id=s.id and l.superseded_by is null
        join venues v on v.id=l.venue_id
        where s.source_id='local_guide' and s.external_id='westchester_table_tennis'`,
    )).rows;
    await ingestGuide(db, area, new Date("2026-12-30T22:00:00Z"));
    const before = await venue();
    expect(before).toMatchObject([{ price: { min: 15, youthRate: { amount: 12 } } }]);
    await ingestGuide(db, area, new Date("2027-01-01T22:00:00Z"));
    expect(await venue()).toEqual([{ id: before[0].id, price: null, hours: null }]);
    const january = new Date("2027-01-02T22:00:00Z");
    await ingestGuide(db, area, january);
    expect(await venue()).toMatchObject([{
      id: before[0].id, price: { min: 20, youthRate: { under: 20, amount: 15 } }, hours: { osm: "Mo-Su 10:00-22:00" },
    }]);
    expect(await ingestGuide(db, area, january)).toMatchObject({ inserted: 0, retired: 0 });
  }, 30_000);
});
