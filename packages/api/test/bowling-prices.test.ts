import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { validateFactValue } from "@outrn/core";
import { evaluateAll, type Candidate, type CategoryPolicy, type RequestContext } from "@outrn/engine";
import { guideFacts } from "@outrn/ingest";
import { GUIDE } from "../../ingest/src/guide-data.js";
import { toItem } from "../src/map/item.js";

const venue = GUIDE.find((v) => v.key === "gutter_les")!;
const timezone = "America/New_York";
const policies = new Map<string, CategoryPolicy>([["bar", {
  category: "bar", minUsefulMinutes: 45, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null,
  lastEntryDefaultMinutes: null, activityType: "drink",
}]]);

function visit(at: string, company: RequestContext["company"], budget: number | "free", conflict = false) {
  const now = new Date("2026-12-" + at + ":00-05:00");
  const ctx: RequestContext = {
    origin: { lat: 40.7185, lon: -73.988 }, now, timezone, mode: "walk", company, budget,
    windowMinutes: 90, backBy: new Date(+now + 90 * 60_000),
  };
  const facts: Candidate["facts"] = {};
  for (const f of guideFacts(venue, venue.key, "replay", now)) {
    facts[f.attribute] = { value: f.value, validUntil: f.validUntil ?? null, sources: [f.sourceId],
      evidenceClass: f.evidenceClass, confidence: f.confidence, independentSources: 1, conflict: f.attribute === "price" && conflict };
  }
  const c: Candidate = { kind: "venue", id: venue.key, venueId: venue.key, name: venue.name, category: venue.category,
    point: { lat: venue.lat, lon: venue.lon }, timezone, facts, boost: 0, excluded: false, hasLandmarkId: false };
  const e = evaluateAll([c], ctx, policies)[0]!;
  return { e, item: e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx)) };
}

describe("a half-hour LES lane with rental shoes", () => {
  it("prices a single lane for one or two without splitting shoe rental", () => {
    expect(visit("18T22:45", "alone", 15).e.excludedBy).toBe("OVER_BUDGET");
    expect(visit("18T22:45", "alone", 58).item?.price).toMatchObject({ minCents: 5800, maxCents: 5800 });
    expect(visit("19T19:00", "date", 32.99).e.excludedBy).toBe("OVER_BUDGET");
    const pair = visit("19T19:00", "date", 33).item!;
    expect(pair.price).toMatchObject({ minCents: 3300, maxCents: 3300, per: "person", evidence: "published" });
    expect(pair.copy.sentence).toContain("$66 for two");
    expect(visit("20T16:00", "date", 29).item?.price).toMatchObject({ minCents: 2900, maxCents: 2900 });
    expect(visit("16T18:00", "alone", 50).item?.price).toMatchObject({ minCents: 5000, maxCents: 5000 });
  });

  it("checks a rate change overnight, and never assumes six players or carries an expired quote", () => {
    for (const at of ["19T23:15", "20T00:05"]) {
      const { item, e } = visit(at, "date", 30);
      expect(item?.price).toMatchObject({ minCents: 2900, maxCents: 3300 });
      expect(e.unresolved).toContain("PRICE_UNKNOWN");
      expect(e.reasons).not.toContain("FITS_BUDGET");
    }
    for (const result of [visit("18T19:00", "friends", 20), visit("19T14:00", "family", 20),
      visit("19T15:00", undefined, 20), visit("18T19:00", "date", 20, true), visit("23T23:10", "alone", 60)]) {
      expect(result.item?.price).toMatchObject({ minCents: null, maxCents: null });
      expect(result.e.unresolved).toContain("PRICE_UNKNOWN");
    }
    expect(visit("18T19:00", "friends", "free").e.excludedBy).toBe("NOT_FREE");
    expect(guideFacts(venue, venue.key, "replay", new Date("2026-12-24T05:00:00Z"))).toEqual([]);
  });

  it("rejects incomplete weekly rates and a competing fixed amount", () => {
    const p = { unknown: true, currency: "USD", basis: "per_person", lane: { halfHourByDay: [42], shoes: 8 } };
    expect(validateFactValue("price", p)).toBeTruthy();
    expect(validateFactValue("price", { ...p, ...venue.price, min: 5 })).toBeTruthy();
  });
});
