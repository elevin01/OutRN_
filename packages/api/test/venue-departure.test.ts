import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { evaluateAll, type Candidate, type CategoryPolicy, type FactView, type RequestContext } from "@outrn/engine";
import { toItem } from "../src/map/item.js";

const now = new Date("2026-12-18T16:00:00-05:00");
const at = (minutes: number) => new Date(+now + minutes * 60_000);
const origin = { lat: 40.936, lon: -73.878 };
const timezone = "America/New_York";
const published = (value: unknown): FactView => ({ value, confidence: 0.9, evidenceClass: "published", independentSources: 1, validUntil: null });
const policy: CategoryPolicy = { category: "cafe", minUsefulMinutes: 15, admissionBufferMinutes: 5,
  kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "food" };

function venue(hours: string | null = "Mo-Su 09:00-16:40"): Candidate {
  return {
    kind: "venue", id: "stop", venueId: "stop", name: "A useful stop", category: "cafe",
    point: { lat: 40.939, lon: -73.878 }, timezone, boost: 0, excluded: false, hasLandmarkId: false,
    facts: { admission: published({ requirement: "walk_in" }), price: published({ currency: "USD", free: true }),
      ...(hours === null ? {} : { opening_hours: published({ osm: hours }) }) },
  };
}

function run(c: Candidate, instant = now, context: Partial<RequestContext> = {}, rules: Partial<CategoryPolicy> = {}) {
  const ctx: RequestContext = { now: instant, origin, timezone, endAt: at(180), mode: "walk", ...context };
  const evaluation = evaluateAll([c], ctx, new Map([[c.category, { ...policy, category: c.category, ...rules }]]))[0]!;
  return { evaluation, card: evaluation.class === "ineligible" ? null : RecommendationItem.parse(toItem(evaluation, ctx)) };
}

function boundary(c: Candidate, lastArrival: Date, context: Partial<RequestContext> = {}, rules: Partial<CategoryPolicy> = {}) {
  const first = run(c, now, context, rules);
  expect(first.card).not.toBeNull();
  const t = first.evaluation.timing!;
  const duration = +t.arrival - +t.departAt;
  const lastDeparture = +lastArrival - duration;
  const checkInOffset = +t.arrival - Date.parse(first.card!.timing.arriveAt);
  expect(first.card!.arrivalExpiresAt).toBe(new Date(+lastArrival - checkInOffset + 1).toISOString());
  expect(first.card!.departureExpiresAt).toBe(new Date(lastDeparture + 1).toISOString());
  expect(first.card!.event).toBeNull();
  expect(run(c, new Date(lastDeparture), context, rules).card).not.toBeNull();
  expect(run(c, new Date(lastDeparture + 1), context, rules).card).toBeNull();
  return first;
}

