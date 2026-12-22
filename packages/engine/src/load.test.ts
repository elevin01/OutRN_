import { describe, expect, it } from "vitest";
import { expiredGuideListing, loadCandidates, type ListingFacts } from "./load.js";

describe("guide expiry before the next materialization", () => {
  const expiry = new Date("2026-12-24T05:00:00Z");
  const name = { sources: ["local_guide"], evidence_class: "published" as const, value: { value: "Escape Room" }, valid_until: expiry.toISOString() };
  const operating = { ...name, sources: ["founder"], value: { status: "operating" }, valid_until: null };

  it("ignores incidental evidence at the exact cutoff, leaving ordinary venues alone", () => {
    const incidental: ListingFacts = {
      queue: { ...name, sources: ["user_observation"], evidence_class: "observation", value: { value: "short" }, valid_until: null },
      opening_hours: { ...name, sources: ["firstparty_found"], value: { osm: "Mo-Fr 12:00-19:00" }, valid_until: null },
      business_status: { ...operating, sources: ["osm"], evidence_class: "estimate" },
      outing_tip: { ...name, evidence_class: "estimate", value: { text: "Try a puzzle" }, valid_until: null },
      entry_rules: { ...name, value: { requiresGroup: true }, valid_until: null },
    };
    expect(expiredGuideListing({}, expiry)).toBe(false);
    expect(expiredGuideListing({ opening_hours: incidental["opening_hours"]! }, expiry)).toBe(false);
    expect(expiredGuideListing({ name, ...incidental }, new Date(+expiry - 1))).toBe(false);
    expect(expiredGuideListing({ name, ...incidental }, expiry)).toBe(true);
    expect(expiredGuideListing({ name, business_status: { ...operating, evidence_class: "estimate" } }, expiry)).toBe(true);
  });

  it("keeps independent published identities and direct founder checks", () => {
    const category = { ...name, sources: ["osm"], value: { value: "activity" }, valid_until: null };
    expect(expiredGuideListing({ name, category }, expiry)).toBe(false);
    expect(expiredGuideListing({ name: { ...name, sources: ["overture"], valid_until: null }, category: { ...category, sources: ["local_guide"], valid_until: name.valid_until } }, expiry)).toBe(false);
    expect(expiredGuideListing({ name, business_status: operating }, expiry)).toBe(false);
    expect(expiredGuideListing({ name, business_status: { ...operating, valid_until: name.valid_until } }, expiry)).toBe(true);
  });
});

describe("duplicate show updates", () => {
  const now = new Date("2026-12-20T15:50:00Z");
  const point = { lat: 40.954, lon: -73.897 };
  const hall = { id: "hall", canonical_name: "The River Hall", category: "live_music", ...point, facts: {} };
  const site = { ...hall, id: "site", canonical_name: "River Hall", category: "event_site", lat: 40.9541 };
  const listing = (id: string, venue_id: string, status = "scheduled", title = "Sunday Trio", minute = 0) =>
    ({ id, venue_id, status, title, start_at: new Date(+now + (40 + minute) * 60_000), end_at: null });
  const warning = (subject_id: string, status: string, valid_until: Date | null = null) =>
    ({ subject_id, attribute: "admission_status", value: { status }, valid_until, evidence_class: "observation", confidence: "0.8" });

  async function statuses(shows: ReturnType<typeof listing>[], updates: ReturnType<typeof warning>[] = [], venues = [hall, site]) {
    const reads = [venues, shows, updates];
    const db = { query: async () => ({ rows: reads.shift() }) } as unknown as Parameters<typeof loadCandidates>[0];
    const all = await loadCandidates(db, point, "walk", now, new Date(+now + 3 * 3_600_000));
    return Object.fromEntries(all.filter(c => c.occurrence).map(c => [c.id, c.occurrence!.status]));
  }

  it("uses current occurrence warnings across both IDs and same-ID copies without sharing confirmations", async () => {
    const rows = () => [listing("guide", "site"), listing("feed", "hall"), listing("duplicate", "hall")];
    expect(await statuses(rows(), [warning("feed", "sold_out", new Date(+now + 1))]))
      .toEqual({ guide: "sold_out", feed: "sold_out", duplicate: "sold_out" });
    for (const update of [warning("feed", "cancelled", now), warning("feed", "confirmed"), { ...warning("feed", "sold_out"), conflict: true }]) {
      expect(await statuses(rows(), [update])).toEqual({ guide: "scheduled", feed: "scheduled", duplicate: "scheduled" });
    }
  });

  it("does not collapse different titles when name normalization drops their script", async () => {
    const shows = [listing("feed", "hall", "cancelled", "京剧"), listing("other", "hall", "scheduled", "书法"),
      listing("guide", "site", "scheduled", "京剧")];
    expect(await statuses(shows)).toEqual({ feed: "cancelled", other: "scheduled", guide: "cancelled" });
  });

  it("requires an unambiguous nearby site and venue pair, with matching names, show and minute", async () => {
    const rows = () => [listing("guide", "site"), listing("feed", "hall", "cancelled", "Cancelled: Sunday Trio"),
      listing("other", "site", "scheduled", "Poetry"), listing("later", "site", "scheduled", "Sunday Trio", 60)];
    expect(await statuses(rows())).toMatchObject({ guide: "cancelled", other: "scheduled", later: "scheduled" });
    for (const changed of [{ lat: 40.958 }, { canonical_name: "Other Hall" }, { category: "live_music" }]) {
      expect((await statuses(rows(), [], [hall, { ...site, ...changed }])).guide).toBe("scheduled");
    }
    expect((await statuses([...rows(), listing("third", "branch")], [], [hall, site, { ...hall, id: "branch" }])).guide).toBe("scheduled");
    expect((await statuses([...rows(), listing("third", "pin")], [], [hall, site, { ...site, id: "pin" }])).guide).toBe("scheduled");
  });
});
