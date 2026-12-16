import { resolve } from "node:path";
import { rejects } from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { testDatabaseAvailable, reset } from "@outrn/db";
import { materializeSubjects, writeFacts } from "@outrn/facts";
import type { ExtractedEvent, FirstPartyExtraction } from "@outrn/sources";
import { captureSite, discoverSites, dueBatch, EVENT_VENUES, registerSite, runFirstParty, type FirstPartyCapture, type SiteFetcher } from "../src/firstparty-job.js";
import { calendarEventInput } from "../src/calendars.js";
import { addFounderVenue, resolveVenueRef } from "../src/founder.js";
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

  it("limits occasional music and class probes without replacing regular listings and hours", () => {
    const sites = ["P1", "P2", "L1", "H1", "P3", "L2", "H2", "L3", "L4"].map((id) => ({
      id, lists_events: !id.startsWith("H"), occasional: id.startsWith("P"),
    }));
    expect(dueBatch(sites, 2).map((s) => s.id)).toEqual(["L1", "H1"]);
    expect(dueBatch(sites, 6).map((s) => s.id)).toEqual(["L1", "H1", "P1", "L2", "H2", "L3"]);
    const occasional = sites.filter((s) => s.occasional);
    expect(dueBatch(occasional, 12)).toEqual(occasional.slice(0, 2));
    expect(dueBatch(occasional, 1)).toEqual(occasional.slice(0, 1));
  });

  it("checks the correct source before a live request or an offline replay can register or write anything", async () => {
    const policyDb = (automatic: boolean) => ({
      query: async (sql: string, [id]: string[]) => {
        if (!sql.includes("from source_policies")) throw new Error("unexpected database write");
        return { rows: [{ enabled: true, kill_switch: id === "firstparty_found" && !automatic, allowed_ops: ["derive"] }] };
      },
    }) as unknown as pg.Pool;
    await rejects(runFirstParty(policyDb(true)), /firstparty: operation 'fetch'/);
    await rejects(runFirstParty(policyDb(false), { fromFile: "not-opened.json" }), /firstparty_found: kill switch/);
  });

  it("uses each observation's timestamp and stops before writing when the registration rejects it", async () => {
    const dir = await mkdtemp(resolve(tmpdir(), "outrn-replay-time-"));
    const path = resolve(dir, "capture.json");
    const capture: FirstPartyCapture = {
      outrn_capture: "firstparty-sites", area: "les", fetchedAt: new Date(+NOW + 86_400_000).toISOString(),
      sites: [{ venue: "osm:node/1", url: URL_, status: "ok", read: {
        url: URL_, fetchedAt: NOW, facts: [], events: [jazz(["MusicEvent"], ["live_music"])], blocks: 1, types: [],
      } }],
    };
    const observed: unknown[] = [];
    const store = {
      query: async (sql: string, args: unknown[]) => {
        if (sql.includes("from source_policies")) return { rows: [{ enabled: true, kill_switch: false, allowed_ops: ["derive", "retain"] }] };
        if (sql.includes("insert into ingestion_runs")) return { rows: [{ id: "run" }] };
        if (sql.includes("from entity_links")) return { rows: [{ venue_id: "venue" }] };
        if (sql.includes("insert into firstparty_sites")) {
          observed.push([args[2], args[4]]);
          return { rowCount: 0 };
        }
        if (sql.includes("update ingestion_runs")) return { rowCount: 1 };
        throw new Error("unexpected write after rejection");
      },
    } as unknown as pg.Pool;
    try {
      await writeFile(path, JSON.stringify(capture));
      expect(await runFirstParty(store, { fromFile: path })).toMatchObject({ ok: 0, deferred: 1, facts: 0, occurrences: 0 });
      expect(observed).toEqual([[NOW, "auto: its own website; no source publishes its hours"]]);
      capture.sites[0] = captureSite({ ...capture.sites[0]!, occasional: true }, true);
      await writeFile(path, JSON.stringify(capture));
      expect((await runFirstParty(store, { fromFile: path })).deferred).toBe(1);
      expect(observed.at(-1)).toEqual([NOW, "auto: check for occasional gigs or classes"]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("keeps registration and free admission without saving feed descriptions or disabled events", () => {
    const site: FirstPartyCapture["sites"][number] = {
      venue: "osm:node/1", url: URL_, status: "ok",
      read: { url: URL_, fetchedAt: NOW, facts: [], events: [jazz(["MusicEvent"], ["live_music"])], blocks: 1, types: [] },
      events: [{ uid: "concert", title: "Piano recital", start: NOW.toISOString(), end: null, location: [], categories: [],
        cancelled: false, recurring: false, url: null, cost: null, allDay: false, text: "A description that should disappear. Please register. Free admission." }],
    };
    const saved = captureSite(site, true);
    expect(JSON.stringify(saved)).not.toContain("description that should disappear");
    expect(calendarEventInput({ id: "feed" }, saved.events![0]!, NOW, NOW)).toMatchObject({ admission: "reservation", price: { free: true } });
    const disabled = captureSite(site, false);
    expect(disabled.read?.events).toEqual([]);
    expect(disabled.events).toBeUndefined();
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

  it("replays hours while skipping events whose source no longer allows derivation", async () => {
    const venue = await resolveVenueRef(db, "Hester Lane Kitchen", { areaSlug: "les" });
    await registerSite(db, venue.id, URL_, "test");
    const dir = await mkdtemp(resolve(tmpdir(), "outrn-site-policy-"));
    const path = resolve(dir, "capture.json");
    const fetcher = stub(async () => ({
      url: URL_, fetchedAt: NOW, blocks: 1, types: ["MusicEvent"], events: [jazz(["MusicEvent"], ["live_music"])],
      facts: [{ attribute: "opening_hours", status: "stated", evidence: "weekly", value: { osm: "Mo-Su 09:00-18:00" } }],
    }));
    try {
      const live = await runFirstParty(db, { force: true, areaSlug: "les", now: () => NOW, fetcher, saveTo: path });
      expect(live.hours).toBe(1);
      await db.query(`update source_policies set allowed_ops = array_remove(allowed_ops, 'derive') where id = 'venue_events'`);
      const replay = await runFirstParty(db, { fromFile: path, now: () => NOW });
      expect(replay).toMatchObject({ hours: 1, occurrences: 0 });
    } finally {
      await db.query(`update source_policies set allowed_ops = '{fetch,retain,derive,display}' where id = 'venue_events'`);
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("retries a timed-out page on the next normal job and restores the daily cadence after success", async () => {
    const venue = await resolveVenueRef(db, "Hester Lane Kitchen", { areaSlug: "les" });
    await registerSite(db, venue.id, URL_, "test");
    await db.query(`update firstparty_sites set last_fetched_at = null, fetch_interval_h = 24 where venue_id = $1`, [venue.id]);
    let attempts = 0;
    const run = (elapsed: number) => {
      const at = new Date(+NOW + elapsed * 60_000);
      return runFirstParty(db, {
        areaSlug: "les", now: () => at,
        fetcher: stub(async (url) => {
          if (++attempts === 1) throw new Error("temporary connection timeout");
          return { url, fetchedAt: at, facts: [], blocks: 1, types: [], events: [] };
        }),
      });
    };
    expect(await run(0)).toMatchObject({ sites: 1, failed: 1, outcome: "failed" });
    expect((await run(29)).sites).toBe(0);
    expect(await run(31)).toMatchObject({ sites: 1, ok: 1, outcome: "succeeded" });
    expect((await run(62)).sites).toBe(0);
    expect((await run(24 * 60)).sites).toBe(0);
    expect(attempts).toBe(2);
    expect((await run(24 * 60 + 32)).ok).toBe(1);
    expect(attempts).toBe(3);
  });

  it("does not resurrect a cancellation from an older read kept in a newer capture", async () => {
    const venue = await resolveVenueRef(db, "Hester Lane Kitchen", { areaSlug: "les" });
    await registerSite(db, venue.id, URL_, "test");
    const dir = await mkdtemp(resolve(tmpdir(), "outrn-stale-read-"));
    const path = resolve(dir, "capture.json");
    const later = new Date(+NOW + 3_600_000);
    const fetcher = (at: Date, status: "scheduled" | "cancelled") => stub(async () => ({
      url: URL_, fetchedAt: at, facts: [], blocks: 1, types: ["MusicEvent"],
      events: [{ ...jazz(["MusicEvent"], ["live_music"]), title: "Library Jazz", status }],
    }));
    const registered = async () => (await db.query(
      `select url, enabled, last_fetched_at from firstparty_sites where venue_id = $1`, [venue.id],
    )).rows;
    const replay = () => runFirstParty(db, { fromFile: path, now: () => later });
    try {
      await runFirstParty(db, { areaSlug: "les", force: true, now: () => NOW, fetcher: fetcher(NOW, "scheduled"), saveTo: path });
      await runFirstParty(db, { areaSlug: "les", force: true, now: () => later, fetcher: fetcher(later, "cancelled") });
      const capture = JSON.parse(await readFile(path, "utf8")) as FirstPartyCapture;
      capture.fetchedAt = new Date(+later + 3_600_000).toISOString();
      await writeFile(path, JSON.stringify(capture));
      expect(await replay()).toMatchObject({ ok: 0, deferred: 1, occurrences: 0 });
      expect(await registered()).toEqual([{ url: URL_, enabled: true, last_fetched_at: later }]);
      expect((await db.query(`select status from occurrences where venue_id = $1 and title = 'Library Jazz'`, [venue.id])).rows).toEqual([{ status: "cancelled" }]);

      await db.query(`update firstparty_sites set enabled = false, last_fetched_at = null where venue_id = $1`, [venue.id]);
      expect((await replay()).deferred).toBe(1);
      expect(await registered()).toEqual([{ url: URL_, enabled: false, last_fetched_at: null }]);
      const replacement = "https://new.example.org/calendar";
      await db.query(`update firstparty_sites set enabled = true, url = $2 where venue_id = $1`, [venue.id, replacement]);
      expect((await replay()).deferred).toBe(1);
      expect(await registered()).toEqual([{ url: replacement, enabled: true, last_fetched_at: null }]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("keeps an occasional site in its policy-gated queue through discovery, capture and replay", async () => {
    const areaSlug = "bronx";
    const { venueId } = await addFounderVenue(db, {
      areaSlug, name: "Test Pub", category: "bar", point: { lat: 40.852, lon: -73.88 },
      evidence: "test venue", hours: "Mo-Su 15:00-23:00",
    });
    const website = "Pub.Example.org/LineUp";
    const canonical = "https://pub.example.org/LineUp";
    await writeFacts(db, [{
      subjectKind: "venue", subjectId: venueId, attribute: "website", sourceId: "osm",
      value: { value: website }, evidenceClass: "published", evidence: `website=${website}`, confidence: 0.8, fetchedAt: new Date(),
    }]);
    await materializeSubjects(db, "venue", [venueId]);
    expect((await discoverSites(db, { areaSlug })).registered).toBe(1);
    expect((await discoverSites(db, { areaSlug })).candidates).toBe(0);
    const seen: string[] = [];
    const fetcher = stub(async (url) => {
      seen.push(url);
      return { url, fetchedAt: NOW, facts: [], blocks: 1, types: [], events: [] };
    });
    const dir = await mkdtemp(resolve(tmpdir(), "outrn-site-occasional-"));
    const path = resolve(dir, "capture.json");
    const run = { areaSlug, fetcher, force: true, now: () => NOW };
    try {
      expect((await runFirstParty(db, { ...run, saveTo: path })).sites).toBe(1);
      expect(seen).toEqual([canonical]);
      const capture = JSON.parse(await readFile(path, "utf8")) as FirstPartyCapture;
      expect(capture.sites[0]).toMatchObject({ occasional: true, url: canonical });
      await db.query(`delete from firstparty_sites where venue_id = $1`, [venueId]);
      expect((await runFirstParty(db, { fromFile: path, now: () => NOW })).ok).toBe(1);
      await db.query(`update source_policies set kill_switch = true where id = 'venue_events'`);
      expect((await runFirstParty(db, run)).sites).toBe(0);
      await db.query(`update source_policies set kill_switch = false where id = 'venue_events'`);
      expect((await runFirstParty(db, run)).sites).toBe(1);
      // Never equate a changed, case-sensitive path with the registered page.
      await db.query(`update current_facts set value = '{"value":"https://PUB.EXAMPLE.ORG/lineup"}'
        where subject_id = $1 and attribute = 'website'`, [venueId]);
      expect((await runFirstParty(db, run)).sites).toBe(0);
      expect(seen).toEqual([canonical, canonical]);
    } finally {
      await db.query(`update source_policies set kill_switch = false where id = 'venue_events'`);
      await rm(dir, { recursive: true, force: true });
    }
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
    // A stale registration from before installation_art was marked card-only
    // must not let its publisher into the live queue.
    const article = await add("publisher", "gallery", "local_guide");
    await db.query(`update venues set facts_doc = '{"subtype":{"value":{"value":"installation_art"}}}' where id = $1`, [article.id]);
    await registerSite(db, article.id, article.url, "auto: local guide venue's own website for listings", true);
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
    const read = (limit: number) => runFirstParty(db, { areaSlug, fetcher, limit, concurrency: 1, now: () => NOW });
    expect((await read(3)).sites).toBe(3);
    expect(seen[1]).toBe(cafe.url);
    expect((await read(20)).sites).toBe(3);
    expect(seen.sort()).toEqual([...categories.map((key) => `https://${key}.example.org/`), cafe.url].sort());

    // A newer OSM website takes over when the guide retires. A social
    // profile, a disabled URL or a separate manual registration cannot.
    const replaceWebsite = (url: string) => db.query(
      `update current_facts set source_ids = '{osm}', valid_until = null, value = jsonb_build_object('value',$2::text)
        where subject_id = $1 and attribute = 'website'`, [guide.id, url],
    );
    const refresh = () => discoverSites(db, { areaSlug });
    await replaceWebsite("https://instagram.com/games");
    expect((await refresh()).registered).toBe(0);
    const next = "https://newgames.example.org/";
    await replaceWebsite(next);
    await db.query(`update firstparty_sites set enabled = false where venue_id = $1`, [guide.id]);
    expect((await refresh()).registered).toBe(0);
    await db.query(`update firstparty_sites set enabled = true where venue_id = $1`, [guide.id]);
    await registerSite(db, guide.id, "https://manual.example.org/", "manual");
    expect((await refresh()).registered).toBe(0);
    await db.query(`delete from firstparty_sites where venue_id = $1 and not auto`, [guide.id]);
    expect((await refresh()).registered).toBe(1);
    expect((await db.query(`select url from firstparty_sites where venue_id = $1`, [guide.id])).rows).toEqual([{ url: next }]);
    expect((await read(20)).sites).toBe(1);
    expect(seen.at(-1)).toBe(next);

    // A mapped pub and jazz café may list a gig even when they publish
    // hours. An ordinary restaurant with published hours still stays out.
    const pub = await add("pub", "bar");
    await db.query(`update current_facts set value = '{"value":"pub.example.org"}'
      where subject_id = $1 and attribute = 'website'`, [pub.id]);
    const jazzCafe = await add("jazz-cafe", "cafe");
    const pottery = await add("pottery", "attraction");
    await add("kitchen", "restaurant");
    expect((await refresh()).registered).toBe(3);
    await db.query(`update source_policies set kill_switch = true where id = 'venue_events'`);
    try {
      expect((await read(20)).sites).toBe(0);
    } finally {
      await db.query(`update source_policies set kill_switch = false where id = 'venue_events'`);
    }
    await expire(pottery.id, "website");
    expect((await read(20)).sites).toBe(2);
    expect(seen.slice(-2).sort()).toEqual([pub.url, jazzCafe.url].sort());
    expect(EVENT_VENUES.has("bar")).toBe(false);
  });
});