describe("the last useful departure for a venue", () => {
  it("expires before closing and rejects the first millisecond with too little useful time", () => {
    const c = venue();
    const { card } = boundary(c, at(25));
    expect(card!.status).toBe("ready");
    expect(card!.timing.closesAt).toBe(at(40).toISOString());
  });

  it("retains admission lead time and the later departure for a venue that has not opened", () => {
    const c = venue("Mo-Su 16:15-16:45");
    c.facts.entry_rules = published({ leadMinutes: 10 });
    const { evaluation, card } = boundary(c, at(30));
    const t = evaluation.timing!;
    expect(+t.departAt).toBeGreaterThan(+now);
    expect(+t.arrival - +t.departAt).toBe((t.travel.minutes + 10) * 60_000);
    // The public arrive step can be check-in, before the internal visit start.
    expect(Date.parse(card!.timing.arriveAt)).toBeLessThan(+t.arrival);
  });

  it("keeps a published last entry and kitchen last orders inclusive at equality", () => {
    const c = venue("Mo-Su 09:00-17:00");
    c.facts.last_entry_offset = published({ minutes: 40 });
    boundary(c, at(20));
    const meal = venue("Mo-Su 09:00-18:00");
    meal.category = "restaurant";
    meal.facts.kitchen_hours = published({ osm: "Mo-Su 09:00-16:45" });
    boundary(meal, at(30));
  });

  it("requires arrival for check-in before the latest session start", () => {
    const c = venue("Mo-Su 09:00-20:00");
    c.category = "activity";
    c.facts.entry_rules = published({ leadMinutes: 20 });
    const { card } = boundary(c, at(180), { endAt: at(240) }, { minUsefulMinutes: 60 });
    // Last session begins at 7pm; its visitor must check in by 6:40pm.
    expect(card!.arrivalExpiresAt).toBe(new Date(+at(160) + 1).toISOString());
  });

  it("expires an estimated entry claim at its transition but keeps a new Check first plan", () => {
    const c = venue("Mo-Su 09:00-17:00");
    const rules = { lastEntryDefaultMinutes: 40 };
    const first = run(c, now, {}, rules);
    const expires = Date.parse(first.card!.departureExpiresAt!);
    const atCutoff = run(c, new Date(expires - 1), {}, rules);
    expect(atCutoff.card!.status).toBe("ready");
    const after = run(c, new Date(expires), {}, rules);
    expect(after.card!.status).toBe("check_first");
    expect(after.card!.caveats.some((c) => c.code === "LATE_ENTRY_UNCERTAIN")).toBe(true);
    expect(Date.parse(after.card!.departureExpiresAt!)).toBeGreaterThan(expires);
  });

  it("uses the original window even with unknown, malformed or all-day hours", () => {
    for (const hours of [null, "not a schedule", "24/7"]) boundary(venue(hours), at(25), { endAt: at(40) });
  });

  it("honors return travel, permanent closure and the parking buffer", () => {
    const c = venue("24/7");
    const context = { backBy: at(60), mode: "drive" as const, parkingBufferMinutes: 8 };
    const first = run(c, now, context);
    const t = first.evaluation.timing!;
    expect(t.returnTravel).not.toBeNull();
    expect(t.parkingMinutes).toBe(8);
    boundary(c, new Date(+t.latestFinish - 15 * 60_000), context);
    c.facts.scheduled_closure = published({ at: at(40).toISOString() });
    boundary(c, at(25));
  });

  it("uses dusk without turning estimated park hours into a published close", () => {
    const park = venue(null);
    park.category = "park";
    const { card, evaluation } = run(park);
    const t = evaluation.timing!;
    const lastArrival = new Date(+t.closesAt! - 15 * 60_000);
    expect(card!.arrivalExpiresAt).toBe(new Date(+lastArrival + 1).toISOString());
    expect(card!.timing.closesAt).toBeNull();
    expect(card!.reasons.some((r) => r.code === "DAWN_TO_DUSK")).toBe(true);
    const expiry = Date.parse(card!.departureExpiresAt!);
    expect(run(park, new Date(expiry - 1)).card!.reasons.some((r) => r.code === "DAWN_TO_DUSK")).toBe(true);
    // Dusk is an estimate: a fresh evaluation may offer a different plan, but
    // the original daylight visit no longer fits.
    const refreshed = run(park, new Date(expiry)).card!;
    expect(refreshed.status).toBe("check_first");
    expect(refreshed.caveats.some((r) => r.code === "HOURS_UNKNOWN")).toBe(true);
    expect(refreshed.reasons.some((r) => r.code === "DAWN_TO_DUSK")).toBe(false);
  });
});

describe("holding a venue card across a traffic change", () => {
  const c = { ...venue("24/7"), point: { lat: 40.978, lon: origin.lon } };
  const drive = { mode: "drive" as const, parkingBufferMinutes: 7 };
  const before = at(-2); // 3:58 pm local

  it("matches a fresh rush-hour cutoff without moving check-in or losing the last millisecond", () => {
    const stop = { ...c, facts: { ...c.facts, entry_rules: published({ leadMinutes: 10 }) } };
    const trip = { ...drive, endAt: at(56) };
    const cached = run(stop, before, trip).card!;
    const fresh = run(stop, now, trip).card!;
    expect(fresh.timing.travel.minutes).toBeGreaterThan(cached.timing.travel.minutes);
    expect(cached.arrivalExpiresAt).toBe(fresh.arrivalExpiresAt);
    expect(cached.departureExpiresAt).toBe(fresh.departureExpiresAt);
    const expiry = Date.parse(cached.departureExpiresAt!);
    expect(run(stop, new Date(expiry - 1), trip).card).not.toBeNull();
    expect(run(stop, new Date(expiry), trip).card).toBeNull();
  });

  it("refreshes exactly at 4 if the slower drive no longer fits the time or travel cap", () => {
    const minutes = run(c, before, drive).card!.timing.travel.minutes;
    for (const trip of [{ ...drive, maxTravelMinutes: minutes }, { ...drive, endAt: at(minutes + 20) }]) {
      expect(run(c, before, trip).card!.departureExpiresAt).toBe(now.toISOString());
      expect(run(c, new Date(+now - 1), trip).card).not.toBeNull();
      expect(run(c, now, trip).card).toBeNull();
    }
  });

  it("retains an earlier cap even if traffic will ease again by the original deadline", () => {
    const minutes = run(c, before, drive).card!.timing.travel.minutes;
    const trip = { ...drive, maxTravelMinutes: minutes, endAt: at(300) };
    expect(run(c, before, trip).card!.departureExpiresAt).toBe(now.toISOString());
    expect(run(c, at(240), trip).card).not.toBeNull();
  });

  it("allows for the slower trip when the suggested departure itself is after four", () => {
    const stop = { ...c, facts: { ...c.facts, opening_hours: published({ osm: "Mo-Su 16:40-18:00" }) } };
    const cached = run(stop, before, drive).evaluation.timing!;
    const fresh = run(stop, now, drive).evaluation.timing!;
    expect(cached.arrival).toEqual(at(40));
    expect(cached.departAt).toEqual(fresh.departAt);
    expect(cached.travel).toEqual(fresh.travel);
  });
});
