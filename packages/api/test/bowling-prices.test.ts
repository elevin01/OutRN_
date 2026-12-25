import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { validateFactValue } from "@outrn/core";
import { candidateInterests, evaluateAll, type Candidate, type CategoryPolicy, type RequestContext } from "@outrn/engine";
import { guideFacts } from "@outrn/ingest";
import { GUIDE } from "../../ingest/src/guide-data.js";
import { toItem } from "../src/map/item.js";

const gutter = GUIDE.find((v) => v.key === "gutter_les")!;
const timezone = "America/New_York";
const policies = new Map<string, CategoryPolicy>([["bar", {
  category: "bar", minUsefulMinutes: 45, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null,
  lastEntryDefaultMinutes: null, activityType: "drink",
}], ["bowling", {
  category: "bowling", minUsefulMinutes: 60, admissionBufferMinutes: 10, kitchenCloseOffsetMinutes: null,
  lastEntryDefaultMinutes: null, activityType: "entertainment",
}]]);

function visit(at: string, company: RequestContext["company"], budget: number | "free",
  { conflict, venue = gutter, taste, youngestAge }: { conflict?: boolean; youngestAge?: number; venue?: typeof gutter; taste?: RequestContext["taste"] } = {}) {
  const now = new Date("2026-12-" + at + ":00-05:00");
  const ctx: RequestContext = {
    origin: venue.category === "bowling" ? { lat: 41.038, lon: -73.7838 } : { lat: 40.7185, lon: -73.988 }, now, timezone, mode: "walk", company, budget, taste,
    ...(youngestAge !== undefined && { youngestAge }), windowMinutes: 90, backBy: new Date(+now + 90 * 60_000),
  };
  const facts: Candidate["facts"] = {};
  for (const f of guideFacts(venue, venue.key, "replay", now)) {
    facts[f.attribute] = { value: f.value, validUntil: f.validUntil ?? null, sources: [f.sourceId],
      evidenceClass: f.evidenceClass, confidence: f.confidence, independentSources: 1, conflict: f.attribute === "price" && conflict === true };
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
      visit("19T15:00", undefined, 20), visit("18T19:00", "date", 20, { conflict: true }), visit("30T23:10", "alone", 60)]) {
      expect(result.item?.price).toMatchObject({ minCents: null, maxCents: null });
      expect(result.e.unresolved).toContain("PRICE_UNKNOWN");
    }
    expect(visit("18T19:00", "friends", "free").e.excludedBy).toBe("NOT_FREE");
    expect(guideFacts(gutter, gutter.key, "replay", new Date("2026-12-31T05:00:00Z"))).toEqual([]);
  });

  it("rejects incomplete weekly rates and a competing fixed amount", () => {
    const p = { unknown: true, currency: "USD", basis: "per_person", lane: { halfHourByDay: [42], shoes: 8 } };
    expect(validateFactValue("price", p)).toBeTruthy();
    expect(validateFactValue("price", { ...p, ...gutter.price, min: 5 })).toBeTruthy();
    expect(validateFactValue("price", { ...p, ...gutter.price })).toBeNull();
    expect(validateFactValue("price", { ...p, lane: { halfHourByDay: Array(7).fill(42), shoes: 8, maxPlayers: 2.5 } })).toBeTruthy();
  });

  it.each([["26T14:00", 8.34], ["26T22:00", 8.34], ["27T00:05", 7], ["27T14:00", 7]])(
    "rejects a group cap that cannot cover even the lane at %s", (at, floor) => {
      const company = at.endsWith("14:00") ? "family" : "friends";
      const age = { youngestAge: company === "family" ? 8 : 24 };
      expect(visit(at, company, floor - 0.01, age).e.excludedBy).toBe("OVER_BUDGET");
      const { item, e } = visit(at, company, floor, age);
      expect(item?.price).toMatchObject({ minCents: null, maxCents: null });
      expect(e.unresolved).toContain("PRICE_UNKNOWN");
      expect(e.reasons).not.toContain("FITS_BUDGET");
    },
  );

  it("applies the same lower bound when party size was omitted", () => {
    expect(visit("26T22:00", undefined, 8.33).e.excludedBy).toBe("OVER_BUDGET");
    expect(visit("26T22:00", undefined, 8.34).e.unresolved).toContain("PRICE_UNKNOWN");
    expect(visit("26T22:00", "friends", 8.33, { conflict: true }).e.unresolved).toContain("PRICE_UNKNOWN");
  });
});

