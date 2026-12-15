import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { testDatabaseAvailable, reset } from "@outrn/db";
import type { ExtractedEvent, FirstPartyExtraction } from "@outrn/sources";
import { discoverSites, dueBatch, EVENT_VENUES, registerSite, runFirstParty, type SiteFetcher } from "../src/firstparty-job.js";
import { resolveVenueRef } from "../src/founder.js";
import { ingestOsmArea } from "../src/pipeline.js";

/** The first-party job's events, against a real Postgres + PostGIS (outrn_test, reset per file); the page is stubbed. */

const stub = (page: (url: string) => Promise<FirstPartyExtraction>): SiteFetcher => ({
  page,
  robots: async () => ({ status: "none", rules: [], crawlDelayS: null }),
  text: async () => { throw new Error("unexpected feed"); },
});

const BASE = process.env["DATABASE_URL"] ?? "postgres://outrn@127.0.0.1:54329/outrn";
const TEST_URL = BASE.replace(/\/[^/]+$/, "/outrn_test");
const FIXTURE = resolve(__dirname, "../../../fixtures/osm/les-synthetic.json");
const URL_ = "https://www.hesterlanekitchen.com/events";

let db: pg.Pool;
const available = await testDatabaseAvailable(BASE);

beforeAll(async () => {
  if (!available) return;
  const admin = new pg.Pool({ connectionString: BASE });
  try {
    const exists = await admin.query("select 1 from pg_database where datname = 'outrn_test'");
    if (!exists.rowCount) await admin.query("create database outrn_test");
  } finally {
    await admin.end();
  }
  db = new pg.Pool({ connectionString: TEST_URL });
  await db.query("create extension if not exists postgis; create extension if not exists pgcrypto;");
  await reset(db);
  await ingestOsmArea(db, { areaSlug: "les", fromFile: FIXTURE });
});

afterAll(async () => {
  if (db) await db.end();
});

const NOW = new Date("2026-10-03T16:00:00Z");
const jazz = (types: string[], kinds: ExtractedEvent["kinds"]): ExtractedEvent => ({ title: "Thursday Jazz", kinds, start: new Date("2026-10-08T23:00:00Z"), end: null, status: "scheduled", price: null, url: null, evidence: "Thursday Jazz", types, allDay: false, free: false, location: [], minAge: null });
const kindsOf = async (occurrenceId: string) =>
  (await db.query<{ value: unknown }>(`select value from current_facts where subject_kind = 'occurrence' and subject_id = $1 and attribute = 'event_kind'`, [occurrenceId])).rows[0]?.value;

describe("due website batches", () => {
  it("prioritizes listings without crowding out hours and keeps oldest first within both queues", () => {
    const sites = ["H1", "L1", "H2", "L2", "L3", "L4", "L5"].map((id) => ({ id, lists_events: id.startsWith("L") }));
    const ids = (limit: number) => dueBatch(sites, limit).map((s) => s.id);
    expect(ids(0)).toEqual([]);
    expect(ids(2)).toEqual(["L1", "H1"]);
    expect(ids(6)).toEqual(["L1", "H1", "L2", "L3", "H2", "L4"]);
    expect(ids(10)).toHaveLength(7);
    const hours = sites.filter((s) => !s.lists_events);
    expect(dueBatch(hours, 3)).toEqual(hours);
  });
});

