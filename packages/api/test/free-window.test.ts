import { describe, expect, it } from "vitest";
import { RecommendationRequest } from "@outrn/contracts";
import type { Queryable } from "@outrn/db";
import { runEngine } from "../src/service/recommendations.js";

const now = new Date("2026-12-18T14:00:00-05:00");
const hour = (n: number) => new Date(+now + n * 3_600_000);
const area = { id: "area", slug: "yonkers", timezone: "America/New_York", launch_state: "test", travel_mode: "walk", lat: 40.936, lon: -73.878 };
const id = "00000000-0000-4000-8000-000000000001";
const published = { confidence: "0.9", evidence_class: "published", independent_sources: 1, valid_until: null };
const free = { currency: "USD", free: true };
const walkIn = { requirement: "walk_in" };
const offer = { code: "try_two_hours", text: "try 2 hours", admits: 1 };

async function run(request: Partial<RecommendationRequest> = {}, minutes = 70, values: Record<string, unknown> = {}, category = "museum", count = 1) {
  const facts = Object.fromEntries(Object.entries({ opening_hours: { osm: "24/7" }, price: free, admission: walkIn, ...values })
    .map(([key, value]) => [key, { ...published, value, sources: ["founder"] }]));
  const venue = { ...area, id, category, canonical_name: "Elm House", facts };
  const windows: Date[] = [];
  const db = { query: async (sql: string, params: unknown[]) => {
    if (sql.includes("from service_areas")) return { rows: [area] };
    if (sql.includes("from venues v")) return { rows: count === 1 ? [venue] :
      Array.from({ length: count }, (_, n) => ({ ...venue, id: String(n), canonical_name: ["Elm", "Oak", "Cedar", "Maple"][n] })) };
    if (sql.includes("from category_policies")) return { rows: [{ category, min_useful_minutes: minutes,
      admission_buffer_minutes: 0, kitchen_close_offset_minutes: null, last_entry_default_minutes: null, activity_type: "browse" }] };
    if (sql.includes("from occurrences")) {
      const end = params[2] as Date;
      windows.push(end);
      if (category === "event_site" && end > hour(1.25)) return { rows: [{ id: "show", venue_id: id, title: "Concert",
        start_at: hour(1.25), end_at: hour(2), status: "scheduled", entry_cutoff_at: null, late_entry: null }] };
    }
    if (sql.includes("from current_facts cf")) return { rows: Object.entries({ price: free, admission: walkIn, ...values })
      .map(([attribute, value]) => ({ ...published, subject_id: "show", attribute, value, source_ids: ["venue_events"] })) };
    if (sql.includes("from weather_forecasts")) return { rows: [{ issued_at: now, hours: [0, 1].map((n) => ({
      start: hour(n).toISOString(), end: hour(n + 1).toISOString(), temperatureF: 65, precipProbability: n * 95,
    })) }] };
    return { rows: [] };
  } } as unknown as Queryable;
  const search = RecommendationRequest.parse({ areaId: area.slug, windowMinutes: 60, budget: { kind: "free" }, ...request });
  const result = await runEngine(db, search, { clock: () => now, persist: false });
  return { ...result, windows };
}

describe("a free hour with nothing to recommend", () => {
  it("confirms the longer search without changing the requested time, weather or results", async () => {
    const { windows, ctx, shortlist } = await run();
    expect(windows).toEqual([hour(1), hour(2)]);
    expect(ctx).toMatchObject({ windowMinutes: 60, weather: { precipProbability: 0, until: hour(1) } });
    expect(shortlist.items).toEqual([]);
    expect(shortlist.relaxations).toEqual([offer]);
    expect((await run({ windowMinutes: 120 })).shortlist.items[0]?.class).toBe("ready");
  });

  it("counts only the first page, including later events only when available", async () => {
    expect((await run({}, 70, {}, "museum", 4)).shortlist.relaxations).toEqual([{ ...offer, admits: 3 }]);
    expect((await run({}, 0, {}, "event_site")).shortlist.relaxations).toContainEqual(offer);
    const sold = await run({}, 0, { admission_status: { status: "sold_out" } }, "event_site");
    expect(sold.shortlist.relaxations).not.toContainEqual(offer);
  });

  it("prefers walking within the hour when both changes work", async () => {
    const { shortlist } = await run({ travelMode: "drive" }, 55);
    expect(shortlist.relaxations).toEqual([{ code: "walk_instead", text: "try walking", admits: 1 }, offer]);
  });

  it("preserves the ordinary options when no new ready result would appear", async () => {
    for (const request of [{ seenIds: [id] }, { dismissedIds: [id] }, { features: ["wheelchair"] }, { categories: ["park"] }]) {
      expect((await run(request)).shortlist.relaxations).not.toContainEqual(offer);
    }
    for (const values of [{ admission: { requirement: "ticket" } }, { price: { currency: "USD", min: 10 } }, { opening_hours: { osm: "Mo 09:00-10:00" } }]) {
      expect((await run({}, 70, values)).shortlist.relaxations).not.toContainEqual(offer);
    }
    expect((await run({}, 150)).shortlist.relaxations[0]?.code).toBe("more_time");
  });

  it("rejects an off-hour bar or a park when rain arrives in hour two", async () => {
    expect((await run({ windowMinutes: 120 }, 70, {}, "bar")).shortlist.items[0]).toMatchObject({ class: "ready", dayPart: "off" });
    expect((await run({}, 70, {}, "bar")).shortlist.relaxations).not.toContainEqual(offer);
    expect((await run({ windowMinutes: 120 }, 70, {}, "park")).shortlist.items[0]?.unresolved).toContain("RAIN_LIKELY");
    expect((await run({}, 70, {}, "park")).shortlist.relaxations).not.toContainEqual(offer);
  });

  it("skips the extra search for fixed times, events, other budgets, other windows and nonempty results", async () => {
    for (const request of [{ at: now.toISOString() }, { backBy: hour(2).toISOString() }, { eventsOnly: true }, { budget: { kind: "any" as const } }, { windowMinutes: 90 }]) {
      expect((await run(request)).windows).toHaveLength(1);
    }
    expect((await run({}, 30)).windows).toHaveLength(1);
  });
});