describe("a walk-in pool table on Delancey", () => {
  const pool = GUIDE.find((v) => v.key === "sour_mouse")!;
  it("matches players and suggests a game for two without quoting a per-person price", () => {
    const { e, item } = visit("19T19:00", "date", 10, { venue: pool });
    expect(candidateInterests(e.candidate).games).toBe(1);
    expect(item?.copy.sentence).toContain("one-on-one");
    expect(item?.price).toEqual({ kind: "unknown" });
    expect(e.unresolved).toContain("PRICE_UNKNOWN");
    expect(e.reasons).not.toContain("FITS_BUDGET");
  });

  it("does not promote the bar to a player who also skips drinks", () => {
    const match = (taste: RequestContext["taste"]) => visit("18T22:45", "alone", 15, { venue: pool, taste }).e;
    expect(match(new Map([["games", 1]])).tasteLead).toBe("games");
    const skip = match(new Map([["games", 1], ["drinks", -1]]));
    expect(skip.scores.taste).toBeLessThanOrEqual(0.5);
    expect(skip.reasons).not.toContain("TASTE_MATCH");
  });

  it("keeps the hourly rate distinct from the minimum and respects evening door rules", () => {
    const { e, item } = visit("18T22:45", "alone", 15, { venue: pool });
    expect(e.class).toBe("check_first");
    expect(item?.copy.sentence).toContain("$35");
    expect(item?.copy.sentence).toContain("minimum");
    expect(visit("18T22:45", "family", 50, { venue: pool }).e.excludedBy).toBe("AGE_RESTRICTED");
  });
});

describe("late games near Essex Street", () => {
  const pool = GUIDE.find(v => v.key === "sour_mouse")!;

  it("requires a 21+ guest even for daytime bowling, but keeps family visits possible", () => {
    const at = "26T14:00";
    expect(visit(at, "alone", 60, { youngestAge: 20 }).e.excludedBy).toBe("AGE_RESTRICTED");
    expect(visit(at, "alone", 60, { youngestAge: 21 }).item?.status).toBe("ready");
    for (const company of ["date", "family", "friends"] as const) {
      const { item } = visit(at, company, 60, { youngestAge: 20 });
      expect(item?.status).toBe("check_first");
      expect(item?.copy.sentence).toContain("21+ guest");
    }
    // Bar tips are suppressed when children are present. The required warning must survive.
    const family = visit(at, "family", 60, { youngestAge: 8 }).item!;
    expect(family.status).toBe("check_first");
    expect(family.caveats).toContainEqual(expect.objectContaining({
      required: true, code: "ADMISSION_UNCONFIRMED", text: expect.stringContaining("21+ guest"),
    }));
    const before = visit("26T18:00", "family", 60, { youngestAge: 8 }).item!;
    expect(before.timing.closesAt).toBeNull();
    expect(before.reasons.some(r => r.code === "OPEN_LATE")).toBe(false);
    expect(before.caveats.some(r => r.text.includes("21+ from 7pm"))).toBe(true);
    expect(before.plan.find(s => s.kind === "wrap_up")).toMatchObject({
      at: "2026-12-27T00:00:00.000Z", text: "Wrap up by 7pm, when 21+ hours begin", isEstimate: false,
    });
    expect(visit("26T19:00", "date", 60, { youngestAge: 20 }).e.excludedBy).toBe("AGE_RESTRICTED");
  });

  it("checks the Wednesday lane split and keeps an hourly pool rate separate from a guaranteed spend", () => {
    expect(visit("30T22:00", "date", 28.99).e.excludedBy).toBe("OVER_BUDGET");
    expect(visit("30T22:00", "date", 29).item?.price).toMatchObject({ per: "person", minCents: 2900, maxCents: 2900 });
    const friends = visit("30T22:00", "friends", 20, { venue: pool });
    expect(friends.item?.copy.sentence).toContain("Rotate partners");
    expect(friends.e.unresolved).toContain("PRICE_UNKNOWN");
    for (const venue of [gutter, pool]) {
      expect(visit("30T22:00", "family", 50, { venue }).e.excludedBy).toBe("AGE_RESTRICTED");
      expect(visit("30T22:00", "friends", "free", { venue }).e.excludedBy).toBe("NOT_FREE");
    }
  });

  it("does not inherit overnight access from Christmas or advertise a midnight close", () => {
    for (const venue of [gutter, pool]) {
      for (const at of ["24T00:05", "24T22:00", "25T22:00", "26T01:00"]) {
        expect(visit(at, "friends", 30, { venue }).item).toBeNull();
      }
      const eve = visit("23T23:00", "friends", 30, { venue }).item!;
      expect(eve.timing.finishBy).toBe("2026-12-24T05:00:00.000Z");
      expect(eve.timing.closesAt).toBeNull();
      expect(visit("26T22:00", "friends", 30, { venue }).item).not.toBeNull();
      expect(visit("27T01:00", "friends", 30, { venue }).item).not.toBeNull();
    }
    expect(visit("27T01:00", "friends", 30, { venue: pool }).item?.copy.sentence).toContain("$35 Fri–Sat 9pm–close");
  });
});