describe.skipIf(!available)("events on a venue's own page", () => {
  it("withdraws an event's kinds when the page no longer says what it is", async () => {
    const venue = await resolveVenueRef(db, "Hester Lane Kitchen", { areaSlug: "les" });
    await registerSite(db, venue.id, URL_, "test");
    let page: FirstPartyExtraction = { url: URL_, fetchedAt: NOW, facts: [], events: [jazz(["MusicEvent"], ["live_music"])], blocks: 1, types: ["MusicEvent"] };
    const run = () => runFirstParty(db, { force: true, now: () => NOW, fetcher: stub(async () => page) });
    expect((await run()).ok).toBe(1);
    const occ = (await db.query<{ id: string }>(`select id from occurrences where venue_id = $1 and title = 'Thursday Jazz'`, [venue.id])).rows[0]!;
    expect(await kindsOf(occ.id)).toEqual({ interests: ["live_music"] });
    // A MusicEvent now a plain Event: the kinds it gave go.
    page = { ...page, fetchedAt: NOW, events: [jazz(["Event"], [])], types: ["Event"] };
    expect((await run()).ok).toBe(1);
    expect(await kindsOf(occ.id)).toBeUndefined();
  });

  it("reads additional listing sites with current hours, skips expired URLs and honors opt-outs", async () => {
    const areaSlug = "yonkers";
    const add = async (key: string, category: string, source = "osm") => {
      const url = `https://${key}.example.org/`;
      const { id } = (await db.query<{ id: string }>(
        `insert into venues (canonical_name, name_key, category, area_id, geom)
         select $1, $1, $2, id, center from service_areas where slug = $3 returning id`, [key, category, areaSlug],
      )).rows[0]!;
      await db.query(
        `insert into current_facts (subject_kind,subject_id,attribute,value,evidence_class,confidence,source_ids,input_fact_ids)
         values ('venue',$1,'website',jsonb_build_object('value',$2::text),'published',0.8,array[$3::text],'{}'),
                ('venue',$1,'opening_hours','{"osm":"Mo-Su 09:00-18:00"}','published',0.8,array[$3::text],'{}')`, [id, url, source],
      );
      return { id, url };
    };
    const expire = async (id: string, attribute: string) =>
      db.query(`update current_facts set valid_until = now() where subject_id = $1 and attribute = $2`, [id, attribute]);
    const categories = ["gallery", "library", "bookshop", "market", "nightclub"];
    for (const category of categories) {
      await add(category, category);
      expect(EVENT_VENUES.has(category)).toBe(false);
    }
    const guide = await add("games", "bar", "local_guide");
    const cafe = await add("cafe", "cafe");
    await expire(cafe.id, "opening_hours");
    await expire((await add("expired", "gallery")).id, "website");
    const disabled = await add("disabled", "library");
    await registerSite(db, disabled.id, disabled.url, "manual");
    await db.query(`update firstparty_sites set enabled = false where venue_id = $1`, [disabled.id]);
    await registerSite(db, disabled.id, disabled.url, "auto", true);

    // Switching off events still lets the café with expired hours through.
    await db.query(`update source_policies set kill_switch = true where id = 'venue_events'`);
    try {
      expect((await discoverSites(db, { areaSlug })).registered).toBe(1);
      expect((await db.query(`select url from firstparty_sites where venue_id = $1`, [cafe.id])).rows[0]?.url).toBe(cafe.url);
    } finally {
      await db.query(`update source_policies set kill_switch = false where id = 'venue_events'`);
    }
    expect((await discoverSites(db, { areaSlug })).registered).toBe(6);
    expect((await discoverSites(db, { areaSlug })).registered).toBe(0);
    expect((await db.query(`select auto, enabled from firstparty_sites where venue_id = $1`, [disabled.id])).rows[0]).toEqual({ auto: false, enabled: false });
    await expire(guide.id, "website");
    const seen: string[] = [];
    const fetcher = stub(async (url) => {
      seen.push(url);
      return { url, fetchedAt: NOW, facts: [], events: [], blocks: 1, types: [] };
    });
    const read = (limit: number) => runFirstParty(db, { areaSlug, fetcher, limit, concurrency: 1 });
    expect((await read(3)).sites).toBe(3);
    expect(seen[1]).toBe(cafe.url);
    expect((await read(20)).sites).toBe(3);
    expect(seen.sort()).toEqual([...categories.map((key) => `https://${key}.example.org/`), cafe.url].sort());
  });
});
