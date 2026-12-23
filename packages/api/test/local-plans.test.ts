import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { RecommendationRequest, RecommendationResponse } from "@outrn/contracts";
import { setLaunchState, testDatabaseAvailable } from "@outrn/db";
import { materializeSubjects, writeFacts } from "@outrn/facts";
import { ingestDestinations, ingestGuide, ingestOsmArea, ingestOverture } from "@outrn/ingest";
import { applyGuideClosures } from "../../ingest/src/guide-closures.js";
import { seedGolden } from "../scripts/golden-lib.js";
import { placeDetails } from "../src/service/places.js";
import { runEngine, search } from "../src/service/recommendations.js";

const ROOT = resolve(__dirname, "../../..");
const BASE = process.env["DATABASE_URL"] ?? "postgres://outrn@127.0.0.1:54329/outrn";
const TEST_URL = BASE.replace(/\/[^/]+$/, "/outrn_test");
const available = await testDatabaseAvailable(BASE);
let db: pg.Pool;

beforeAll(async () => {
  if (!available) return;
  const admin = new pg.Pool({ connectionString: BASE });
  try {
    if (!(await admin.query("select 1 from pg_database where datname = 'outrn_test'")).rowCount) await admin.query("create database outrn_test");
  } finally {
    await admin.end();
  }
  db = new pg.Pool({ connectionString: TEST_URL });
  await db.query("create extension if not exists postgis; create extension if not exists pgcrypto;");
  await seedGolden(db, ROOT, "les_bronxville");
  const wp = { areaSlug: "white_plains", clock: () => new Date("2026-10-19T12:00:00Z") };
  await ingestOsmArea(db, { ...wp, fromFile: resolve(ROOT, "fixtures/live/white_plains.json") });
  await ingestOverture(db, { ...wp, fromFile: resolve(ROOT, "fixtures/live/white_plains-overture.json") });
  await ingestDestinations(db, { ...wp, fromFile: resolve(ROOT, "fixtures/live/white_plains-destinations.json") });
  // The Yonkers origin is outside Bronxville's catchment. Use the real area with overlapping captures in outrn_test only.
  for (const slug of ["white_plains", "yonkers"]) await setLaunchState(db, slug, "test");
  for (const slug of ["les", "bronxville", "white_plains", "yonkers"]) await ingestGuide(db, slug, new Date("2026-12-15T19:00:00Z"));
}, 600_000);

afterAll(async () => {
  if (db) await db.end();
});

const bronxville = { areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 } };
const scenarios = [
  { areaId: "yonkers", origin: { lat: 40.935, lon: -73.902 }, start: "20T10:00", windowMinutes: 120, travelMode: "walk",
    company: "family", youngestAge: 8, budget: { kind: "free" } },
  { areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, start: "18T19:30", windowMinutes: 150, company: "date" },
  { areaId: "yonkers", origin: { lat: 40.936, lon: -73.878 }, start: "18T19:30", windowMinutes: 180, company: "friends" },
  { ...bronxville, start: "19T13:00", windowMinutes: 180 },
  { ...bronxville, start: "20T12:00", windowMinutes: 180, company: "family", youngestAge: 6 },
  { areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, start: "19T19:00", windowMinutes: 180, company: "friends" },
  { ...bronxville, start: "15T18:00", windowMinutes: 90, company: "alone" },
  { areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, start: "17T13:00", windowMinutes: 120, company: "alone", budget: { kind: "free" } },
  { areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, start: "20T13:00", windowMinutes: 180, company: "date" },
  { areaId: "les", origin: { lat: 40.719, lon: -73.988 }, start: "27T13:00", windowMinutes: 90, company: "alone",
    budget: { kind: "free" }, mood: "culture", taste: [{ interest: "art", weight: 1 }] },
  { ...bronxville, start: "18T20:15", windowMinutes: 120, company: "date" },
];