describe("the last night covered by a guide", () => {
  it("requires the full minimum visit before expiry, including travel and check-in", () => {
    for (const venue of [gutter, GUIDE.find((v) => v.key === "sour_mouse")!]) {
      for (const start of ["30T23:40", "30T23:58"]) {
        const { e, item } = visit(start, "friends", 20, { venue });
        expect(e.excludedBy).toBe("GUIDE_EXPIRED");
        expect(item).toBeNull();
      }
    }
  });

  it("keeps a shorter usable visit without inventing a midnight closure or quoting tomorrow's hours", () => {
    const { e, item } = visit("30T23:10", "alone", 60);
    expect(item!.timing.finishBy).toBe("2026-12-31T05:00:00.000Z");
    expect(item!.timing.closesAt).toBeNull();
    expect(e.timing!.arrivalExpiresAt).toEqual(new Date("2026-12-31T04:30:00.001Z"));
    expect(e.unresolved).toContain("PRICE_UNKNOWN");
    expect(e.reasons).not.toContain("OPEN_LATE");
    expect(e.reasons).not.toContain("CLOSES_SOON");
    expect(item!.plan.find((s) => s.kind === "wrap_up")?.text).not.toMatch(/closes|back in time/);
    expect(visit("29T23:10", "alone", 60).item!.timing.closesAt).not.toBeNull();
  });
});

describe("one walk-in game with rental shoes at Bowlero White Plains", () => {
  const venue = GUIDE.find((v) => v.key === "bowlero_white_plains")!;
  const bowl = (at: string, budget: number, conflict = false) => visit(at, "friends", budget, { venue, conflict });

  it("allows holiday matinees and keeps Christmas morning and New Year’s Eve out", () => {
    for (const day of [21, 22, 23, 24, 28, 29, 30]) {
      expect(bowl(day + "T11:30", 25).item?.price).toMatchObject({ minCents: 2298, maxCents: 2298, per: "person" });
    }
    expect(bowl("25T11:00", 25).item).toBeNull();
    expect(bowl("26T00:10", 25).item).toBeNull();
    expect(bowl("25T14:00", 25).item?.price.minCents).toBe(2298);
    expect(bowl("25T14:00", 25).item?.timing.closesAt).toBe("2026-12-26T05:00:00.000Z");
    expect(guideFacts(venue, venue.key, "replay", new Date("2026-12-31T05:00:00Z"))).toEqual([]);
  });

  it("uses the same posted rate at every start and excludes budgets below it", () => {
    for (const at of ["25T14:00", "25T18:05", "26T12:30", "26T15:40", "26T18:30", "27T17:40", "27T18:05"]) {
      expect(bowl(at, 22.97).e.excludedBy, at).toBe("OVER_BUDGET");
      const item = bowl(at, 25).item;
      expect(item, at).toMatchObject({ status: "check_first", price: { minCents: 2298, maxCents: 2298, per: "person", evidence: "estimate" } });
      expect(item?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
      expect(item?.copy.sentence, at).toContain("confirm the rate and lane wait");
    }
    expect(bowl("26T18:30", 20, true).e.unresolved).toContain("PRICE_UNKNOWN");
  });

  it("keeps the engine’s feasible start time range for venues with changing walk-in rates", () => {
    const changingRates = {
      ...venue,
      price: { unknown: true as const, gameRates: Array.from({ length: 7 }, () => ({
        cents: 1998, change: { hour: 16, cents: 2298 },
      })) },
    };
    const crossing = visit("26T15:40", "friends", 20, { venue: changingRates });
    expect(crossing.item?.price).toMatchObject({ minCents: 1998, maxCents: 2298 });
    expect(crossing.e.unresolved).toContain("PRICE_UNKNOWN");
    expect(crossing.e.reasons).not.toContain("FITS_BUDGET");
    expect(visit("26T15:55", "friends", 20, { venue: changingRates }).e.excludedBy).toBe("OVER_BUDGET");
    expect(visit("26T15:55", "friends", 25, { venue: changingRates }).item?.price).toMatchObject({ evidence: "published" });
  });
});
