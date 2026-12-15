import { beforeAll, afterAll, describe, expect, it } from "vitest";
import pg from "pg";
import { getArea, reset, testDatabaseAvailable } from "@outrn/db";
import { ingestGuide } from "../src/guide.js";
import { GUIDE } from "../src/guide-data.js";
import { seasonalEvents } from "../src/seasonal.js";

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
    const n = GUIDE.filter((v) => v.area === area).length;
    const listing = seasonalEvents(now);
    const initial = await ingestGuide(db, area, now);
    expect(initial).toMatchObject({ venues: n, events: listing.length });
    expect(initial.inserted).toBeGreaterThan(0);
    expect(await ingestGuide(db, area, now)).toMatchObject({ inserted: 0, retired: 0 });
    expect((await db.query("select id from occurrences where recurrence_key like 'local_guide:%'")).rowCount).toBe(listing.length);
    expect((await db.query("select id from venues where publish_state='eligible' and facts_doc ? 'outing_tip'")).rowCount).toBe(n);
    expect((await getArea(db, "yonkers")).launch_state).toBe(before.launch_state);
    const after = await ingestGuide(db, area, new Date("2027-02-01T18:00:00Z"));
    expect(after).toMatchObject({ venues: 0, events: 0, retired: initial.inserted });
    expect((await db.query("select id from venues where facts_doc ? 'outing_tip'")).rowCount).toBe(0);
  }, 30_000);
});
