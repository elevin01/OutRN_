import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import type { Queryable } from "@outrn/db";
import { loadCandidates, recommend, type RequestContext } from "@outrn/engine";
import { toItem } from "../src/map/item.js";

const now = new Date("2026-12-18T19:00:00-05:00");
const origin = { lat: 40.936, lon: -73.878 };
const context: RequestContext = { now, origin, timezone: "America/New_York", windowMinutes: 180, mode: "walk", eventsOnly: true };
const free = { currency: "USD", free: true };
const walkIn = { requirement: "walk_in" };
const published = { confidence: "0.9", evidence_class: "published", independent_sources: 1, valid_until: null };
type Facts = Record<string, unknown>;

// Only the database is stubbed. Read both records, rank, map and validate the actual API card.
async function listing(event: Facts, host: Facts = {}, title = "The Paper Kites", expired: string[] = []) {
  const facts = Object.fromEntries(Object.entries({ opening_hours: { osm: "24/7" }, price: free, admission: walkIn, ...host })
    .map(([key, value]) => [key, { ...published, value, sources: ["founder"] }]));
  const venue = { id: "host", canonical_name: "Corner Bar", ...origin, timezone: context.timezone, category: "bar", facts };
  const show = { id: "show", venue_id: venue.id, title, status: "scheduled", start_at: new Date(+now + 3_600_000),
    end_at: new Date(+now + 7_200_000), entry_cutoff_at: null, late_entry: null };
  const rows = Object.entries(event).map(([attribute, value]) => ({
    ...published, subject_id: show.id, attribute, value, source_ids: ["venue_events"], valid_until: expired.includes(attribute) ? now : null,
  }));
  const db = { query: async (sql: string) => {
    if (sql.includes("from venues v")) return { rows: [venue] };
    if (sql.includes("from occurrences")) return { rows: [show] };
    if (sql.includes("from current_facts cf")) return { rows };
    throw new Error(sql);
  } } as unknown as Queryable;
  const candidates = await loadCandidates(db, origin, "walk", now, new Date(+now + 10_800_000));
  return (overrides: Partial<RequestContext> = {}) => {
    const ctx = { ...context, ...overrides };
    const { all, items } = recommend(candidates, ctx, new Map());
    return { result: all.find((e) => e.candidate.id === show.id)!, card: items[0] && RecommendationItem.parse(toItem(items[0], ctx)) };
  };
}

describe("an event at a venue with its own admission policy", () => {
  it("does not offer an unpriced show as a free walk-in, even when the host is one", async () => {
    const run = await listing({});
    const { card } = run();
    expect(card).toMatchObject({ status: "check_first", price: { kind: "unknown" }, callToAction: "check" });
    expect(card!.caveats).toContainEqual(expect.objectContaining({ code: "ADMISSION_UNKNOWN", required: true }));
    expect(run({ budget: "free" }).result.excludedBy).toBe("NOT_FREE");
    expect(run({ budget: 20 }).result.unresolved).toContain("PRICE_UNKNOWN");
    expect(run({ budget: "free", eventsOnly: false }).card).toMatchObject({ kind: "venue", status: "ready", price: { kind: "free" } });
  });

  it("keeps expired event terms unknown and never borrows a ticket confirmation", async () => {
    const run = await listing({ admission: { requirement: "ticket" }, price: free, admission_status: { status: "confirmed" } },
      { admission: { requirement: "reservation_available" }, admission_status: { status: "confirmed" } }, "Evening set", ["price", "admission_status"]);
    expect(run().card).toMatchObject({ status: "check_first", price: { kind: "unknown" }, callToAction: "book" });
    expect(run().result.unresolved).toContain("ADMISSION_UNCONFIRMED");
    const expired = await listing({ admission: walkIn }, { admission: { requirement: "reservation_available" } }, "Evening set", ["admission"]);
    expect(expired().result.unresolved).toContain("ADMISSION_UNKNOWN");
  });

  it("uses the show's own ticket price, confirmation and sold-out status", async () => {
    const run = await listing({ price: { currency: "USD", min: 25, max: 25 }, admission: { requirement: "ticket" }, admission_status: { status: "confirmed" } });
    expect(run({ budget: 20 }).result.excludedBy).toBe("OVER_BUDGET");
    expect(run({ budget: 25 }).card).toMatchObject({ status: "ready", price: { kind: "paid", minCents: 2500 } });
    // A published minimum alone does not confirm that tickets remain under this cap.
    const from = await listing({ price: { currency: "USD", min: 25 }, admission: { requirement: "ticket" }, admission_status: { status: "confirmed" } });
    expect(from({ budget: 25 }).card).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: 2500, maxCents: null } });
    expect(from({ budget: 25 }).result.unresolved).toContain("PRICE_UNKNOWN");
    const sold = await listing({ admission_status: { status: "sold_out" } });
    expect(sold().result.excludedBy).toBe("EVENT_SOLD_OUT");
  });

  it("uses published event terms and keeps the host's age, door and membership restrictions", async () => {
    const run = await listing({ price: free, admission: walkIn }, { price: { min: 20, currency: "USD" }, age_limit: { minAge: 21 } });
    expect(run({ budget: "free" }).card).toMatchObject({ status: "ready", price: { kind: "free" }, ageLimit: { minAge: 21 } });
    expect(run({ youngestAge: 19 }).result.excludedBy).toBe("AGE_RESTRICTED");
    for (const event of [{}, { price: free, admission: walkIn }, { admission: { requirement: "ticket" } }]) {
      const club = await listing(event, { admission: { requirement: "members_only" } });
      expect(club().result.excludedBy).toBe("MEMBERS_ONLY");
    }
    const ticket = await listing({}, { admission: { requirement: "ticket" } });
    expect(ticket().result.unresolved).toContain("ADMISSION_UNCONFIRMED");
  });

  it("learns the performance from its listing even when the artist's name gives no clues", async () => {
    const run = await listing({ admission: walkIn, event_kind: { interests: ["live_music"] } });
    const { card, result } = run({ taste: new Map([["live_music", 1], ["drinks", -1]]) });
    expect(result.scores.taste).toBe(0.75);
    expect(card!.interests).toEqual(["live_music"]);
    expect(card!.reasons).toContainEqual(expect.objectContaining({ code: "TASTE_MATCH", params: { interest: "live_music" } }));
    const mixed = await listing({ event_kind: { interests: ["live_music"] } }, {}, "Comedy Night");
    expect(mixed().card!.interests.sort()).toEqual(["comedy", "live_music"]);
    const unknown = await listing({ event_kind: { interests: ["__proto__", "constructor"] } });
    expect(unknown().card!.interests).toEqual(["drinks"]);
  });
});