describe.skipIf(!available)("December local plans with a round trip", () => {
  it("fits an Emelin matinee from southern White Plains only with time to drive back and a ticket budget", async () => {
    const at = async (minutes: number, maxCents: number) => {
      const now = new Date("2026-12-20T12:45:00-05:00");
      const request = RecommendationRequest.parse({
        areaId: "white_plains", origin: { lat: 41.013, lon: -73.756 }, travelMode: "drive",
        windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000).toISOString(),
        company: "family", youngestAge: 9, eventsOnly: true, taste: [{ interest: "theatre", weight: 1 }],
        budget: { kind: "max", maxCents, currency: "USD" },
      });
      const { items } = await search(db, request, { clock: () => now });
      return items.find(item => item.name === "Nutcracker Dream");
    };
    expect(await at(180, 6000)).toMatchObject({
      status: "check_first", callToAction: "book", price: { kind: "paid", minCents: 3000 },
      event: { startsAt: "2026-12-20T18:30:00.000Z", endsAt: "2026-12-20T20:00:00.000Z" },
    });
    expect(await at(180, 2900)).toBeUndefined();
    expect(await at(135, 6000)).toBeUndefined();
  });

  it("offers the registered Yonkers class only when the price, arrival and round trip fit", async () => {
    const yoga = async (time: string, minutes: number, maxCents: number) => {
      const now = new Date(`2026-12-20T${time}:00-05:00`);
      const request = RecommendationRequest.parse({
        areaId: "yonkers", origin: { lat: 40.935, lon: -73.902 }, travelMode: "walk", company: "alone",
        windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000).toISOString(),
        eventsOnly: true, taste: [{ interest: "sports", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" },
      });
      const { items } = await search(db, request, { clock: () => now });
      return items.find((item) => item.name.includes("Hatha yoga"));
    };
    expect(await yoga("10:00", 120, 1800)).toMatchObject({
      status: "check_first", callToAction: "book", price: { kind: "paid", minCents: 1800, per: "person" },
      event: { startsAt: "2026-12-20T15:30:00.000Z", endsAt: "2026-12-20T16:45:00.000Z" },
    });
    expect(await yoga("10:00", 120, 1799)).toBeUndefined();
    expect(await yoga("10:00", 105, 1800)).toBeUndefined(); // still at the museum when due home
    expect(await yoga("10:27", 120, 1800)).toBeUndefined();
  });

  it("keeps the free Saturday karaoke age-gated, with no invented finish or ticket stock", async () => {
    const karaoke = async (youngestAge: number) => {
      const request = RecommendationRequest.parse({
        areaId: "les", origin: { lat: 40.719, lon: -73.988 }, travelMode: "walk", windowMinutes: 180,
        company: "friends", youngestAge, eventsOnly: true, budget: { kind: "free" },
      });
      const { items } = await search(db, request, { clock: () => new Date("2026-12-19T18:30:00-05:00") });
      return items.find((item) => item.name.includes("holiday karaoke"));
    };
    expect(await karaoke(21)).toMatchObject({
      status: "check_first", price: { kind: "free" }, event: { startsAt: "2026-12-20T00:00:00.000Z", endsAt: null },
    });
    expect(await karaoke(20)).toBeUndefined();
  });

  it("keeps a family-only event separate from the attraction's expired schedule and cheaper day price", async () => {
    const page = async (options: Record<string, unknown>) => {
      const request = RecommendationRequest.parse({
        areaId: "yonkers", origin: { lat: 40.967, lon: -73.857 }, travelMode: "walk",
        windowMinutes: 180, eventsOnly: true, ...options,
      });
      const { items } = await search(db, request, { clock: () => new Date("2026-12-31T10:30:00-05:00") });
      return items.find((i) => i.name.includes("LEGO ball drop"));
    };
    const family = { company: "family", youngestAge: 6 };
    expect(await page(family)).toMatchObject({
      status: "check_first", callToAction: "book",
      price: { kind: "paid", minCents: 2999, maxCents: null, per: "person" },
      event: { startsAt: "2026-12-31T16:00:00.000Z", endsAt: "2026-12-31T18:00:00.000Z" },
      reasons: expect.arrayContaining([expect.objectContaining({ text: expect.stringContaining("Adults and kids") })]),
    });
    for (const party of [{}, { youngestAge: 6 }, { company: "family" }, { company: "family", youngestAge: 18 },
      { company: "alone", youngestAge: 13 }, { company: "friends", youngestAge: 15 }]) {
      expect(await page(party)).toBeUndefined();
    }
    expect(await page({ ...family, budget: { kind: "max", maxCents: 2500, currency: "USD" } })).toBeUndefined();
  });

  it("fits the daylighted river into a one-hour Yonkers round trip, without claiming an evening visit", async () => {
    const run = async (hour: string, name: string) => {
      const now = new Date(`2026-12-18T${hour}:00:00-05:00`);
      const backBy = new Date(+now + 60 * 60_000).toISOString();
      const request = RecommendationRequest.parse({ areaId: "yonkers", windowMinutes: 60, company: "alone", travelMode: "drive", backBy });
      const { items } = await search(db, request, { clock: () => now });
      return items.find((item) => item.name === name);
    };
    const park = await run("11", "Van der Donck Park");
    expect(park?.reasons.some((r) => r.text.includes("eel mosaic"))).toBe(true);
    expect(park?.timing.usefulMinutes).toBeGreaterThanOrEqual(15);
    expect(park?.plan).toContainEqual(expect.objectContaining({ kind: "back_by", at: "2026-12-18T17:00:00.000Z" }));
    expect(await run("21", "Van der Donck Park")).toBeUndefined();
    const counter = await run("21", "Capi's Pizza");
    expect(counter?.timing.visit).toMatchObject({ style: "counter", isEstimate: true });
    expect(counter?.plan).toContainEqual(expect.objectContaining({ kind: "back_by", at: "2026-12-19T03:00:00.000Z" }));
  }, 30_000);

  it("does not offer Katz’s for a kosher search, including after the guide expires", async () => {
    const { rows } = await db.query<{ id: string }>(`
      select el.venue_id as id from entity_links el join source_entities se on se.id = el.source_entity_id
       where se.source_id = 'osm' and se.external_id = 'node/1915398676' and el.superseded_by is null`);
    expect(rows).toHaveLength(1);
    const id = rows[0]!.id;
    const tx = await db.connect();
    try {
      await tx.query("begin");
      for (const day of ["2026-12-18", "2027-01-06"]) {
        const now = new Date(day + "T13:00:00-05:00");
        // Run the expiry sweep's materialization so the independent map listing is evaluated
        // again, even when the last cached identity facts were from the expired guide.
        await materializeSubjects(tx, "venue", [id], now);
        const request = RecommendationRequest.parse({ areaId: "les", origin: { lat: 40.719, lon: -73.988 },
          travelMode: "walk", windowMinutes: 120, company: "alone", diets: ["kosher"] });
        const { shortlist } = await runEngine(tx, request, { clock: () => now, persist: false });
        const deli = shortlist.all.find((e) => e.candidate.id === id);
        expect(deli, day).toBeDefined();
        expect(deli!.excludedBy, day).toBe("DIET_NOT_KNOWN");
        expect(deli!.candidate.facts.diets, day).toBeUndefined();
      }
    } finally {
      await tx.query("rollback");
      tx.release();
    }
  });

  it("uses PLAY's Dec 22–23 and public Sunday hours with the mall's Christmas closure", async () => {
    const { rows } = await db.query<{ id: string }>(`
      select el.venue_id as id from entity_links el join source_entities se on se.id = el.source_entity_id
       where se.source_id = 'local_guide' and se.external_id = 'play_at_the_westchester' and el.superseded_by is null`);
    expect(rows).toHaveLength(1);
    const detail = (date: string, hour: string) =>
      placeDetails(db, rows[0]!.id, { clock: () => new Date(`${date}T${hour}:15:00-05:00`) });
    expect((await detail("2026-12-19", "08")).hoursNow)
      .toMatchObject({ state: "closed", opensAt: null, summary: "Closed now" });
    expect((await detail("2026-12-19", "09")).hoursNow).toMatchObject({ state: "unknown", opensAt: null });
    expect((await detail("2026-12-19", "10")).hoursNow.state).toBe("open");
    expect((await detail("2026-12-22", "20")).hoursNow.state).toBe("open");
    expect((await detail("2026-12-23", "20")).hoursNow.state).toBe("open");
    expect((await detail("2026-12-24", "13")).hoursNow).toMatchObject({ state: "unknown", opensAt: null });
    expect((await detail("2026-12-25", "13")).hoursNow.state).toBe("closed");
    expect((await detail("2026-12-27", "11")).hoursNow.state).toBe("closed");
    expect((await detail("2026-12-27", "12")).hoursNow.state).toBe("open");
  });

  it("adds the free market walk and Dia stop to their existing LES map records", async () => {
    const { rows } = await db.query<{ id: string; guide: string; osm: string }>(`
      select gl.venue_id as id, g.external_id as guide, o.external_id as osm
      from source_entities g join entity_links gl on gl.source_entity_id = g.id and gl.superseded_by is null
      join entity_links ol on ol.venue_id = gl.venue_id and ol.superseded_by is null
      join source_entities o on o.id = ol.source_entity_id and o.source_id = 'osm'
      where g.source_id = 'local_guide' and g.external_id in ('essex_market', 'broken_kilometer')
      order by g.external_id`);
    expect(rows).toMatchObject([
      { guide: "broken_kilometer", osm: "node/2547223676" },
      { guide: "essex_market", osm: "way/690624940" },
    ]);
    const hall = (day: number) => placeDetails(db, rows[1]!.id, { clock: () => new Date(`2026-12-${day}T13:00:00-05:00`) });
    expect((await hall(24)).hoursNow).toMatchObject({ state: "unknown", summary: null });
    expect((await hall(25)).hoursNow.state).toBe("closed");
    expect((await hall(27)).hoursNow.state).toBe("open");
  });

  it("corrects the existing Krause pin without showing a second address or dropping its phone", async () => {
    const { rows } = await db.query<{ id: string }>(`
      select el.venue_id as id from entity_links el join source_entities se on se.id = el.source_entity_id
       where se.source_id = 'osm' and se.external_id = 'node/2555126629' and el.superseded_by is null`);
    expect(rows).toHaveLength(1);
    const detail = (day: number) => placeDetails(db, rows[0]!.id, { clock: () => new Date(`2026-12-${day}T13:00:00-05:00`) });
    const friday = await detail(18);
    expect(friday.address).toBe("149 Orchard Street, New York, NY 10002");
    expect(friday.contact.phone?.replace(/\D/g, "")).toContain("2127777799");
    expect(friday.facts.some((f) => f.attribute === "address")).toBe(false);
    expect(friday.hoursNow).toMatchObject({ state: "open", closesAt: "2026-12-18T22:00:00.000Z" });
    expect((await detail(20)).hoursNow.state).toBe("unknown");
  });

  it("does not restore stale Sunday hours when refreshing gallery facts over the holidays", async () => {
    const tx = await db.connect();
    try {
      await tx.query("begin");
      const { rows } = await tx.query<{ id: string }>(`
        select distinct el.venue_id as id from entity_links el join source_entities se on se.id = el.source_entity_id
         where el.superseded_by is null and se.source_id = 'osm'
           and se.external_id in ('node/6236928057', 'node/2555126629', 'node/12852178435')`);
      expect(rows).toHaveLength(3);
      const now = new Date("2026-12-27T13:00:00-05:00");
      await materializeSubjects(tx, "venue", rows.map((r) => r.id), now);
      for (const { id } of rows) expect((await placeDetails(tx, id, { clock: () => now })).hoursNow.state).toBe("unknown");
    } finally {
      await tx.query("rollback");
      tx.release();
    }
  });

  it("retires the former Market Line beer bar even after overlapping area imports", async () => {
    const { rows } = await db.query(`select v.publish_state from facts f join venues v on v.id = f.subject_id
      where f.source_id = 'local_guide' and f.source_record = 'closure:osm:node/7191405785'
        and f.superseded_at is null and f.value->>'status' = 'closed_permanently'`);
    expect(rows).toEqual([{ publish_state: "excluded" }]);
  });

  it("keeps the closed City Center bookstore out of a downtown date without closing other branches", async () => {
    const now = new Date("2026-12-19T00:00:00Z");
    const request = RecommendationRequest.parse({
      areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, company: "date",
      windowMinutes: 60, travelMode: "walk", backBy: new Date(+now + 60 * 60_000).toISOString(),
    });
    const { items } = await search(db, request, { clock: () => now });
    expect(items.length).toBeGreaterThan(0);
    // This is a closure guard, not a pin on the first page's ranking. New
    // nearby activities can displace the crepe shop without closing it.
    const { shortlist } = await runEngine(db, request, { clock: () => now, persist: false });
    const eligible = shortlist.all.filter((e) => e.class !== "ineligible");
    expect(eligible.some((e) => e.candidate.name === "T-swirl Crêpe")).toBe(true);
    expect(items.some((i) => /barnes.*noble/i.test(i.name))).toBe(false);
    const { rows } = await db.query(`select f.source_record from facts f join venues v on v.id = f.subject_id
      where f.source_id = 'local_guide' and f.attribute = 'business_status' and f.superseded_at is null
        and f.value->>'status' = 'closed_permanently' and lower(v.canonical_name) like 'barnes%noble%'`);
    expect(rows).toEqual([{ source_record: "closure:osm:node/3013650235" }]);
  }, 30_000);

  it("offers a free exterior mural on a short daylight visit and removes it after dark", async () => {
    const lookup = async (hour: number) => {
      const now = new Date(`2026-12-18T${hour}:00:00-05:00`);
      const request = RecommendationRequest.parse({
        areaId: "yonkers", origin: { lat: 40.936, lon: -73.878 }, budget: { kind: "free" },
        windowMinutes: 60, travelMode: "drive", backBy: new Date(+now + 60 * 60_000).toISOString(),
      });
      const { items } = await search(db, request, { clock: () => now });
      return items.find((i) => i.name === "Carpet Mills murals");
    };
    const art = await lookup(11);
    expect(art?.reasons.some((note) => note.code === "DAWN_TO_DUSK" && note.text.includes("sidewalk"))).toBe(true);
    expect(art?.timing.visit.style).toBe("walk");
    expect(await lookup(19)).toBeUndefined();
  }, 30_000);

  it("keeps a brewery's class with no stated age off a family's first page, as at the bar itself", async () => {
    const now = new Date("2026-12-22T18:25:00-05:00");
    const page = async (party: Record<string, unknown>) => (await search(db, RecommendationRequest.parse({
      areaId: "yonkers", origin: { lat: 40.935, lon: -73.9015 }, windowMinutes: 150, travelMode: "walk", ...party,
    }), { clock: () => now })).items;
    const cookies = (items: { name: string }[]) => items.find((i) => i.name.startsWith("Decorate four sugar cookies"));
    expect(cookies(await page({ company: "friends" }))).toBeDefined();
    expect(cookies(await page({ company: "family", youngestAge: 10 }))).toBeUndefined();
  }, 30_000);

  it("retires the Orchard Street Harkawik pin without closing its new location", async () => {
    const tx = await db.connect();
    try {
      await tx.query("begin");
      const active = async () => (await tx.query<{ id: string; run: string; publish_state: string }>(
        `select v.id, f.ingestion_run_id as run, v.publish_state from facts f join venues v on v.id = f.subject_id
          where f.source_id = 'local_guide' and f.source_record = 'closure:osm:node/11515450682'
            and f.superseded_at is null and f.value->>'status' = 'closed_permanently'`,
      )).rows;
      const original = await active();
      expect(original).toMatchObject([{ publish_state: "excluded" }]);
      const { id, run } = original[0]!;
      const now = new Date("2026-12-27T13:00:00-05:00");
      await expect(placeDetails(tx, id, { clock: () => now })).rejects.toMatchObject({ code: "NOT_FOUND" });

      // The source node and the linked venue can move independently on a reimport.
      const walker = "SRID=4326;POINT(-74.001148 40.71817)";
      for (const [sql, key] of [
        ["update source_entities set geom = $1::geography where source_id = 'osm' and external_id = $2", "node/11515450682"],
        ["update venues set geom = $1::geography where id = $2", id],
      ] as const) {
        await tx.query("savepoint before_move");
        expect((await tx.query(sql, [walker, key])).rowCount).toBe(1);
        const touched = await applyGuideClosures(tx, "les", run, now);
        expect(touched).toContain(id);
        await materializeSubjects(tx, "venue", touched, now);
        expect(await active()).toEqual([]);
        const venue = await tx.query("select publish_state from venues where id = $1", [id]);
        expect(venue.rows[0].publish_state).not.toBe("excluded");
        await tx.query("rollback to before_move");
      }
    } finally {
      await tx.query("rollback");
      tx.release();
    }
  });

  for (const { start, ...input } of scenarios) {
    const label = `${input.areaId} ${input.company ?? "any"} Dec ${start.replace("T", " ")}`;
    it(label, async () => {
      const now = new Date(`2026-12-${start}:00-05:00`);
      const backBy = new Date(now.getTime() + input.windowMinutes * 60_000).toISOString();
      const request = RecommendationRequest.parse({ ...input, backBy, travelMode: input.travelMode ?? (input.areaId === "les" ? "walk" : "drive") });
      const result = RecommendationResponse.parse(await search(db, request, { clock: () => now }));
      const { items } = result;
      console.log(label, items.map((item) => {
        const reason = item.reasons.find((r) => ["OUTING_IDEA", "DESTINATION"].includes(r.code)) ?? item.reasons[0];
        return `${item.name} [${item.status}, ${item.timing.travel.minutes}m] ${reason?.text ?? item.placeName}`;
      }).join(" | "));

      const clusteredYonkersWalk = input.areaId === "yonkers" && start === "20T10:00" &&
        input.company === "family" && input.youngestAge === 8 && input.windowMinutes === 120 &&
        input.travelMode === "walk" && input.budget?.kind === "free";
      expect(items).toHaveLength(clusteredYonkersWalk ? 1 : 3);
      expect(new Set(items.map((item) => item.placeId)).size).toBe(items.length);
      if (clusteredYonkersWalk) {
        expect(["Van der Donck Park", "Esplanade Park", "Yonkers Past & Present mural"]).toContain(items[0]!.name);
        expect(result.insufficient).toMatchObject({ found: 1, wanted: 3 });
        expect(result.page.nextCursor).toBeNull();
      }
      expect(items.some((item) => item.actions.websiteUrl && (item.kind === "event" || item.reasons.some((r) => r.code === "OUTING_IDEA" && r.text.trim())))).toBe(true);
      for (const item of items) {
        const name = `${item.name} ${item.placeName}`;
        expect(name).not.toMatch(/growlers|ernie.s wine bar/i);
        expect(item.plan.find((p) => p.kind === "arrive")?.at).toBe(item.timing.arriveAt);
        if (start === "20T13:00") expect(name).not.toMatch(/bitforms/i);
        if (input.areaId === "les" && start === "27T13:00") expect(name).not.toMatch(/Krause|Ki Smith|bitforms/i);
        if (request.budget?.kind === "free") expect(item.price.kind).toBe("free");
        if (start.slice(3) >= "18:00") expect(name).not.toMatch(/opus.*lobby lounge/i);
        if (request.company !== "family") expect(name).not.toMatch(/legoland/i);
        if (request.youngestAge !== undefined) {
          expect(name).not.toMatch(/5th dimension vr/i);
          expect(item.ageLimit?.minAge ?? 0).toBeLessThanOrEqual(request.youngestAge);
        }
        expect(Date.parse(item.timing.finishBy)).toBeLessThan(Date.parse(backBy));
        expect(item.plan).toContainEqual(expect.objectContaining({ kind: "back_by", at: backBy }));
      }
    }, 30_000);
  }

  // Import the newer schedule only after the historical searches.
  it("does not show a guide-only escape room without its group rule while the expiry job is late", async () => {
    await ingestGuide(db, "white_plains", new Date("2026-12-22T19:00:00Z"));
    const tx = await db.connect();
    try {
      await tx.query("begin");
      const before = new Date("2026-12-30T21:00:00Z");
      const expiry = new Date("2026-12-31T05:00:00Z");
      const request = RecommendationRequest.parse({
        areaId: "white_plains", origin: { lat: 41.029, lon: -73.766 }, travelMode: "walk", windowMinutes: 120, company: "alone",
      });
      const solo = (at: Date) => runEngine(tx, request, { clock: () => at, persist: false });
      const listing = (await solo(before)).shortlist.all.find((e) => e.candidate.name === "The Puzzle Parlour")!;
      expect(listing.excludedBy).toBe("GROUP_REQUIRED");
      const id = listing.candidate.venueId;
      expect((await placeDetails(tx, id, { clock: () => before })).contact.websiteUrl).toContain("thepuzzleparlour.com");
      const expectGone = async () => {
        expect((await solo(expiry)).candidates.some((c) => c.venueId === id)).toBe(false);
        await expect(placeDetails(tx, id, { clock: () => expiry })).rejects.toMatchObject({ code: "NOT_FOUND" });
      };
      await expectGone();
      const recent = new Date(+expiry - 60_000);
      const base = { subjectKind: "venue" as const, subjectId: id, fetchedAt: recent, confidence: 0.8 };
      const extra = await writeFacts(tx, [
        { ...base, sourceId: "user_observation", attribute: "queue", value: { value: "short" }, evidenceClass: "observation", observedAt: recent },
        { ...base, sourceId: "firstparty_found", attribute: "opening_hours", value: { osm: "Mo-Su 12:00-21:00" },
          evidenceClass: "published", evidence: "hours on the booking page" },
      ]);
      expect(extra.inserted).toBe(2);
      // Both the observation and independently extracted hours are current at expiry.
      await materializeSubjects(tx, "venue", [id], recent);
      await expectGone();
      await materializeSubjects(tx, "venue", [id], expiry);
      await expectGone();
      const stale = (await tx.query("select publish_state, facts_doc from venues where id = $1", [id])).rows[0];
      expect(stale.publish_state).toBe("candidate");
      expect(stale.facts_doc.queue.sources).toContain("user_observation");
      expect(stale.facts_doc.opening_hours.sources).toContain("firstparty_found");

      // A separate founder check keeps the venue visible without reviving its expired guide URL.
      await writeFacts(tx, [{
        subjectKind: "venue", subjectId: id, sourceId: "founder", attribute: "business_status",
        value: { status: "operating" }, evidenceClass: "published", evidence: "visited", fetchedAt: before, confidence: 0.9,
      }]);
      await materializeSubjects(tx, "venue", [id], recent);
      const live = (await solo(expiry)).candidates.find((c) => c.venueId === id)!;
      expect(live.facts.business_status?.sources).toEqual(["founder"]);
      expect(live.facts.opening_hours?.sources).toEqual(["firstparty_found"]);
      expect((await placeDetails(tx, id, { clock: () => expiry })).contact.websiteUrl).toBeNull();
      await materializeSubjects(tx, "venue", [id], expiry);
      expect((await placeDetails(tx, id, { clock: () => expiry })).status).toBe("operating");
    } finally {
      await tx.query("rollback");
      tx.release();
    }
  });
});
