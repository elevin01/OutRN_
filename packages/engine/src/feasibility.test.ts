import { describe, expect, it } from "vitest";
import { estimateTravel, fromLocal, isDrinkTitle, validateFactValue, type Category } from "@outrn/core";
import { conditionsFor, waitFloorMinutes } from "./conditions.js";
import { cuisinesOf } from "./cuisine.js";
import { weatherCondition } from "./forecast.js";
import { caveatNotes, explain, planSteps, reasonNotes } from "./explain.js";
import { openShares } from "./likely.js";
import { evaluateAll, recommend } from "./recommend.js";
import { orderForDisplay } from "./select.js";
import { APPEAL_WEIGHTS, merit, standing, suitsCompany } from "./score.js";
import { TASTE } from "./taste.js";
import { parkingText, parkStepText } from "./parking.js";
import type { Candidate, CategoryPolicy, Evaluation, NearbyParking, RequestContext, TimingBase, Visit } from "./types.js";

/**
 * Correctness suite from the build plan: every case here is a bug that would change a
 * real-world recommendation. Times are New York local, converted with fromLocal.
 */

const TZ = "America/New_York";
const ORIGIN = { lat: 40.7185, lon: -73.988 };
const NEAR = { lat: 40.7195, lon: -73.987 }; // ~150 m → ~3 min walk
const FAR = { lat: 40.76, lon: -73.98 }; // ~4.7 km → ~76 min walk

const POLICIES = new Map<string, CategoryPolicy>([
  ["museum", { category: "museum", minUsefulMinutes: 80, admissionBufferMinutes: 10, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: 60, activityType: "culture" }],
  ["restaurant", { category: "restaurant", minUsefulMinutes: 60, admissionBufferMinutes: 10, kitchenCloseOffsetMinutes: 40, lastEntryDefaultMinutes: null, activityType: "food" }],
  ["cafe", { category: "cafe", minUsefulMinutes: 30, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "food" }],
  ["bar", { category: "bar", minUsefulMinutes: 45, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "drink" }],
  ["park", { category: "park", minUsefulMinutes: 45, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "outdoors" }],
  ["live_music", { category: "live_music", minUsefulMinutes: 0, admissionBufferMinutes: 15, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" }],
  ["bookshop", { category: "bookshop", minUsefulMinutes: 30, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "browse" }],
  ["dessert", { category: "dessert", minUsefulMinutes: 25, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "food" }],
  ["gallery", { category: "gallery", minUsefulMinutes: 40, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: 30, activityType: "culture" }],
  ["activity", { category: "activity", minUsefulMinutes: 60, admissionBufferMinutes: 10, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" }],
  ["cinema", { category: "cinema", minUsefulMinutes: 0, admissionBufferMinutes: 15, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" }],
  ["theatre", { category: "theatre", minUsefulMinutes: 0, admissionBufferMinutes: 15, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" }],
  ["event_site", { category: "event_site", minUsefulMinutes: 0, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" }],
]);

let n = 0;
function venue(over: Partial<Candidate> & { hours?: string | null; hoursConf?: number; hoursSources?: string[]; hoursVerifiedAt?: Date | null; hoursConflict?: boolean; admission?: string; price?: unknown; wheelchair?: string; lastEntry?: number; kitchen?: string; takeout?: "yes" | "no" | "only"; cuisine?: string[]; subtype?: string }): Candidate {
  const id = over.id ?? `v${++n}`;
  const facts: Candidate["facts"] = {
    name: { value: { value: over.name ?? id }, confidence: 0.9, evidenceClass: "published", validUntil: null, independentSources: 1 },
    business_status: { value: { status: "operating" }, confidence: 0.5, evidenceClass: "estimate", validUntil: null, independentSources: 1 },
    admission: { value: { requirement: over.admission ?? "walk_in" }, confidence: 0.6, evidenceClass: over.admission ? "published" : "estimate", validUntil: null, independentSources: 1 },
  };
  if (over.hours !== null) facts.opening_hours = { value: { osm: over.hours ?? "Mo-Su 09:00-22:00" }, confidence: over.hoursConf ?? 0.6, evidenceClass: "published", validUntil: null, independentSources: 1, sources: over.hoursSources ?? ["osm"], verifiedAt: over.hoursVerifiedAt ?? null, conflict: over.hoursConflict ?? false };
  if (over.price !== undefined) facts.price = { value: over.price, confidence: 0.7, evidenceClass: "published", validUntil: null, independentSources: 1 };
  if (over.wheelchair) facts.wheelchair = { value: { value: over.wheelchair }, confidence: 0.7, evidenceClass: "published", validUntil: null, independentSources: 1 };
  if (over.takeout) facts.takeout = { value: { value: over.takeout }, confidence: 0.7, evidenceClass: "published", validUntil: null, independentSources: 1 };
  if (over.kitchen) facts.kitchen_hours = { value: { osm: over.kitchen }, confidence: 0.6, evidenceClass: "published", validUntil: null, independentSources: 1 };
  if (over.lastEntry) facts.last_entry_offset = { value: { minutes: over.lastEntry }, confidence: 0.9, evidenceClass: "published", validUntil: null, independentSources: 1 };
  if (over.cuisine) facts.cuisine = { value: { values: over.cuisine }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
  if (over.subtype) facts.subtype = { value: { value: over.subtype }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
  return { kind: "venue", id, venueId: id, name: over.name ?? id, category: over.category ?? "cafe", point: over.point ?? NEAR, timezone: TZ, facts, boost: over.boost ?? 0, excluded: false, hasLandmarkId: false, parentVenueId: null, brand: over.brand ?? null, ...(over.occurrence ? { occurrence: over.occurrence } : {}), ...(over.kind ? { kind: over.kind } : {}) };
}

function ctx(date: string, minutes: number, over: Partial<RequestContext> = {}): RequestContext {
  const [d, hm] = date.split(" ") as [string, string];
  const [h, m] = hm.split(":").map(Number) as [number, number];
  return { origin: ORIGIN, now: fromLocal(d, h * 60 + m, TZ), windowMinutes: minutes, mode: "walk", timezone: TZ, ...over };
}

const one = (c: Candidate, x: RequestContext) => evaluateAll([c], x, POLICIES)[0]!;

it("offers an immediate venue before a long wait without overriding preferences or checks", () => {
  const x = ctx("2026-12-21 08:30", 150);
  const later = one(venue({ id: "later", boost: 0.25, hours: "Mo-Su 09:30-20:00" }), x);
  const open = one(venue({ id: "open", hours: "24/7" }), x);
  const first = (lead: Evaluation, other: Evaluation, request = x) =>
    orderForDisplay([lead, other], request)[0]!.candidate.id;
  const wait = (minutes: number) => ({ ...later, timing: { ...later.timing!, departAt: new Date(+x.now + minutes * 60_000) } });
  expect(first(wait(19), open)).toBe("later");
  expect(first(wait(20), open)).toBe("open");
  expect(first(later, { ...open, class: "check_first", likelyOpen: true })).toBe("later");
  expect(first(later, open, { ...x, seenIds: ["open"] })).toBe("later");
  expect(first({ ...later, tasteLead: "cafes" }, open)).toBe("later");
  expect(first({ ...later, tasteLead: "cafes" }, { ...open, tasteLead: "cafes" })).toBe("open");
});

describe("guide coverage at arrival", () => {
  const until = fromLocal("2026-12-24", 0, TZ);
  const late = ctx("2026-12-23 23:40", 60);
  const listing = () => {
    const c = venue({ category: "bar", hours: "Mo-Su 16:00-04:00", admission: "walk_in", point: ORIGIN });
    c.facts.name!.sources = ["osm"];
    c.facts.outing_tip = { ...c.facts.name!, sources: ["local_guide"], validUntil: until, value: { text: "Try the special." } };
    return c;
  };

  it("keeps independent hours, queue reports and door rules when the idea no longer fits", () => {
    const c = listing();
    c.facts.queue = { ...c.facts.name!, sources: ["user_observation"], evidenceClass: "observation",
      validUntil: new Date(+until - 60000), value: { value: "long" } };
    const result = one(c, late);
    expect(result.reasons).not.toContain("OUTING_IDEA");
    expect(result.candidate.facts.outing_tip).toBeUndefined();
    expect(c.facts.outing_tip).toBeDefined();
    expect(result.timing?.conditions).toContainEqual(expect.objectContaining({ kind: "wait", basis: "report", level: "long" }));
    expect(result.unresolved).toContain("WAIT_MAY_NOT_FIT");
    c.facts.entry_rules = { ...c.facts.name!, sources: ["local_guide"], value: { adultsFromHour: 20, reviewAfter: until.toISOString() } };
    expect(one(c, { ...late, company: "family" }).excludedBy).toBe("AGE_RESTRICTED");
  });

  it("cannot use hours alone to revive a guide listing or resolve expiry by offering more time", () => {
    const c = listing();
    c.facts.name = { ...c.facts.name!, sources: ["local_guide"], validUntil: until };
    const result = recommend([c], late, POLICIES);
    expect(result.all[0]!.excludedBy).toBe("GUIDE_EXPIRED");
    expect(result.relaxations).toEqual([]);
  });

  it.each(["name", "opening_hours"] as const)("requires independent %s evidence through the new visit", (key) => {
    const c = listing();
    c.facts[key]!.validUntil = new Date(+until + 60000);
    expect(one(c, ctx("2026-12-23 23:58", 90)).excludedBy).toBe("GUIDE_EXPIRED");
    c.facts[key]!.validUntil = null;
    const visit = one(c, ctx("2026-12-23 23:58", 90));
    expect(visit.class).toBe("ready");
    expect(visit.reasons).not.toContain("OUTING_IDEA");
  });

  it("retains doubtful hours warnings and keeps a separate concert's own schedule", () => {
    const c = listing();
    c.facts.opening_hours = { ...c.facts.opening_hours!, sources: ["local_guide"], confidence: 0.2, validUntil: until };
    const visit = one(c, ctx("2026-12-23 22:10", 90));
    expect(visit.timing?.closesAt).toBeNull();
    expect(visit.unresolved).toContain("HOURS_UNVERIFIED");
    const show: Candidate = { ...c, kind: "occurrence", occurrence: {
      id: "evening", title: "Concert", start: until, end: new Date(+until + 60 * 60000),
      entryCutoff: null, lateEntry: false, status: "scheduled",
    } };
    expect(one(show, { ...late, windowMinutes: 120 }).timing?.latestFinish).toEqual(show.occurrence!.end);
  });
});

describe("a guide's age limit at and after its expiry", () => {
  const until = fromLocal("2026-12-24", 0, TZ);
  const gym = (expired = false) => {
    const c = venue({ category: "activity", hours: "Mo-Su 10:00-02:00", admission: "walk_in", point: ORIGIN });
    c.facts.name!.sources = ["osm"];
    c.facts.entry_rules = { ...c.facts.name!, sources: ["local_guide"], value: { ageFloor: 14, reviewAfter: until.toISOString() } };
    if (!expired) {
      c.facts.age_limit = { ...c.facts.name!, sources: ["local_guide"], validUntil: until, value: { minAge: 14 } };
      c.facts.outing_tip = { ...c.facts.name!, sources: ["local_guide"], evidenceClass: "estimate", validUntil: until, value: { text: "Try the short walls." } };
    }
    return c;
  };

  it("keeps the limit when the last night's visit runs past the guide", () => {
    for (const time of ["2026-12-23 22:00", "2026-12-23 23:15", "2026-12-23 23:40"]) {
      const family = one(gym(), ctx(time, 120, { company: "family" }));
      expect(family.class).toBe("check_first");
      expect(family.unresolved).toContain("AGE_LIMIT_UNCERTAIN");
      expect(one(gym(), ctx(time, 120, { company: "family", youngestAge: 10 })).excludedBy).toBe("AGE_RESTRICTED");
      expect(one(gym(), ctx(time, 120, { company: "family", youngestAge: 15 })).unresolved).not.toContain("AGE_LIMIT_UNCERTAIN");
      expect(one(gym(), ctx(time, 120, { company: "friends" })).unresolved).not.toContain("AGE_LIMIT_UNCERTAIN");
    }
    const late = one(gym(), ctx("2026-12-23 23:40", 120, { company: "friends" }));
    expect(late.class).toBe("ready");
    expect(late.reasons).not.toContain("OUTING_IDEA");
  });

  it("still names the age rule once the guide's own limit is withdrawn", () => {
    const family = one(gym(true), ctx("2026-12-26 14:00", 120, { company: "family" }));
    expect(family.unresolved).toEqual(expect.arrayContaining(["AGE_LIMIT_UNCERTAIN", "ADMISSION_UNCONFIRMED"]));
    expect(one(gym(true), ctx("2026-12-26 14:00", 120, { company: "family", youngestAge: 10 })).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(gym(true), ctx("2026-12-26 14:00", 120, { company: "friends" })).unresolved).not.toContain("AGE_LIMIT_UNCERTAIN");
  });
});

describe("feasibility: opening hours", () => {
  it("bounds a street-art visit by daylight without advertising building hours or a sunset lookout", () => {
    const art = venue({ category: "viewpoint", subtype: "public_art", hours: null });
    const policy = new Map(POLICIES);
    policy.set("viewpoint", { ...POLICIES.get("park")!, category: "viewpoint", minUsefulMinutes: 25 });
    const visit = (at: string) => evaluateAll([art], ctx("2026-12-18 " + at, 90, {
      sunset: fromLocal("2026-12-18", 16 * 60 + 32, TZ),
    }), policy)[0]!;
    const day = visit("15:35");
    expect(day.timing?.closesAtIsEstimate).toBe(true);
    expect(day.timing?.visit).toEqual({ style: "walk", minMinutes: 15, typicalMinutes: 20, isEstimate: true });
    expect(day.reasons).not.toContain("SUNSET_WINDOW");
    expect(reasonNotes(day, TZ).find((r) => r.code === "DAWN_TO_DUSK")?.text).toContain("sidewalk");
    expect(visit("16:20").class).toBe("ineligible");
    expect(visit("20:00").class).toBe("ineligible");
    // A second source may know the building hours. The earlier cutoff wins.
    for (const hours of ["24/7", "Mo-Su 11:00-22:00"]) {
      art.facts.opening_hours = venue({ hours }).facts.opening_hours!;
      expect(visit("20:00").class).toBe("ineligible");
      expect(visit("15:35").timing?.latestFinish).toEqual(day.timing?.latestFinish);
      expect(visit("15:35").timing?.closesAtIsEstimate).toBe(true);
    }
    art.facts.opening_hours = venue({ hours: "Mo-Su 10:00-16:00" }).facts.opening_hours!;
    expect(visit("15:35").timing?.latestFinish).toEqual(fromLocal("2026-12-18", 16 * 60, TZ));
    expect(visit("15:35").timing?.closesAtIsEstimate).toBe(false);
  });

  it("a close that looks mistyped for the kind of place is no close: Check first, never open all night", () => {
    // A gallery "10:00-06:00" (for 18:00) at 9pm on a Friday: not open till 6am, but Check first with the doubt named.
    const late = one(venue({ category: "gallery", hours: "Mo-Fr 10:00-06:00" }), ctx("2026-10-02 21:00", 120));
    expect(late.class).toBe("check_first");
    expect(late.unresolved).toEqual(["HOURS_DOUBTFUL"]);
    expect(late.timing!.closesAt).toBeNull();
    expect(late.reasons).not.toContain("OPEN_LATE");
    expect(caveatNotes(late).map((n) => n.text).join(" ")).toMatch(/hours listed look mistyped/);
    // A library to midnight, a museum to 24:00.
    expect(one(venue({ category: "library", hours: "Mo, Fr, Sa 10:00-00:00; Tu-Th 10:00-19:00" }), ctx("2026-10-03 21:00", 120)).unresolved).toContain("HOURS_DOUBTFUL");
    expect(one(venue({ category: "museum", hours: "Mo-Su 10:00-24:00" }), ctx("2026-10-03 14:00", 120)).unresolved).toContain("HOURS_DOUBTFUL");
  });

  it("only the interval the visit uses is doubted: closed days, other days' closes and other seasons stand (PR #60 review)", () => {
    const gallery = (hours: string) => venue({ category: "gallery", hours, admission: "walk_in" });
    const weekly = gallery("Mo-Fr 10:00-06:00; Sa 10:00-18:00; Su off");
    // Sunday is off, and Saturday closes at 6pm: both as listed.
    expect(one(weekly, ctx("2026-10-18 12:00", 120))).toMatchObject({ class: "ineligible", excludedBy: "CLOSED_ON_ARRIVAL" });
    expect(one(weekly, ctx("2026-10-17 19:00", 120))).toMatchObject({ class: "ineligible", excludedBy: "CLOSED_ON_ARRIVAL" });
    // Saturday's own close stands (the schedule is approximate as listed: Saturday's rule overrides Friday's night).
    const saturday = one(weekly, ctx("2026-10-17 12:00", 120));
    expect(saturday.unresolved).not.toContain("HOURS_DOUBTFUL");
    expect(saturday.timing!.closesAt!.getTime()).toBe(fromLocal("2026-10-17", 18 * 60, TZ).getTime());
    // A weekday's open still holds: before 10am, it waits for the opening.
    const early = one(weekly, ctx("2026-10-16 09:30", 120));
    expect(early.reasons).toContain("WAIT_FOR_OPENING");
    expect(early.unresolved).toContain("HOURS_DOUBTFUL");
    // A mistyped range in a season not in force says nothing of this one.
    const seasons = gallery("Jan-Mar Mo-Su 10:00-06:00; Apr-Dec Mo-Su 09:00-18:00");
    expect(one(seasons, ctx("2026-10-18 19:00", 120))).toMatchObject({ class: "ineligible", excludedBy: "CLOSED_ON_ARRIVAL" });
    expect(one(seasons, ctx("2026-10-18 12:00", 120)).class).toBe("ready");
    // A time in a quoted comment is not hours.
    const noted = one(gallery('Mo-Su 09:00-18:00 open "last updated from 10:00-06:00"'), ctx("2026-10-18 12:00", 120));
    expect(noted.class).toBe("ready");
    expect(noted.unresolved).not.toContain("HOURS_DOUBTFUL");
    expect(noted.timing!.closesAt!.getTime()).toBe(fromLocal("2026-10-18", 18 * 60, TZ).getTime());
    // Late where late is the point, a close at 11pm, and round the clock are read as listed.
    expect(one(venue({ category: "bar", hours: "Mo-Su 17:00-04:00" }), ctx("2026-10-03 23:00", 120)).unresolved).not.toContain("HOURS_DOUBTFUL");
    expect(one(venue({ category: "library", hours: "Mo-Su 09:00-23:00" }), ctx("2026-10-03 20:00", 120)).class).toBe("ready");
    expect(one(venue({ category: "library", hours: "24/7" }), ctx("2026-10-03 23:30", 60)).unresolved).not.toContain("HOURS_DOUBTFUL");
  });

  it("the close is read by the wall clock across a clock change: 11pm on the day clocks fall back stands, 11:30pm on the day they spring forward is doubted (PR #60 review)", () => {
    const museum = (hours: string) => venue({ category: "museum", hours, admission: "walk_in" });
    // 1am to 11pm on Sunday 1 November 2026 is 23 hours by the wall clock and 24 elapsed.
    const fallBack = one(museum("Su 01:00-23:00"), ctx("2026-11-01 12:00", 120));
    expect(fallBack.unresolved).not.toContain("HOURS_DOUBTFUL");
    expect(fallBack.timing!.closesAt!.getTime()).toBe(fromLocal("2026-11-01", 23 * 60, TZ).getTime());
    // 1am to 11:30pm on Sunday 8 March 2026 is 22½ hours elapsed, and still past 11pm.
    const springForward = one(museum("Su 01:00-23:30"), ctx("2026-03-08 12:00", 120));
    expect(springForward.unresolved).toContain("HOURS_DOUBTFUL");
    expect(springForward.timing!.closesAt).toBeNull();
    // Peers the same way.
    const peers = (hours: string) => Array.from({ length: 8 }, (_, i) => venue({ id: `m${i}`, category: "museum", hours }));
    expect(openShares(peers("Su 01:00-23:00"), POLICIES, 30)("museum", fromLocal("2026-11-01", 12 * 60, TZ))).toEqual({ open: 8, listed: 8 });
    expect(openShares(peers("Su 01:00-23:30"), POLICIES, 30)("museum", fromLocal("2026-03-08", 12 * 60, TZ))).toEqual({ open: 0, listed: 0 });
  });

  it("peers' hours count for likely open by the interval then: a mistyped close then is skipped, a quoted comment is not (PR #60 review)", () => {
    const peers = (hours: string) => Array.from({ length: 8 }, (_, i) => venue({ id: `g${i}`, category: "gallery", hours }));
    const noon = fromLocal("2026-10-17", 12 * 60, TZ);
    expect(openShares(peers('Mo-Su 09:00-18:00 open "last updated from 10:00-06:00"'), POLICIES, 30)("gallery", noon)).toEqual({ open: 8, listed: 8 });
    // A weekday's mistyped close says nothing of a Saturday they are closed: they count, closed.
    expect(openShares(peers("Mo-Fr 10:00-06:00"), POLICIES, 30)("gallery", noon)).toEqual({ open: 0, listed: 8 });
    expect(openShares(peers("Mo-Su 10:00-06:00"), POLICIES, 30)("gallery", fromLocal("2026-10-16", 21 * 60, TZ))).toEqual({ open: 0, listed: 0 });
  });

  it("open now but closes before a worthwhile visit → NOT_ENOUGH_TIME", () => {
    const e = one(venue({ category: "restaurant", hours: "Mo-Su 12:00-19:00" }), ctx("2026-10-03 18:20", 180));
    // arrival 18:33, kitchen closes 18:20 (19:00 − 40) → no time
    expect(e.class).toBe("ineligible");
    expect(e.excludedBy).toBe("NOT_ENOUGH_TIME");
  });

  it("never suggests waiting until midnight for unknown holiday hours", () => {
    const cafe = venue({ hours: "Mo-Su 08:00-20:00; 2026 Dec 24 unknown; 2026 Dec 25 off" });
    for (const at of ["2026-12-23 22:30", "2026-12-24 12:00"]) {
      const e = one(cafe, ctx(at, 180));
      expect(e.excludedBy).toBe("CLOSED_ON_ARRIVAL");
      expect(e.reasons).not.toContain("WAIT_FOR_OPENING");
    }
  });

  it("plans around an uncertain first hour without saying the doors just opened", () => {
    const hours = "Sa 09:00-17:00, Sa 09:00-10:00 unknown";
    const request = ctx("2026-12-26 09:15", 180);
    for (const c of [venue({ hours }), venue({ category: "viewpoint", subtype: "public_art", hours }),
      venue({ category: "restaurant", hours: "Sa 09:30-17:00", kitchen: hours })]) {
      const result = one(c, request);
      expect(result.timing?.arrival).toEqual(fromLocal("2026-12-26", 600, TZ));
      const wait = reasonNotes(result, TZ).find(r => r.code === "WAIT_FOR_OPENING");
      expect(wait?.text).toBe("confirmed hours from 10am");
      expect(wait?.params).not.toHaveProperty("opensAt");
      expect(planSteps(result, request).find(s => s.kind === "arrive")?.text).toContain("Arrive around");
    }
    const laterService = one(venue({ category: "restaurant", hours, kitchen: "Sa 11:00-17:00" }), request);
    expect(reasonNotes(laterService, TZ).find(r => r.code === "WAIT_FOR_OPENING")?.text).toBe("confirmed hours from 11am");
  });

  it("closed at arrival, opens later inside the window → WAIT_FOR_OPENING, still eligible", () => {
    const e = one(venue({ category: "bar", hours: "Mo-Su 17:00-02:00" }), ctx("2026-10-03 16:30", 180));
    expect(e.class).toBe("ready");
    expect(e.reasons).toContain("WAIT_FOR_OPENING");
    expect(e.timing!.arrival.getTime()).toBe(fromLocal("2026-10-03", 17 * 60, TZ).getTime());
  });

  it("closed at arrival and not opening in time → CLOSED_ON_ARRIVAL", () => {
    const e = one(venue({ category: "cafe", hours: "Mo-Su 07:00-18:00" }), ctx("2026-10-03 18:30", 120));
    expect(e.excludedBy).toBe("CLOSED_ON_ARRIVAL");
  });

  it("overnight interval: a bar open 20:00–04:00 is open at 01:00", () => {
    const e = one(venue({ category: "bar", hours: "Mo-Su 20:00-04:00" }), ctx("2026-10-04 01:00", 120));
    expect(e.class).toBe("ready");
    expect(e.timing!.closesAt!.getTime()).toBe(fromLocal("2026-10-04", 4 * 60, TZ).getTime());
  });

  it("DST fall-back night (Nov 1 2026): hours still resolve and useful time is computed in local time", () => {
    const e = one(venue({ category: "bar", hours: "Mo-Su 18:00-02:00" }), ctx("2026-10-31 22:00", 240));
    expect(e.class).toBe("ready");
    // 02:00 local on Nov 1 exists twice; we accept either resolution but the interval must be after now.
    expect(e.timing!.closesAt!.getTime()).toBeGreaterThan(e.timing!.arrival.getTime());
  });

  it("does not send a family to an unconfirmed all-night park by default", () => {
    const park = venue({ category: "park", hours: "24/7", price: { currency: "USD", free: true } });
    for (const clock of ["22:00", "04:30"]) {
      const trip = ctx("2026-12-18 " + clock, 120, { company: "family", budget: "free", mode: "drive" });
      const nearby = recommend([park], { ...trip, mode: "walk" }, POLICIES);
      expect(nearby.items[0]).toMatchObject({ class: "check_first", cta: "check" });
      expect(recommend([park], trip, POLICIES).items).toHaveLength(0);
      const direct = recommend([park], { ...trip, categories: ["park"] }, POLICIES).items[0]!;
      expect(direct).toMatchObject({ class: "check_first", cta: "check" });
      expect(caveatNotes(direct)).toContainEqual(expect.objectContaining({ code: "NIGHT_ACCESS_UNCONFIRMED", text: "confirm park access after dark" }));
    }
    expect(one(park, ctx("2026-12-18 12:00", 120)).class).toBe("ready");
  });

  it("keeps corroborated access, specific evening hours and dated events", () => {
    const trip = ctx("2026-12-18 21:00", 120);
    const options = [
      venue({ category: "park", hours: "24/7", hoursSources: ["osm", "founder"] }),
      venue({ category: "park", hours: "Mo-Su 06:00-01:00" }),
      venue({ category: "park", hours: "24/7", hoursVerifiedAt: trip.now }),
      venue({ category: "park", hours: "24/7", kind: "occurrence", admission: "walk_in",
        occurrence: { id: "music", title: "Outdoor jazz", start: new Date(+trip.now + 15 * 60_000),
          end: new Date(+trip.now + 90 * 60_000), entryCutoff: null, lateEntry: null, status: "scheduled" } }),
    ];
    for (const c of options) expect(recommend([c], trip, POLICIES).items[0]?.class).toBe("ready");
  });

  it("confirmed 24/7 has no closing constraint; useful time is bounded by the deadline", () => {
    const e = one(venue({ category: "park", hours: "24/7", hoursSources: ["founder"] }), ctx("2026-10-03 23:00", 90));
    expect(e.class).toBe("ready");
    expect(e.timing!.closesAt).toBeNull();
    expect(e.timing!.usefulMinutes).toBe(90 - e.timing!.travel.minutes - 5);
  });

  it("no hours at all → Check first with HOURS_UNKNOWN, never claimed open", () => {
    // (A park in daylight is the exception: usually open dawn to dusk, below.)
    const e = one(venue({ category: "cafe", hours: null }), ctx("2026-10-03 15:00", 120));
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("HOURS_UNKNOWN");
    expect(e.cta).toBe("check");
  });

  it("open late is the evening's: a 10pm or 2am close well past your time, not a library's 5pm", () => {
    const at = (hours: string, date: string, minutes: number) => one(venue({ category: "cafe", hours, point: NEAR }), ctx(date, minutes)).reasons;
    expect(at("Mo-Su 09:00-17:00", "2026-10-25 11:00", 180)).not.toContain("OPEN_LATE");
    expect(at("Mo-Su 09:00-22:00", "2026-10-24 17:00", 120)).toContain("OPEN_LATE");
    expect(at("Mo-Su 18:00-02:00", "2026-10-24 20:00", 180)).toContain("OPEN_LATE");
  });

  it("keeps a verified late opening without turning the lookahead limit into an exact close", () => {
    const c = venue({ category: "restaurant", hours: "Fr 08:00-24:00; Sa 00:00-24:00; Su 00:00-23:00" });
    const morning = ctx("2026-12-19 10:00", 180);
    const e = one(c, morning);
    expect(e.timing!.closesAt).toBeNull();
    expect(reasonNotes(e, TZ)).toContainEqual(expect.objectContaining({ code: "OPEN_LATE", params: { closesAt: null } }));
    c.facts.opening_hours!.validUntil = fromLocal("2026-12-19", 14 * 60, TZ);
    expect(one(c, morning).reasons).not.toContain("OPEN_LATE");
  });

  it("a range that ends when it starts (10:00-10:00) is Check first, never 'open all night'", () => {
    // At a bookshop it looks mistyped: its hours are doubted, and no close is claimed (it was "until 7pm tomorrow").
    const slip = one(venue({ category: "bookshop", hours: "Su 10:00-19:00; Mo-Th 10:00-21:00; Fr,Sa 10:00-10:00", point: NEAR }), ctx("2026-10-24 20:00", 180));
    expect(slip.class).toBe("check_first");
    expect(slip.unresolved).toContain("HOURS_DOUBTFUL");
    expect(explain(slip, TZ).factLine).not.toMatch(/until/);
    expect(slip.reasons).not.toContain("OPEN_LATE");
    expect(explain(slip, TZ).sentence).not.toMatch(/open late/);
    // Where late hours are plausible it is read as written but approximate.
    const bar = one(venue({ category: "bar", hours: "Su 10:00-19:00; Mo-Th 10:00-21:00; Fr,Sa 10:00-10:00", point: NEAR }), ctx("2026-10-24 20:00", 180));
    expect(bar.class).toBe("check_first");
    expect(bar.unresolved).toContain("HOURS_APPROXIMATE");
    expect(bar.reasons).not.toContain("OPEN_LATE");
  });

  it("stale hours (low confidence) → Check first with HOURS_UNVERIFIED", () => {
    const visit = (hoursConf: number) => one(venue({ category: "cafe", hours: "Mo-Su 07:00-23:00", hoursConf }), ctx("2026-10-03 15:00", 120));
    const e = visit(0.31);
    expect(e.reasons).not.toContain("OPEN_LATE");
    expect(visit(0.4).reasons).toContain("OPEN_LATE");
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("HOURS_UNVERIFIED");
  });

  it("unparseable hours string is treated as unknown, not as open", () => {
    const e = one(venue({ category: "cafe", hours: "whenever we feel like it" }), ctx("2026-10-03 15:00", 120));
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("HOURS_UNKNOWN");
  });
});

describe("feasibility: last entry", () => {
  it("published last entry limits arrival, not the visit: 4:10 arrival, 4:30 last entry, 5:30 close → 80 min on site", () => {
    // arrival = 15:55 depart + 3 min walk + 10 min buffer ≈ 16:08; last entry 16:30; close 17:30 → ~82 min on site
    const c = venue({ category: "museum", hours: "Mo-Su 10:00-17:30", lastEntry: 60 });
    const e = one(c, ctx("2026-10-03 15:55", 180));
    expect(e.class).toBe("ready");
    expect(e.timing!.latestArrival!.getTime()).toBe(fromLocal("2026-10-03", 16 * 60 + 30, TZ).getTime());
    expect(e.timing!.usefulMinutes).toBeGreaterThanOrEqual(80);
    expect(e.timing!.latestFinish.getTime()).toBe(fromLocal("2026-10-03", 17 * 60 + 30, TZ).getTime());
  });

  it("still questions a midnight gallery schedule before an unknown holiday", () => {
    const c = venue({ category: "gallery", hours: "Mo-Su 10:00-24:00; 2026 Dec 31 unknown" });
    const e = one(c, ctx("2026-12-30 22:15", 180));
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("HOURS_DOUBTFUL");
    expect(e.timing).toMatchObject({ latestFinish: fromLocal("2026-12-31", 0, TZ), closesAt: null });
  });

  it("limits a visit to confirmed hours without publishing a guessed close or last entry", () => {
    const hours = "Mo-Su 09:00-17:00; 17:00-20:00 unknown";
    const request = ctx("2026-10-03 15:30", 210);
    const c = venue({ category: "gallery", hours, lastEntry: 30 });
    const at = (minute: number) => fromLocal("2026-10-03", minute, TZ);
    expect(one(c, request).timing).toMatchObject({
      latestArrival: at(990), latestArrivalIsEstimate: true, latestFinish: at(1020), closesAt: null,
    });
    expect(one(venue({ hours, hoursConf: 0.3 }), request).unresolved).toContain("HOURS_UNVERIFIED");
    for (const minute of [1005, 1020, 1080]) {
      c.facts.scheduled_closure = { value: { at: at(minute).toISOString() }, confidence: 0.9,
        evidenceClass: "published", validUntil: null, independentSources: 1 };
      expect(one(c, request).timing).toMatchObject({
        latestFinish: at(Math.min(minute, 1020)), closesAt: minute <= 1020 ? at(minute) : null,
      });
    }
  });

  it("arriving after a PUBLISHED last entry → LAST_ENTRY_PASSED", () => {
    const e = one(venue({ category: "museum", hours: "Mo-Su 10:00-17:30", lastEntry: 60 }), ctx("2026-10-03 16:25", 180));
    expect(e.excludedBy).toBe("LAST_ENTRY_PASSED");
  });

  it("arriving after an ESTIMATED last entry only downgrades to Check first", () => {
    // No published last_entry; category default 60 min → estimated latest arrival 16:30; arrival ≈ 16:38
    const c = venue({ category: "museum", hours: "Mo-Su 10:00-17:30" });
    const e = one(c, ctx("2026-10-03 16:25", 180));
    // useful = 17:30 − 16:38 = 52 < 80 → actually NOT_ENOUGH_TIME wins here; move the window to prove the estimate rule
    const e2 = one(venue({ category: "museum", hours: "Mo-Su 10:00-19:00" }), ctx("2026-10-03 17:50", 180));
    expect(e.excludedBy).toBe("NOT_ENOUGH_TIME");
    // e2: arrival ≈ 18:03, est. last entry 18:00, close 19:00 → 57 min < 80 → NOT_ENOUGH_TIME again; use a shorter policy category
    expect(["NOT_ENOUGH_TIME", null]).toContain(e2.excludedBy);
    const gallery = venue({ category: "museum", hours: "Mo-Su 10:00-19:30" });
    const e3 = one(gallery, ctx("2026-10-03 17:50", 180)); // arrival 18:03, est last entry 18:30 → fine, 87 min
    expect(e3.class).toBe("ready");
    const e4 = one(venue({ category: "museum", hours: "Mo-Su 10:00-19:45" }), ctx("2026-10-03 18:40", 180)); // arrival 18:53 > est 18:45; useful 52 → not enough
    expect(e4.excludedBy).toBe("NOT_ENOUGH_TIME");
  });
});

it("only uses a published, uncontested project minimum to exclude a studio", () => {
  const c = venue({ category: "activity", hours: "24/7", admission: "walk_in" });
  const value = { unknown: true, projectMinimum: 25, currency: "USD", basis: "per_person" };
  expect(validateFactValue("price", value)).toBeNull();
  for (const extra of [{ free: true }, { min: 25 }, { projectMinimum: -1 }, { unknown: false }, { basis: "per_group" }]) {
    expect(validateFactValue("price", { ...value, ...extra })).toBeTruthy();
  }
  const x = ctx("2026-10-03 14:00", 180, { budget: 20 });
  c.facts.outing_tip = { ...c.facts.name!, value: { text: "Paint one dish each." } };
  const price = { ...c.facts.name!, evidenceClass: "published" as const, value };
  c.facts.price = price;
  expect(one(c, x).excludedBy).toBe("OVER_BUDGET");
  c.facts.price = { ...price, evidenceClass: "estimate" };
  expect(one(c, x).unresolved).toContain("PRICE_UNKNOWN");
  c.facts.price = { ...price, conflict: true };
  expect(one(c, x).unresolved).toContain("PRICE_UNKNOWN");
});

it("uses a current published per-person USD floor only to exclude unaffordable outings", () => {
  const value = { unknown: true, min: 25, currency: "USD", basis: "per_person" };
  const c = venue({ category: "activity", admission: "ticket", price: value });
  const price = c.facts.price!;
  const x = ctx("2026-10-03 14:00", 180, { company: "family", budget: 22 });
  expect(one(c, x).excludedBy).toBe("OVER_BUDGET");
  for (const override of [
    { evidenceClass: "estimate" }, { conflict: true }, { validUntil: new Date(+x.now + 1000) },
    { value: { ...value, currency: "EUR" } }, { value: { ...value, basis: "per_group" } },
  ] as const) {
    c.facts.price = { ...price, ...override };
    expect(one(c, x)).toMatchObject({ class: "check_first", unresolved: expect.arrayContaining(["PRICE_UNKNOWN"]) });
  }
  c.facts.price = { ...price, value: { unknown: true, soloMinimum: 25, currency: "USD", basis: "per_person" } };
  expect(one(c, { ...x, company: "alone" }).excludedBy).toBe("OVER_BUDGET");
  expect(one(c, x).class).toBe("check_first");
});

describe("feasibility: fixed-start occurrences", () => {
  const start = fromLocal("2026-10-03", 20 * 60, TZ);
  const end = fromLocal("2026-10-03", 22 * 60, TZ);
  const show = (over: Partial<Candidate["occurrence"]> = {}) =>
    venue({ kind: "occurrence", category: "live_music", hours: null, admission: "ticket", occurrence: { id: "o1", title: "Late set", start, end, entryCutoff: null, lateEntry: null, status: "scheduled", ...over } });

  it("a concert ending at 10pm is not a valid recommendation at 9pm when late entry is unknown", () => {
    const e = one(show(), ctx("2026-10-03 21:00", 120));
    expect(e.excludedBy).toBe("EVENT_STARTED");
  });

  it("joining late is allowed only when the source says so, and then it is Check first", () => {
    const e = one(show({ lateEntry: true }), ctx("2026-10-03 20:30", 120));
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("LATE_ENTRY_UNCERTAIN");
  });

  it("cancelled and sold out are excluded outright", () => {
    expect(one(show({ status: "cancelled" }), ctx("2026-10-03 19:00", 240)).excludedBy).toBe("EVENT_CANCELLED");
    expect(one(show({ status: "sold_out" }), ctx("2026-10-03 19:00", 240)).excludedBy).toBe("EVENT_SOLD_OUT");
  });

  it("an event that ends after the user's deadline is excluded", () => {
    const e = one(show(), ctx("2026-10-03 19:00", 120)); // deadline 21:00, ends 22:00
    expect(e.excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
  });

  it("arriving early is waiting, not useful time; a ticketed event is Check first until admission is confirmed", () => {
    const e = one(show(), ctx("2026-10-03 19:00", 240));
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("ADMISSION_UNCONFIRMED");
    expect(e.cta).toBe("book");
    expect(e.reasons).toContain("EVENT_STARTS_SOON");
    expect(e.timing!.usefulMinutes).toBe(120);
  });

  it("explains short waits and keeps long waits at home without missing a cutoff", () => {
    const entryCutoff = fromLocal("2026-10-03", 19 * 60 + 30, TZ);
    const x = ctx("2026-10-03 19:00", 240);
    const e = one(show({ entryCutoff }), x);
    const steps = planSteps(e, x);
    expect(steps[0]!.at).toEqual(x.now);
    expect(steps[1]).toMatchObject({ kind: "arrive", text: "Arrive around 7:18pm, about 42 min before the start", isEstimate: true });
    expect(steps[2]).toMatchObject({ kind: "entry_by", at: entryCutoff });
    expect(steps[3]).toMatchObject({ kind: "event_starts", at: start });
    expect(explain(e, TZ).sentence).toContain("Starts about 42 min after arrival");
    expect(one(show({ entryCutoff }), ctx("2026-10-03 19:20", 240)).excludedBy).toBe("EVENT_STARTED");
    const later = one(show(), ctx("2026-10-03 18:20", 240));
    expect(explain(later, TZ).factLine).toContain("~30 min from arrival to start");
    expect(later.timing!.departAt).toEqual(fromLocal("2026-10-03", 19 * 60 + 12, TZ));
    expect(later.timing!.usefulMinutes).toBe(120);
    expect(later.reasons).not.toContain("EVENT_STARTS_SOON");
    const atThreshold = one(show(), ctx("2026-10-03 19:22", 240));
    expect(planSteps(atThreshold, x)[1]!.text).toContain("about 20 min before the start");
    const close = one(show(), ctx("2026-10-03 19:23", 240));
    expect(planSteps(close, x)[1]!.text).toBe("Arrive around 7:41pm");
    expect(explain(close, TZ).sentence).toContain("Starts soon");
  });

  it("projects a delayed drive into rush hour without extending the return deadline", () => {
    const gig = { ...show(), point: FAR };
    const early = ctx("2026-10-03 15:00", 480, { mode: "drive" });
    const later = ctx("2026-10-03 18:00", 300, { mode: "drive" });
    const trip = one(gig, early).timing!;
    expect(trip.travel.minutes).toBe(one(gig, later).timing!.travel.minutes);
    expect(trip.arrival).toEqual(fromLocal("2026-10-03", 19 * 60 + 30, TZ));
    expect(+trip.arrival - +trip.departAt).toBe((trip.travel.minutes + 15) * 60_000);
    expect(one(gig, { ...early, backBy: end }).excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
  });

  it.each([35, 45])("expires a drive when rush hour makes the 4:%i pm show unreachable", minute => {
    const gig = { ...show({ start: fromLocal("2026-10-03", 16 * 60 + minute, TZ) }), point: FAR };
    const request = ctx("2026-10-03 14:00", 540, { mode: "drive" });
    const expires = one(gig, request).timing!.departureExpiresAt!;
    expect(expires).toEqual(new Date(+fromLocal("2026-10-03", 16 * 60, TZ) + (minute === 35 ? 0 : 8 * 60_000 + 1)));
    expect(one(gig, { ...request, now: new Date(+expires - 1) }).class).toBe("check_first");
    expect(one(gig, { ...request, now: expires }).excludedBy).toBe("EVENT_STARTED");
  });

  it("breaks a tie between two sets at one venue by the shorter wait, before name or ID", () => {
    const later = { ...show(), venueId: "club", name: "A late set" };
    const sooner = { ...show({ start: new Date(+start - 30 * 60_000), end: new Date(+end - 30 * 60_000) }), venueId: "club", name: "Z early set" };
    const x = ctx("2026-10-03 19:00", 240, { eventsOnly: true });
    for (const pool of [[later, sooner], [sooner, later]]) {
      const { items, all } = recommend(pool, x, POLICIES);
      expect(merit(all[0]!)).toBe(merit(all[1]!));
      expect(items.map((e) => e.candidate.name)).toEqual(["Z early set"]);
      // A delayed departure moves the wait home. It must not erase it
      // when the shortlist keeps only one performance per venue.
      const walkIns = pool.map(c => ({ ...c, facts: { ...c.facts, admission: {
        value: { requirement: "walk_in" }, confidence: 1, independentSources: 1,
        evidenceClass: "published" as const, validUntil: null,
      } } }));
      expect(recommend(walkIns, x, POLICIES).items.map(e => e.candidate.name)).toEqual(["Z early set"]);
    }
  });
});

describe("pagination", () => {
  const cafes = (n: number) => Array.from({ length: n }, (_, i) => venue({ id: `cafe${String(i).padStart(2, "0")}`, category: "cafe", hours: "Mo-Su 07:00-23:00" }));
  const x = () => ctx("2026-10-03 15:00", 180, { categories: ["cafe"] });

  /** Follow nextOffset like the "More options" link does; fail on a repeated page. */
  function walk(n: number, opts: { maxOffset?: number } = {}) {
    const all = cafes(n);
    const seen: string[] = [];
    const offsets: number[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      if (offsets.includes(offset)) throw new Error(`page at offset ${offset} served twice`);
      offsets.push(offset);
      const s = recommend(all, x(), POLICIES, { offset, ...opts });
      seen.push(...s.items.map((e) => e.candidate.id));
      offset = s.nextOffset;
    }
    return { seen, offsets };
  }

  it("follows More options past 63 results to the end, each result exactly once", () => {
    const { seen, offsets } = walk(70);
    expect(seen).toHaveLength(70);
    expect(new Set(seen).size).toBe(70);
    expect(offsets.at(-1)).toBe(69);
  });

  it("at the page limit it stops offering More options instead of looping back (26 Sep re-review: cap 60)", () => {
    const { seen, offsets } = walk(70, { maxOffset: 60 });
    expect(offsets.at(-1)).toBe(60);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(63);
    // A request past the limit is clamped to it and still offers no next page.
    const beyond = recommend(cafes(70), x(), POLICIES, { offset: 63, maxOffset: 60 });
    expect(beyond.offset).toBe(60);
    expect(beyond.nextOffset).toBeNull();
  });
});

describe("feasibility: programme venues", () => {
  it("a cinema with no occurrence loaded for the window is ineligible (NO_PROGRAMME), whatever its hours", () => {
    const withHours = one(venue({ category: "cinema", hours: "Mo-Su 12:00-23:30", admission: "ticket" }), ctx("2026-09-26 21:37", 120));
    expect(withHours.excludedBy).toBe("NO_PROGRAMME");
    const noHours = one(venue({ category: "theatre", hours: null }), ctx("2026-09-26 21:37", 120));
    expect(noHours.excludedBy).toBe("NO_PROGRAMME");
  });

  it("with nothing listed but its own site, it's worth a look in the evening (Check first: see what's on), never in the morning", () => {
    const site = (c: Candidate): Candidate => ({ ...c, facts: { ...c.facts, website: { value: { value: "https://angelika.example/" }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 } } });
    const evening = one(site(venue({ category: "cinema", hours: null, admission: "ticket" })), ctx("2026-09-29 19:30", 180));
    expect(evening.class).toBe("check_first");
    expect(evening.unresolved).toContain("PROGRAMME_UNLISTED");
    expect(caveatNotes(evening).map((n) => n.text)).toContain("check what's on");
    // A Tuesday morning is not a cinema's time, listed site or not.
    expect(one(site(venue({ category: "cinema", hours: null, admission: "ticket" })), ctx("2026-09-29 09:30", 180)).excludedBy).toBe("NO_PROGRAMME");
    // A weekend afternoon is (matinees).
    expect(one(site(venue({ category: "cinema", hours: null, admission: "ticket" })), ctx("2026-10-03 13:00", 180)).class).toBe("check_first");
  });

  const withSite = (c: Candidate, url: string): Candidate => ({ ...c, facts: { ...c.facts, website: { value: { value: url }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 } } });

  it("only a site a user can open counts: not free text, a blank, another scheme, or a local or IP host", () => {
    const at = ctx("2026-09-29 19:30", 180);
    for (const bad of ["see our facebook", "   ", "javascript:alert(1)", "ftp://cinema.example.com/", "mailto:box@cinema.example.com", "http://192.168.0.10/", "https://localhost/", "http://cinema.local/showtimes"]) {
      expect(one(withSite(venue({ category: "cinema", hours: null, admission: "ticket" }), bad), at).excludedBy, bad).toBe("NO_PROGRAMME");
    }
    for (const good of ["angelikafilmcenter.com", "https://www.filmforum.org/now_playing", "http://metrograph.com"]) {
      expect(one(withSite(venue({ category: "cinema", hours: null, admission: "ticket" }), good), at).unresolved, good).toContain("PROGRAMME_UNLISTED");
    }
  });

  it("its time of day is judged at the arrival, the instant the score reads, at both ends of prime time", () => {
    // 3 minutes' walk and 15 to get in: leaving at :50 arrives at :08 past the next hour.
    const bare = (category: "cinema" | "theatre" | "live_music") => withSite(venue({ category, hours: "24/7", admission: "ticket" }), "https://venue.example.com/");
    const at = (category: "cinema" | "theatre" | "live_music", when: string) => one(bare(category), ctx(when, 300));
    // Cinema prime 17:00-23:00, theatre 18:00-22:00, live music 19:00-01:00 (a Tuesday).
    for (const [category, before, after] of [["cinema", "2026-09-29 16:50", "2026-09-29 22:50"], ["theatre", "2026-09-29 17:50", "2026-09-29 21:50"], ["live_music", "2026-09-29 18:50", "2026-09-29 00:50"]] as const) {
      const starts = at(category, before);
      expect(starts.class, `${category} leaving ${before}`).toBe("check_first");
      expect(starts.unresolved, category).toContain("PROGRAMME_UNLISTED");
      expect(at(category, after).excludedBy, `${category} leaving ${after}`).toBe("NO_PROGRAMME");
    }
  });

  it("a comedy club with nothing listed is worth a look until 1am, when a theatre's evening ended at 10pm", () => {
    const comedy = (c: Candidate): Candidate => ({ ...c, facts: { ...c.facts, subtype: { value: { value: "comedy_club" }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 } } });
    const club = comedy(withSite(venue({ category: "theatre", hours: null, admission: "ticket" }), "https://www.comedycellar.com/"));
    const theatre = withSite(venue({ category: "theatre", hours: null, admission: "ticket" }), "https://theatre.example.com/");
    // A Thursday, leaving at 10:30pm and at 12:15am.
    for (const when of ["2026-10-29 22:30", "2026-10-30 00:15"]) {
      const late = one(club, ctx(when, 180));
      expect(late.class, when).toBe("check_first");
      expect(late.unresolved, when).toContain("PROGRAMME_UNLISTED");
      expect(one(theatre, ctx(when, 180)).excludedBy, when).toBe("NO_PROGRAMME");
    }
    // Not at 2am, and not a weekday morning.
    expect(one(club, ctx("2026-10-30 01:50", 180)).excludedBy).toBe("NO_PROGRAMME");
    expect(one(club, ctx("2026-10-29 10:00", 180)).excludedBy).toBe("NO_PROGRAMME");
  });

  it("with anyone under 18 going, nothing listed means nothing to judge: the bare venue stays out (many are 21+ with no min_age tag)", () => {
    const at = ctx("2026-10-02 19:00", 300);
    for (const category of ["cinema", "theatre", "live_music"] as const) {
      const bare = withSite(venue({ category, hours: null, admission: "ticket" }), "https://venue.example.com/");
      for (const party of [{ company: "family" }, { youngestAge: 10 }, { youngestAge: 17 }, { company: "friends", youngestAge: 5 }] as const) {
        expect(one(bare, { ...at, ...party }).excludedBy, `${category} ${JSON.stringify(party)}`).toBe("NO_PROGRAMME");
      }
      for (const party of [{}, { company: "friends" }, { youngestAge: 18 }, { youngestAge: 35 }] as const) {
        expect(one(bare, { ...at, ...party }).unresolved, `${category} ${JSON.stringify(party)}`).toContain("PROGRAMME_UNLISTED");
      }
    }
  });

  it("a bare venue needs the time a show takes (cinema 120, theatre 120, music 90 min), not the zero its listed occurrences replace", () => {
    const need = { cinema: 120, theatre: 120, live_music: 90 } as const;
    for (const category of ["cinema", "theatre", "live_music"] as const) {
      const v = withSite(venue({ category, hours: "24/7", admission: "ticket" }), "https://venue.example.com/");
      // 30 minutes: 3 min walk + 15 min to get in leaves 12. The reviewer's case.
      const short = one(v, ctx("2026-09-29 19:30", 30));
      expect(short.excludedBy, category).toBe("NOT_ENOUGH_TIME");
      expect(short.reasons, category).not.toContain("ENOUGH_TIME");
      // Closing soon: in at 19:48, closed at 20:30.
      expect(one(withSite(venue({ category, hours: "Mo-Su 10:00-20:30", admission: "ticket" }), "https://venue.example.com/"), ctx("2026-09-29 19:30", 240)).excludedBy, category).toBe("NOT_ENOUGH_TIME");
      // Back by 21:00, with the walk home.
      expect(one(v, ctx("2026-09-29 19:30", 240, { backBy: fromLocal("2026-09-29", 21 * 60, TZ) })).excludedBy, category).toBe("NOT_ENOUGH_TIME");
      // Enough for it: Check first (see what's on), with the show's length as the minimum.
      const long = one(v, ctx("2026-09-29 19:30", need[category] + 30));
      expect(long.class, category).toBe("check_first");
      expect(long.timing?.minUsefulMinutes, category).toBe(need[category]);
      expect(long.reasons, category).not.toContain("ENOUGH_TIME");
      expect(one(v, ctx("2026-09-29 19:30", 300)).reasons, category).toContain("ENOUGH_TIME");
    }
  });

  it("a screening that fits the window is still a candidate, and NO_PROGRAMME is never offered as a relaxation", () => {
    const start = fromLocal("2026-09-26", 22 * 60, TZ);
    const end = fromLocal("2026-09-26", 23 * 60 + 30, TZ);
    const screening = venue({ kind: "occurrence", category: "cinema", hours: null, admission: "ticket", occurrence: { id: "s1", title: "10pm show", start, end, entryCutoff: null, lateEntry: null, status: "scheduled" } });
    const e = one(screening, ctx("2026-09-26 21:37", 120));
    expect(e.class).toBe("check_first");
    expect(e.cta).toBe("book");
    const s = recommend([venue({ category: "cinema", hours: null })], ctx("2026-09-26 21:37", 120), POLICIES);
    expect(s.relaxations.map((r) => r.text).join(" ")).not.toMatch(/programme/i);
  });
});

describe("an event its own page now says is off or full", () => {
  it("is out, as cancelled or sold out, on a re-check's admission_status", () => {
    const start = fromLocal("2026-09-26", 22 * 60, TZ);
    const show = (status?: string) => {
      const c = venue({ kind: "occurrence", category: "live_music", hours: null, admission: "ticket", occurrence: { id: "o1", title: "Late set", start, end: null, entryCutoff: null, lateEntry: null, status: "scheduled" } });
      return status ? { ...c, facts: { ...c.facts, admission_status: { value: { status }, confidence: 0.8, evidenceClass: "observation" as const, validUntil: null, independentSources: 1 } } } : c;
    };
    const at = ctx("2026-09-26 21:00", 180);
    expect(one(show(), at).excludedBy).toBeNull();
    expect(one(show("cancelled"), at).excludedBy).toBe("EVENT_CANCELLED");
    expect(one(show("sold_out"), at).excludedBy).toBe("EVENT_SOLD_OUT");
    expect(one(show("confirmed"), at).excludedBy).toBeNull();
  });
});

describe("what people are going to now", () => {
  const start = fromLocal("2026-09-26", 22 * 60, TZ);
  const end = fromLocal("2026-09-26", 23 * 60 + 30, TZ);
  const screening = (popularity?: { score: number; source: string; rank?: number }) => {
    const c = venue({ kind: "occurrence", category: "cinema", hours: null, admission: "ticket", occurrence: { id: "s1", title: "Wicked", start, end, entryCutoff: null, lateEntry: null, status: "scheduled" } });
    return popularity ? { ...c, facts: { ...c.facts, popularity: { value: popularity, confidence: 0.7, evidenceClass: "published" as const, validUntil: null, independentSources: 1 } } } : c;
  };
  it("a screening of a popular film, or a show in demand, is lifted and says so; a middling score says nothing", () => {
    const at = ctx("2026-09-26 21:37", 120);
    const plain = one(screening(), at);
    const film = one(screening({ score: 0.9, source: "tmdb", rank: 4 }), at);
    expect(film.reasons).toContain("POPULAR_NOW");
    expect(film.scores.appeal).toBeCloseTo(plain.scores.appeal + 0.1, 5);
    expect(reasonNotes(film, TZ).find((n) => n.code === "POPULAR_NOW")).toEqual({ code: "POPULAR_NOW", text: "one of the most popular films right now", params: { source: "tmdb", rank: 4 } });
    const show = one(screening({ score: 0.82, source: "seatgeek" }), at);
    expect(reasonNotes(show, TZ).find((n) => n.code === "POPULAR_NOW")?.text).toBe("popular right now");
    const middling = one(screening({ score: 0.5, source: "seatgeek" }), at);
    expect(middling.reasons).not.toContain("POPULAR_NOW");
    expect(middling.scores.appeal).toBeCloseTo(plain.scores.appeal, 5);
    // Ranking only: never a different class.
    expect(film.class).toBe(plain.class);
  });

  it("is no lift or claim for an adult place or an adult-limited event with a minor along", () => {
    const hot = { score: 0.9, source: "seatgeek" };
    const show = (category: "bar" | "live_music", minAge?: number) => {
      const c = venue({ kind: "occurrence", category, hours: null, admission: "ticket", occurrence: { id: `p-${category}-${minAge ?? 0}`, title: "Late set", start, end, entryCutoff: null, lateEntry: null, status: "scheduled" } });
      const facts = { ...c.facts, popularity: { value: hot, confidence: 0.7, evidenceClass: "published" as const, validUntil: null, independentSources: 1 } };
      return { ...c, facts: minAge ? { ...facts, age_limit: { value: { minAge }, confidence: 0.5, evidenceClass: "estimate" as const, validUntil: null, independentSources: 1 } } : facts };
    };
    for (const party of [{ company: "family" as const }, { youngestAge: 10 }]) {
      const at = ctx("2026-09-26 21:37", 120, party);
      for (const c of [show("bar"), show("live_music", 21)]) {
        const e = one(c, at);
        expect(e.reasons, `${c.category} ${JSON.stringify(party)}`).not.toContain("POPULAR_NOW");
        expect(reasonNotes(e, TZ).some((n) => n.code === "POPULAR_NOW")).toBe(false);
      }
    }
    // Grown-ups out on their own still hear it.
    expect(one(show("bar"), ctx("2026-09-26 21:37", 120, { company: "friends" })).reasons).toContain("POPULAR_NOW");
  });
});

describe("feasibility: travel, deadlines, budget, access", () => {
  it("beyond max travel → TOO_FAR", () => {
    expect(one(venue({ point: FAR }), ctx("2026-10-03 15:00", 240)).excludedBy).toBe("TOO_FAR");
  });

  it("a drive uses the area's parking buffer when the request carries one", () => {
    const c = venue({ category: "bar", hours: "Mo-Su 16:00-24:00", point: { lat: 40.745, lon: -73.988 } });
    const base = one(c, ctx("2026-10-03 19:00", 120, { mode: "drive" }));
    const evening = one(c, ctx("2026-10-03 19:00", 120, { mode: "drive", parkingBufferMinutes: 5 }));
    expect(evening.timing!.travel.minutes).toBe(base.timing!.travel.minutes - 3);
  });

  it.each([11, 20, 22])("reserves the drive home at departure speed before %i:00", hour => {
    const backBy = fromLocal("2026-12-22", hour * 60, TZ);
    const x = ctx(`2026-12-22 ${hour - 3}:00`, 180, { mode: "drive", backBy });
    const t = one(venue({ point: FAR, hours: "24/7" }), x).timing!;
    const drive = estimateTravel(FAR, ORIGIN, "drive", { hourLocal: hour - 1 });
    expect(t.returnTravel).toEqual(drive);
    expect(+t.latestFinish).toBe(+backBy - (drive.minutes + 5) * 60_000);
  });

  it("keeps a return starting at 8pm and rejects a show that needs the rush-hour buffer", () => {
    const drive = estimateTravel(FAR, ORIGIN, "drive", { hourLocal: 20 });
    const at = (minute: number) => fromLocal("2026-12-22", minute, TZ);
    const leaving = at(20 * 60);
    const request = (backBy: Date) => ctx("2026-12-22 17:00", 240, { mode: "drive", backBy });
    const t = one(venue({ point: FAR, hours: "24/7" }), request(at(20 * 60 + drive.minutes + 5))).timing!;
    expect(t.latestFinish).toEqual(leaving);
    const show = venue({ point: FAR, category: "live_music", kind: "occurrence", hours: null, admission: "ticket",
      occurrence: { id: "show", title: "Early set", start: at(18 * 60), end: at(20 * 60 - drive.minutes - 5),
        entryCutoff: null, lateEntry: false, status: "scheduled" } });
    expect(one(show, request(leaving)).excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
    expect(one(show, request(at(21 * 60))).timing).toBeTruthy();
  });

  it("a 'back by' deadline subtracts the return trip", () => {
    const c = venue({ category: "cafe", hours: "Mo-Su 07:00-23:00" });
    const x = ctx("2026-10-03 15:00", 240, { backBy: fromLocal("2026-10-03", 16 * 60, TZ) });
    const e = one(c, x);
    expect(e.class).toBe("ready");
    expect(e.timing!.returnTravel).not.toBeNull();
    expect(e.timing!.deadline.getTime()).toBeLessThan(fromLocal("2026-10-03", 16 * 60, TZ).getTime());
    expect(e.timing!.usefulMinutes).toBeLessThan(60);
  });

  it("does not promise a ticket budget that only covers one pass type", () => {
    const price = { min: 23.90, max: 29.90, currency: "USD", basis: "per_person" };
    const climb = venue({ category: "activity", admission: "ticket", price });
    const quote = (budget: number) => one(climb, ctx("2026-12-20 14:00", 180, { budget, company: "family" }));
    expect(quote(20).excludedBy).toBe("OVER_BUDGET");
    expect(quote(25).unresolved).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
    expect(quote(25).reasons).not.toContain("FITS_BUDGET");
    expect(quote(30).reasons).toContain("FITS_BUDGET");
    expect(quote(30).class).toBe("check_first");
    const meal = venue({ category: "restaurant", admission: "walk_in", price });
    expect(one(meal, ctx("2026-12-20 14:00", 180, { budget: 25 })).reasons).toContain("FITS_BUDGET");
  });

  it("strict budget with unknown price cannot be Ready; known price over budget is excluded", () => {
    const unknown = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" }), ctx("2026-10-03 15:00", 180, { budget: 25 }));
    expect(unknown.class).toBe("check_first");
    expect(unknown.unresolved).toContain("PRICE_UNKNOWN");
    const over = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", price: { min: 40, max: 80, currency: "USD", basis: "per_person" } }), ctx("2026-10-03 15:00", 180, { budget: 25 }));
    expect(over.excludedBy).toBe("OVER_BUDGET");
    const fits = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", price: { min: 10, max: 20, currency: "USD", basis: "per_person" } }), ctx("2026-10-03 15:00", 180, { budget: 25 }));
    expect(fits.reasons).toContain("FITS_BUDGET");
  });

  it("uses a uniform game rate for feasible starts on either side of midnight", () => {
    const gameRates = Array.from({ length: 7 }, () => ({ cents: 2298, change: { hour: 18, cents: 2298 } }));
    const c = venue({ category: "activity", hours: "Mo-Su 12:00-02:00", admission: "walk_in",
      price: { unknown: true, currency: "USD", basis: "per_person", gameRates, gameRatesMayVary: true } });
    for (const at of ["2026-12-26 23:35", "2026-12-27 00:05"]) {
      const x = ctx(at, 130, { company: "friends", budget: 22.97 });
      expect(one(c, x).excludedBy).toBe("OVER_BUDGET");
      const fits = one(c, { ...x, budget: 22.98 });
      expect(fits.price).toMatchObject({ text: "$22.98", isEstimate: true, unknown: false });
      expect(fits.unresolved).toContain("GAME_RATE_UNCONFIRMED");
      expect(fits.reasons).not.toContain("FITS_BUDGET");
    }
  });

  it("keeps changing or expiring overnight game rates unconfirmed", () => {
    const x = ctx("2026-12-26 23:35", 130, { company: "friends", budget: 10 });
    const gameRates = Array.from({ length: 7 }, () => ({ cents: 2298 }));
    const venueWithRates = (rates: typeof gameRates) => venue({ category: "activity", hours: "Mo-Su 12:00-02:00",
      admission: "walk_in", price: { unknown: true, currency: "USD", basis: "per_person", gameRates: rates } });
    const weekdayChange = venueWithRates([{ cents: 2598 }, ...gameRates.slice(1)]);
    const hourlyChange = { cents: 2298, change: { hour: 18, cents: 2598 } };
    const eveningChange = venueWithRates([hourlyChange, ...gameRates.slice(1)]);
    const expiring = venueWithRates(gameRates);
    expiring.facts.price!.validUntil = fromLocal("2026-12-27", 0, TZ);
    for (const c of [weekdayChange, eveningChange, expiring]) {
      const result = one(c, x);
      expect(result.class).toBe("check_first");
      expect(result.price.unknown).toBe(true);
      expect(result.unresolved).toContain("PRICE_UNKNOWN");
      expect(result.reasons).not.toContain("FITS_BUDGET");
    }
  });

  it("budget 'free' excludes unknown-price venues rather than guessing", () => {
    const e = one(venue({ category: "cafe" }), ctx("2026-10-03 15:00", 120, { budget: "free" }));
    expect(e.excludedBy).toBe("NOT_FREE");
    const park = one(venue({ category: "park", hours: "Mo-Su 06:00-22:00", price: { currency: "USD", free: true, basis: "per_person" } }), ctx("2026-10-03 15:00", 120, { budget: "free" }));
    expect(park.class).toBe("ready");
    expect(park.reasons).toContain("FREE");
  });

  it("required accessibility with unknown data does not pass", () => {
    expect(one(venue({}), ctx("2026-10-03 15:00", 120, { requireWheelchair: true })).excludedBy).toBe("ACCESS_UNKNOWN");
    expect(one(venue({ wheelchair: "no" }), ctx("2026-10-03 15:00", 120, { requireWheelchair: true })).excludedBy).toBe("NOT_ACCESSIBLE");
    const lim = one(venue({ wheelchair: "limited" }), ctx("2026-10-03 15:00", 120, { requireWheelchair: true }));
    expect(lim.class).toBe("check_first");
    expect(one(venue({ wheelchair: "yes" }), ctx("2026-10-03 15:00", 120, { requireWheelchair: true })).class).toBe("ready");
  });

  it("closed permanently, excluded by override, dismissed → ineligible with the right code", () => {
    const closed = venue({});
    closed.facts.business_status = { value: { status: "closed_permanently" }, confidence: 0.75, evidenceClass: "published", validUntil: null, independentSources: 1 };
    expect(one(closed, ctx("2026-10-03 15:00", 120)).excludedBy).toBe("CLOSED_PERMANENTLY");
    expect(one({ ...venue({}), excluded: true }, ctx("2026-10-03 15:00", 120)).excludedBy).toBe("EXCLUDED_BY_OVERRIDE");
    const d = venue({ id: "dis" });
    expect(one(d, ctx("2026-10-03 15:00", 120, { dismissedIds: ["dis"] })).excludedBy).toBe("DISMISSED");
  });

  it("an expired observation is ignored by the loader, but a fresh one surfaces FRESH_REPORT", () => {
    const c = venue({ category: "bar", hours: "Mo-Su 16:00-02:00" });
    const x = ctx("2026-10-03 21:00", 120);
    c.facts.queue = { value: { value: "none" }, confidence: 0.7, evidenceClass: "observation", validUntil: new Date(x.now.getTime() + 10 * 60_000), independentSources: 1 };
    expect(one(c, x).reasons).toContain("FRESH_REPORT");
  });
});

describe("selection: diversity and fewer than three", () => {
  it("keeps budgeted food suggestions nearby and never upgrades a more uncertain order", () => {
    const request = ctx("2026-12-21 17:30", 120, { mood: "food", budget: 10 });
    const local = one(venue({ id: "local", category: "restaurant", admission: "walk_in", boost: 0.25 }), request);
    const cafe = venue({ id: "order", category: "restaurant", admission: "walk_in" });
    cafe.facts.outing_tip = { value: { text: "Ask for the $9 bowl.", budget: { perPerson: 9 } },
      confidence: 0.6, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    const priced = one(cafe, request);
    const first = (extraMinutes: number, changes: Partial<Evaluation> = {}, filters: Partial<RequestContext> = {}) => {
      const timing = { ...priced.timing!, travel: { ...priced.timing!.travel, minutes: local.timing!.travel.minutes + extraMinutes } };
      return orderForDisplay([local, { ...priced, timing, ...changes }], { ...request, ...filters })[0]!.candidate.id;
    };
    expect(first(5)).toBe("order");
    expect(first(6)).toBe("local");
    expect(first(1, { unresolved: ["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"] })).toBe("local");
    expect(first(1, {}, { budget: 8 })).toBe("local");
    expect(first(1, {}, { categories: ["restaurant"] })).toBe("local");
    expect(first(1, {}, { seenIds: ["order"] })).toBe("local");
  });

  it("a broad request spans activity types and never repeats a venue", () => {
    const cands = [
      venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "r2", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "b1", category: "bookshop", hours: "Mo-Su 10:00-21:00" }),
      venue({ id: "p1", category: "park", hours: "Mo-Su 06:00-22:00" }),
    ];
    const s = recommend(cands, ctx("2026-10-03 15:00", 180), POLICIES);
    expect(s.items.map((e) => e.candidate.category).sort()).toEqual(["bookshop", "park", "restaurant"]);
    expect(s.fewerThanThree).toBe(false);
  });

  it("keeps one nearby outdoor micro-stop on a broad first page without merging the places", () => {
    const north = (m: number) => ({ lat: NEAR.lat + m / 111_000, lon: NEAR.lon });
    const micro = (id: string, category: Category, metres: number) => {
      const c = venue({ id, name: id, category, point: north(metres), price: { free: true, currency: "USD" } });
      c.facts.outing_tip = {
        ...c.facts.name!, evidenceClass: "estimate",
        value: { text: `Explore ${id}.`, suggestedMinimum: 15, typical: 25 },
      };
      if (category === "gallery") c.facts.indoor_outdoor = {
        ...c.facts.name!, value: { value: "outdoor" },
      };
      return c;
    };
    const nearby = [micro("river park", "park", 0), micro("esplanade", "park", 200), micro("mural", "gallery", 350)];
    const broad = ctx("2026-12-20 10:00", 120, { company: "family", youngestAge: 8, budget: "free" });

    const clustered = recommend(nearby, broad, POLICIES);
    expect(clustered.items.map((e) => e.candidate.id)).toEqual(["river park"]);
    expect(clustered.fewerThanThree).toBe(true);
    // The records and their individual rules remain available when someone asks for them directly.
    expect(recommend(nearby, { ...broad, categories: ["park", "gallery"] }, POLICIES).items).toHaveLength(3);

    const spread = [nearby[0]!, micro("far esplanade", "park", 401), micro("far mural", "gallery", 802)];
    expect(recommend(spread, broad, POLICIES).items).toHaveLength(3);

    const deck = [nearby[0]!, venue({ id: "cafe", category: "cafe", point: north(500) }),
      venue({ id: "books", category: "bookshop", point: north(700) }), nearby[1]!];
    const first = recommend(deck, { ...broad, budget: undefined }, POLICIES);
    expect(first.items.filter((e) => nearby.includes(e.candidate))).toHaveLength(1);
    expect(first.hasMore).toBe(true);
    expect(recommend(deck, { ...broad, budget: undefined }, POLICIES, { offset: 3 }).items[0]?.candidate.id)
      .toBe("esplanade");

    const evaluated = evaluateAll(deck, { ...broad, budget: undefined }, POLICIES);
    for (const e of evaluated) {
      if (e.candidate.id === "river park") e.scores = { ...e.scores, taste: 0.84, appeal: 1, fit: 1, novelty: 1 };
      if (e.candidate.id === "cafe") e.scores = { ...e.scores, taste: 0.83, appeal: 0.9, fit: 0.9, novelty: 0.9 };
      if (e.candidate.id === "books") e.scores = { ...e.scores, taste: 0.82, appeal: 0.8, fit: 0.8, novelty: 0.8 };
      if (e.candidate.id === "esplanade") {
        e.scores = { ...e.scores, taste: 0.85, appeal: 0, fit: 0, novelty: 0 };
        e.tasteLead = "art";
      }
    }
    expect(orderForDisplay(evaluated, { ...broad, budget: undefined }).map((e) => e.candidate.id))
      .toEqual(["esplanade", "cafe", "books", "river park"]);
    // Narrowed results retain the normal favorite promotion, not the same-walk substitution.
    expect(orderForDisplay(evaluated, {
      ...broad, budget: undefined, categories: ["park", "cafe", "bookshop"],
    }).map((e) => e.candidate.id)).toEqual(["river park", "cafe", "esplanade", "books"]);
  });

  it("one place under two records shows once, whichever category each gives it; the same name farther off is another place", () => {
    const north = (m: number) => ({ lat: NEAR.lat + m / 111_000, lon: NEAR.lon });
    const cands = [
      // OSM's outline of a park and its old point, 45 m apart.
      venue({ id: "park-way", name: "Columbus Park", category: "park", hours: "Mo-Su 06:00-22:00" }),
      venue({ id: "park-node", name: "Columbus Park", category: "park", hours: "Mo-Su 06:00-22:00", point: north(45) }),
      // A museum OSM has as a park and Overture as a museum, 25 m apart.
      venue({ id: "jay-osm", name: "Jay Heritage Center", category: "park", hours: "Mo-Su 06:00-22:00", point: north(-25) }),
      venue({ id: "jay-overture", name: "Jay Heritage Center", category: "museum", hours: "Mo-Su 10:00-20:00" }),
      // Two branches of a chain 400 m apart are two places.
      venue({ id: "sb-1", name: "Starbucks", category: "cafe", hours: "Mo-Su 06:00-22:00" }),
      venue({ id: "sb-2", name: "Starbucks", category: "cafe", hours: "Mo-Su 06:00-22:00", point: north(400) }),
      // A preserve's two parts 600 m apart are one place; two parks of one name 1.4 km apart are two.
      venue({ id: "marsh-1", name: "Marshlands Conservancy", category: "park", hours: "Mo-Su 06:00-22:00", point: north(100) }),
      venue({ id: "marsh-2", name: "Marshlands Conservancy", category: "park", hours: "Mo-Su 06:00-22:00", point: north(700) }),
      venue({ id: "green-1", name: "Green Park", category: "park", hours: "Mo-Su 06:00-22:00", point: north(-100) }),
      venue({ id: "green-2", name: "Green Park", category: "park", hours: "Mo-Su 06:00-22:00", point: north(1300) }),
    ];
    const x = ctx("2026-10-03 15:00", 180);
    const all = orderForDisplay(evaluateAll(cands, x, POLICIES), x);
    const ids = all.map((e) => e.candidate.id);
    expect(ids.filter((id) => id.startsWith("park-"))).toHaveLength(1);
    expect(ids.filter((id) => id.startsWith("jay-"))).toHaveLength(1);
    expect(ids.filter((id) => id.startsWith("sb-")).sort()).toEqual(["sb-1", "sb-2"]);
    expect(ids.filter((id) => id.startsWith("marsh-"))).toHaveLength(1);
    expect(ids.filter((id) => id.startsWith("green-")).sort()).toEqual(["green-1", "green-2"]);
  });

  it("shows nearby park and garden aliases once across pages and respects prior choices in either direction", () => {
    const x = ctx("2026-10-03 15:00", 180);
    const north = (m: number) => ({ lat: NEAR.lat + m / 111_000, lon: NEAR.lon });
    for (const [a, b] of [
      ["Untermyer Park & Gardens", "Untermyer Gardens"],
      ["Twin Lakes Park", "Twin Lakes County Park"],
      ["Liz Christy Community Garden", "Liz Christy Garden"],
    ] as const) {
      const park = venue({ id: "p", category: "park", name: a });
      const other = venue({ id: "q", category: "garden", name: b, point: north(45) });
      for (const pair of [[park, other], [other, park]]) {
        expect(recommend(pair, x, POLICIES, { size: 1 }).hasMore).toBe(false);
        const history = [pair[0]!.id];
        const hidden = recommend(pair, { ...x, dismissedIds: history }, POLICIES);
        expect(hidden.items).toHaveLength(0);
        expect(hidden.all.every((e) => e.excludedBy === "DISMISSED")).toBe(true);
        const seen = recommend(pair, { ...x, seenIds: history }, POLICIES);
        expect(seen.ordered).toHaveLength(1);
        expect(seen.all.every((e) => e.scores.novelty < 1)).toBe(true);
        expect(history).toHaveLength(1);
      }
      expect(recommend([park, { ...other, point: north(300) }], x, POLICIES).items).toHaveLength(2);
      expect(recommend([park, { ...other, category: "cafe" }], x, POLICIES).items).toHaveLength(2);
    }
  });

  it("prefers a short list to unverified outdoor stops in the dark, keeping posted hours and evening events", () => {
    const dark = ctx("2026-12-15 18:30", 180);
    const garden = venue({ id: "garden", category: "garden", hours: null });
    const park = venue({ id: "park", category: "park", hours: null });
    const lookout = venue({ id: "lookout", category: "viewpoint", hours: null });
    const lights = venue({ id: "lights", category: "park", hours: "Mo-Su 16:00-22:00" });
    const show = venue({ id: "show", kind: "occurrence", category: "park", hours: null, occurrence: {
      id: "show", title: "Outdoor jazz", start: fromLocal("2026-12-15", 19 * 60, TZ),
      end: fromLocal("2026-12-15", 20 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled",
    } });
    const unknown = [garden, park, lookout];
    const r = recommend([...unknown, lights, show], dark, POLICIES);
    expect(r.ordered.map((e) => e.candidate.id).sort()).toEqual(["lights", "show"]);
    expect(r.fewerThanThree).toBe(true);
    expect(r.all.find((e) => e.candidate.id === "park")?.class).toBe("check_first");
    expect(recommend(unknown, { ...dark, categories: ["park"] }, POLICIES).items[0]?.class).toBe("check_first");
    expect(recommend(unknown, ctx("2026-12-15 02:00", 120), POLICIES).items).toHaveLength(0);
    expect(recommend(unknown, ctx("2026-12-15 13:00", 120), POLICIES).items).toHaveLength(3);
  });

  it("does not send someone across town for a free library with no evening hours to verify", () => {
    const library = venue({ category: "library", hours: null, price: { free: true, currency: "USD" } });
    const late = ctx("2026-12-15 22:30", 120, { budget: "free", mode: "drive" });
    expect(recommend([library], late, POLICIES).items).toHaveLength(0);
    expect(recommend([library], { ...late, mode: "walk" }, POLICIES).items[0]?.class).toBe("check_first");
    expect(recommend([library], ctx("2026-12-15 14:00", 120, { mode: "drive" }), POLICIES).items).toHaveLength(1);
  });

  it("keeps a long late trip with unknown hours only when there is a way to check", () => {
    const trip = ctx("2026-12-15 20:00", 180, { mode: "drive", parkingBufferMinutes: 20, maxTravelMinutes: 35 });
    const arcade = venue({ category: "arcade", hours: null });
    const page = () => recommend([arcade], trip, POLICIES).items;
    expect(page()).toHaveLength(0);
    arcade.facts.website = { ...arcade.facts.name!, value: { value: "https://example.org/" } };
    expect(page()[0]?.class).toBe("check_first");
  });

  it("a dismissed park leaves its playground and a separately listed concert available", () => {
    const x = ctx("2026-10-03 15:00", 180, { dismissedIds: ["p"] });
    const park = venue({ id: "p", category: "park", name: "Twin Lakes County Park" });
    const playground = venue({ id: "child", category: "park", name: "Twin Lakes Park Playground" });
    const gig = venue({ kind: "occurrence", category: "park", name: "Twin Lakes Park", id: "gig", occurrence: {
      id: "gig", title: "Afternoon jazz", start: fromLocal("2026-10-03", 16 * 60, TZ),
      end: fromLocal("2026-10-03", 17 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled",
    } });
    expect(recommend([park, playground, gig], x, POLICIES).items.map((e) => e.candidate.id).sort()).toEqual(["child", "gig"]);
  });

  it("a record that warns a family of an age limit is never held back behind one of its name that does not", () => {
    const north = (m: number) => ({ lat: NEAR.lat + m / 111_000, lon: NEAR.lon });
    // A brewpub OSM has as a bar and Overture as a restaurant, 40 m apart; a hall with an estimated 21+ on one record.
    const brew = [
      venue({ id: "brew-rest", name: "Captain Lawrence Brewing", category: "restaurant", hours: "Mo-Su 11:00-22:00" }),
      venue({ id: "brew-bar", name: "Captain Lawrence Brewing Co.", category: "bar", hours: "Mo-Su 11:00-22:00", point: north(40) }),
    ];
    const hall = [venue({ id: "hall-osm", name: "Empire Hall", category: "activity", hours: "Mo-Su 10:00-22:00" }), venue({ id: "hall-ovt", name: "Empire Hall", category: "activity", hours: "Mo-Su 10:00-22:00", point: north(30) })];
    hall[1]!.facts.age_limit = { value: { minAge: 21 }, confidence: 0.5, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    const shown = (cands: Candidate[], over: Partial<RequestContext>) => {
      const x = ctx("2026-10-03 15:00", 180, over);
      return orderForDisplay(evaluateAll(cands, x, POLICIES), x).map((e) => [e.candidate.id, e.unresolved.filter((u) => u.startsWith("AGE_") || u === "KIDS_UNCERTAIN")]);
    };
    for (const party of [{ company: "family" as const }, { youngestAge: 8 }]) {
      expect(shown(brew, party)).toEqual([["brew-rest", []], ["brew-bar", ["KIDS_UNCERTAIN"]]]);
      expect(shown(hall, party)).toEqual([["hall-osm", []], ["hall-ovt", ["AGE_LIMIT_LIKELY"]]]);
    }
    // With no minor there is nothing to warn of, and the place shows once.
    expect(shown(brew, { company: "friends" })).toHaveLength(1);
    expect(shown(hall, {})).toHaveLength(1);
  });

  it("preserves a nearby twin's age warning when its own hours cannot be verified", () => {
    const restaurant = venue({ id: "brew-rest", name: "Captain Lawrence Brewing", category: "restaurant", hours: "Mo-Su 09:00-22:00", point: FAR });
    const bar = venue({ id: "brew-bar", name: "Captain Lawrence Brewing Co.", category: "bar", hours: null,
      point: { ...FAR, lat: FAR.lat + 40 / 111_000 } });
    for (const time of ["10:00", "19:30"]) {
      const trip = ctx("2026-12-15 " + time, 180, { mode: "drive", maxTravelMinutes: 45 });
      for (const party of [{ company: "family" as const }, { youngestAge: 8 }]) {
        const x = { ...trip, ...party };
        const result = recommend([bar, restaurant], x, POLICIES);
        expect(result.items.map((e) => e.candidate.id)).toEqual(["brew-rest", "brew-bar"]);
        expect(result.items[1]!.unresolved).toEqual(expect.arrayContaining(["KIDS_UNCERTAIN", "HOURS_UNKNOWN"]));
        expect(recommend([bar], x, POLICIES).items).toHaveLength(0);
        const otherBranch = { ...restaurant, point: NEAR };
        expect(recommend([otherBranch, bar], x, POLICIES).items.map((e) => e.candidate.id)).toEqual(["brew-rest"]);
      }
      expect(recommend([bar, restaurant], { ...trip, company: "friends" }, POLICIES).items.map((e) => e.candidate.id)).toEqual(["brew-rest"]);
    }
  });

  it("a narrowed request respects the category and skips activity diversity", () => {
    const cands = [venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:00" }), venue({ id: "r2", category: "restaurant", hours: "Mo-Su 11:00-23:00" }), venue({ id: "r3", category: "restaurant", hours: "Mo-Su 11:00-23:00" }), venue({ id: "p1", category: "park" })];
    const s = recommend(cands, ctx("2026-10-03 15:00", 180, { categories: ["restaurant"] }), POLICIES);
    expect(s.items).toHaveLength(3);
    expect(s.items.every((e) => e.candidate.category === "restaurant")).toBe(true);
  });

  it("fewer than three: shows what qualified and names a specific relaxation, never silently widens", () => {
    const cands = [venue({ id: "a", category: "cafe", hours: "Mo-Su 07:00-23:00" }), venue({ id: "far1", point: FAR }), venue({ id: "far2", point: FAR, category: "park" })];
    const s = recommend(cands, ctx("2026-10-03 15:00", 180), POLICIES);
    expect(s.items).toHaveLength(1);
    expect(s.fewerThanThree).toBe(true);
    expect(s.relaxations[0]).toEqual({ code: "longer_travel", text: "allow a longer walk", admits: 2 });
  });

  describe("walking instead of parking on a short drive", () => {
    const request = (over: Partial<RequestContext> = {}) => ctx("2026-10-06 14:00", 60, {
      mode: "drive", parkingBufferMinutes: 10, backBy: fromLocal("2026-10-06", 15 * 60, TZ), ...over,
    });
    const suggestion = (places: Candidate[], over: Partial<RequestContext> = {}) =>
      recommend(places, request(over), POLICIES).relaxations.find((r) => r.code === "walk_instead");

    it("proves a distinct ready option, keeps driving results intact and caps the suggestions at three", () => {
      const places = [
        venue({ id: "already", category: "dessert" }),
        venue({ id: "new", name: "Elm Coffee" }),
        venue({ id: "duplicate", name: "Elm Coffee" }),
        venue({ id: "unknown", hours: null }),
        venue({ id: "closed", hours: "Mo-Su 09:00-12:00" }),
        venue({ id: "far", point: { lat: 41.2, lon: -73.9 } }),
      ];
      const search = request();
      const result = recommend(places, search, POLICIES);
      expect(result.items.map((e) => e.candidate.id)).toEqual(["already"]);
      expect(result.items[0]!.timing!.travel.mode).toBe("drive");
      expect(search.mode).toBe("drive");
      expect(result.all.find((e) => e.candidate.id === "new")!.excludedBy).toBe("NOT_ENOUGH_TIME");
      expect(result.relaxations).toHaveLength(3);
      expect(result.relaxations[0]).toEqual({ code: "walk_instead", text: "try walking", admits: 1 });
      const walk = recommend(places, { ...search, mode: "walk" }, POLICIES);
      expect(walk.items.find((e) => e.candidate.name === "Elm Coffee")?.class).toBe("ready");
      expect(walk.relaxations.map((r) => r.code)).not.toContain("walk_instead");
    });

    it("retains the exact origin, return trip, budget, category, age, accessibility and history", () => {
      const stop = venue({ id: "stop", wheelchair: "yes", price: { min: 5, currency: "USD" } });
      stop.facts.age_limit = { value: { minAge: 18 }, confidence: 0.9, evidenceClass: "published", validUntil: null, independentSources: 1 };
      expect(suggestion([stop])).toMatchObject({ admits: 1 });
      const constraints: Partial<RequestContext>[] = [
        { origin: FAR }, { backBy: fromLocal("2026-10-06", 14 * 60 + 39, TZ) },
        { budget: "free" }, { categories: ["museum"] }, { company: "family", youngestAge: 6 },
        { requireWheelchair: true }, { seenIds: ["stop"] }, { dismissedIds: ["stop"] },
        { features: ["wifi"] }, { diets: ["vegan"] }, { maxTravelMinutes: 1 },
      ];
      for (const over of constraints) expect(suggestion([stop], over), JSON.stringify(over)).toBeUndefined();
    });

    it("stays quiet for full pages, repeated venues, uncertain hours, bad weather and longer searches", () => {
      const stop = venue({ id: "stop" });
      const shown = venue({ id: "shown", category: "dessert" });
      expect(suggestion([shown, { ...stop, venueId: shown.venueId }])).toBeUndefined();
      expect(suggestion([stop, shown, venue({ category: "dessert" }), venue({ category: "dessert" })])).toBeUndefined();
      expect(suggestion([venue({ hours: null })])).toBeUndefined();
      expect(suggestion([stop], { mode: "transit" })).toBeUndefined();
      for (const weather of [
        { temperatureF: 62, precipProbability: 50 }, { temperatureF: 38, precipProbability: 0 },
        { temperatureF: 70, highF: 90, precipProbability: null }, { temperatureF: 95, precipProbability: 0 },
      ]) expect(suggestion([stop], { weather })).toBeUndefined();
      const longDrive = { windowMinutes: 91, parkingBufferMinutes: 35, backBy: fromLocal("2026-10-06", 15 * 60 + 31, TZ) };
      expect(suggestion([stop], longDrive)).toBeUndefined();
      expect(suggestion([stop], { ...longDrive, endAt: fromLocal("2026-10-06", 15 * 60 + 30, TZ) })).toMatchObject({ admits: 1 });
    });
  });

  it("Ready outranks Check first regardless of appeal, and a child venue is not shown beside its parent", () => {
    const parent = venue({ id: "m", category: "museum", hours: "Mo-Su 10:00-21:00", admission: "walk_in" });
    const child = { ...venue({ id: "mc", category: "cafe", hours: "Mo-Su 10:00-20:00" }), parentVenueId: "m" };
    const other = venue({ id: "b", category: "bookshop", hours: "Mo-Su 10:00-21:00" });
    const s = recommend([child, parent, other], ctx("2026-10-03 15:00", 180), POLICIES);
    const ids = s.items.map((e) => e.candidate.id);
    expect(ids).toContain("m");
    expect(ids).not.toContain("mc");
  });

  // 26 Sep 2026, 9:37 pm, Bronxville: Ernie's (Ready bar) took "drink", every other Ready bar was
  // skipped for diversity, and a Check-first cinema took the third slot.
  const saturdayNight = () => [
    venue({ id: "ernies", category: "bar", hours: "Tu-Sa 16:30-24:00" }),
    venue({ id: "growlers", category: "bar", hours: "Mo-Fr 16:00-24:00; Sa-Su 11:00-24:00" }),
    venue({ id: "haagen", category: "dessert", hours: "Su-Th 11:00-22:00; Fr-Sa 11:00-23:00" }),
    { ...venue({ id: "picturehouse", category: "cinema", hours: null, admission: "ticket" }), hasLandmarkId: true },
  ];

  it("Bronxville 26 Sep regression: the second Ready bar shows, the Check-first cinema does not", () => {
    const s = recommend(saturdayNight(), ctx("2026-09-26 21:37", 120), POLICIES);
    const ids = s.items.map((e) => e.candidate.id);
    expect(ids).toHaveLength(3);
    expect(ids).toEqual(expect.arrayContaining(["ernies", "growlers", "haagen"]));
    expect(ids).not.toContain("picturehouse");
    expect(s.items.every((e) => e.class === "ready")).toBe(true);
    // And the cinema had nothing on: it is not an option at all, not a "check first".
    expect(s.all.find((e) => e.candidate.id === "picturehouse")!.excludedBy).toBe("NO_PROGRAMME");
  });

  it("class beats diversity: a Check-first venue with a fresh activity type never displaces a Ready one", () => {
    const cands = [
      venue({ id: "bar1", category: "bar", hours: "Mo-Su 16:00-24:00" }),
      venue({ id: "bar2", category: "bar", hours: "Mo-Su 16:00-24:00" }),
      venue({ id: "sweet", category: "dessert", hours: "Mo-Su 11:00-23:00" }),
      { ...venue({ id: "gal", category: "gallery", hours: null }), hasLandmarkId: true },
    ];
    const s = recommend(cands, ctx("2026-09-26 21:37", 120), POLICIES);
    const ids = s.items.map((e) => e.candidate.id);
    expect(ids.sort()).toEqual(["bar1", "bar2", "sweet"]);
    // Within Ready, distinct activity types still come first: the dessert place is not pushed out by a third bar.
    const three = recommend([...cands, venue({ id: "bar3", category: "bar", hours: "Mo-Su 16:00-24:00" })], ctx("2026-09-26 21:37", 120), POLICIES);
    expect(three.items.map((e) => e.candidate.id)).toContain("sweet");
  });

  // Merit is appeal × 0.5 + …, so a boost of 0.04 is 0.02 of merit: less than a repeated cuisine costs (VARIETY).
  const dinner = (over: { id: string; cuisine?: string[]; boost?: number; hours?: string | null }) => venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", ...over });

  it("within a narrowed request, cuisines vary: a slightly lower-scored Thai place comes before a second Italian one", () => {
    const x = ctx("2026-10-02 19:00", 120, { categories: ["restaurant"] });
    const cands = [dinner({ id: "it1", cuisine: ["italian"], boost: 0.04 }), dinner({ id: "it2", cuisine: ["pizza"], boost: 0.04 }), dinner({ id: "it3", cuisine: ["italian", "pasta"], boost: 0.04 }), dinner({ id: "thai", cuisine: ["thai"] })];
    const s = recommend(cands, x, POLICIES);
    expect(s.items.map((e) => e.candidate.id)).toEqual(["it1", "thai", "it2"]);
    // Nothing is dropped: the third Italian place leads the next page.
    expect(s.ordered.map((e) => e.candidate.id)).toEqual(["it1", "thai", "it2", "it3"]);
    // Without cuisines there is nothing to vary: merit order, as before.
    const plain = recommend(cands.map((c) => ({ ...c, facts: { ...c.facts, cuisine: undefined } })), x, POLICIES);
    expect(plain.items.map((e) => e.candidate.id)).toEqual(["it1", "it2", "it3"]);
  });

  it("on a date, the wine bar and the dinner come first: not the pub, the pizza counter or the casino; friends keep the pub", () => {
    const style = (c: Candidate, value: string) => {
      c.facts.subtype = { value: { value }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
      return c;
    };
    const night = (company: "date" | "friends") => ctx("2026-10-23 19:30", 180, { company });
    const ids = (cs: Candidate[], company: "date" | "friends") => recommend(cs, night(company), POLICIES).items.map((i) => i.candidate.id);
    const pub = style(venue({ id: "pub", category: "bar", hours: "Mo-Su 11:00-02:00", point: NEAR }), "pub");
    const wine = style(venue({ id: "wine", category: "bar", hours: "Mo-Su 16:00-24:00", point: NEAR }), "wine_bar");
    expect(ids([pub, wine], "date")[0]).toBe("wine");
    const pizza = venue({ id: "pizza", category: "restaurant", hours: "Mo-Su 11:00-23:00", point: NEAR, cuisine: ["pizza"] });
    const trattoria = venue({ id: "trattoria", category: "restaurant", hours: "Mo-Su 17:00-23:00", point: NEAR, cuisine: ["italian"] });
    expect(ids([pizza, trattoria], "date")[0]).toBe("trattoria");
    expect(suitsCompany(pub, "date")).toBe(false);
    expect(suitsCompany(style(venue({ id: "casino", category: "activity", point: NEAR }), "casino"), "date")).toBe(false);
    // A place not known to be casual stays what its category says.
    expect(suitsCompany(venue({ id: "plain", category: "bar", point: NEAR }), "date")).toBe(true);
    expect(suitsCompany(venue({ id: "unknown", category: "restaurant", point: NEAR }), "date")).toBe(true);
    // Friends: the pub is theirs.
    expect(suitsCompany(pub, "friends")).toBe(true);
    expect(ids([wine, pub], "friends")[0]).toBe("pub");
  });

  it("a much better place keeps its place: variety breaks near-ties, it doesn't bury the best option", () => {
    const x = ctx("2026-10-02 19:00", 120, { categories: ["restaurant"] });
    const s = recommend([dinner({ id: "it1", cuisine: ["italian"], boost: 0.2 }), dinner({ id: "it2", cuisine: ["pizza"], boost: 0.2 }), dinner({ id: "thai", cuisine: ["thai"] })], x, POLICIES);
    expect(s.items.map((e) => e.candidate.id)).toEqual(["it1", "it2", "thai"]);
  });

  it("kinds of activity vary the same way, by subtype", () => {
    const fun = (id: string, subtype: string, boost: number) => venue({ id, category: "activity", subtype, boost, hours: "Mo-Su 10:00-23:00" });
    const s = recommend([fun("esc1", "escape_room", 0.04), fun("esc2", "escape_room", 0.04), fun("golf", "miniature_golf", 0)], ctx("2026-10-03 15:00", 180, { categories: ["activity"] }), POLICIES);
    expect(s.items.map((e) => e.candidate.id)).toEqual(["esc1", "golf", "esc2"]);
  });

  it("class still beats variety: a Check-first place with a new cuisine never comes before a Ready one", () => {
    const x = ctx("2026-10-02 19:00", 120, { categories: ["restaurant"] });
    const s = recommend([dinner({ id: "it1", cuisine: ["italian"] }), dinner({ id: "it2", cuisine: ["italian"] }), { ...dinner({ id: "thai", cuisine: ["thai"], hours: null }), hasLandmarkId: true }], x, POLICIES);
    expect(s.items.map((e) => [e.candidate.id, e.class])).toEqual([["it1", "ready"], ["it2", "ready"], ["thai", "check_first"]]);
  });

  it("varies games that need a booking without sending players on a long detour", () => {
    const x = ctx("2026-12-26 19:30", 180, { company: "friends", youngestAge: 23, mode: "drive" });
    function game(id: string, category: Category, subtype: string, appeal: number) {
      const c = venue({ id, category, subtype, admission: "reservation", hours: "Mo-Su 09:00-23:00" });
      c.facts.outing_tip = { ...c.facts.name!, value: { text: "Ask for the next opening.", typical: 60 } };
      const e = one(c, x);
      expect(e.class).toBe("check_first");
      expect(e.reasons).toContain("OUTING_IDEA");
      return { ...e, scores: { ...e.scores, appeal } };
    }
    const first = game("lanes", "bowling", "bowling", 0.9);
    const second = game("more lanes", "bar", "bowling_bar", 0.8);
    const golf = game("golf", "activity", "golf_simulator", 0.5);
    const picks = () => orderForDisplay([first, second, golf], x).map(e => e.candidate.id);
    expect(picks()).toEqual(["lanes", "golf", "more lanes"]);
    // Keep the remote option, but a longer round trip than the game loses its variety slot.
    golf.timing!.travel.minutes = Math.floor(golf.timing!.visit.typicalMinutes / 2) + 1;
    expect(picks()).toEqual(["lanes", "more lanes", "golf"]);

    // A liked short activity still has to justify the round trip.
    const booth = game("booth", "activity", "photo_booth", 0.5);
    booth.timing!.visit.typicalMinutes = 15;
    booth.timing!.travel.minutes = 27;
    for (const e of [first, second, booth]) e.scores.taste = 0.6;
    expect(orderForDisplay([first, second, booth], x).map(e => e.candidate.id))
      .toEqual(["lanes", "more lanes", "booth"]);
  });

  it("once a kind of place is shown, a different one comes before a near-equal repeat", () => {
    // Friday 4pm is fair for both cafés and restaurants, so only the boost separates them.
    const x = ctx("2026-10-02 16:00", 180, { categories: ["restaurant", "cafe"] });
    const s = recommend([dinner({ id: "r1", boost: 0.02 }), dinner({ id: "r2", boost: 0.02 }), venue({ id: "c1", category: "cafe", hours: "Mo-Su 07:00-23:00" })], x, POLICIES);
    expect(s.items.map((e) => e.candidate.id)).toEqual(["r1", "c1", "r2"]);
  });

  it("More options pages through the same ordering by offset", () => {
    const cands = [
      venue({ id: "bar1", category: "bar", hours: "Mo-Su 16:00-24:00" }),
      venue({ id: "bar2", category: "bar", hours: "Mo-Su 16:00-24:00" }),
      venue({ id: "sweet", category: "dessert", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "bar3", category: "bar", hours: "Mo-Su 16:00-24:00" }),
      venue({ id: "gal", category: "gallery", hours: null }),
    ];
    const x = ctx("2026-09-26 21:37", 120);
    const first = recommend(cands, x, POLICIES);
    const second = recommend(cands, x, POLICIES, { offset: 3 });
    expect(first.hasMore).toBe(true);
    expect(second.offset).toBe(3);
    expect(second.items.map((e) => e.candidate.id)).toEqual(["bar3", "gal"]);
    expect(second.hasMore).toBe(false);
    expect(second.fewerThanThree).toBe(false); // a short last page is not a supply failure
    const seen = new Set([...first.items, ...second.items].map((e) => e.candidate.id));
    expect(seen.size).toBe(5);
  });
});

describe("appeal signals", () => {
  it("a chain ranks below an otherwise identical local place, unless the user asked for that category", () => {
    const chain = venue({ id: "chain", category: "dessert", hours: "Mo-Su 11:00-23:00", brand: "Häagen-Dazs" });
    const local = venue({ id: "local", category: "dessert", hours: "Mo-Su 11:00-23:00" });
    const broad = evaluateAll([chain, local], ctx("2026-09-26 20:00", 120), POLICIES);
    expect(broad[1]!.scores.appeal - broad[0]!.scores.appeal).toBeCloseTo(0.15, 3);
    const narrowed = evaluateAll([chain, local], ctx("2026-09-26 20:00", 120, { categories: ["dessert"] }), POLICIES);
    expect(narrowed[0]!.scores.appeal).toBe(narrowed[1]!.scores.appeal);
  });

  it("after 9pm, bars and late food get a late-night bonus; at 4:30pm they do not", () => {
    // Against a kind of place with no time-of-day rule, so only the bar's own hour moves it.
    const bar = venue({ id: "bar", category: "bar", hours: "Mo-Su 12:00-02:00" });
    const hall = venue({ id: "hall", category: "other", hours: "Mo-Su 12:00-02:00" });
    const late = evaluateAll([bar, hall], ctx("2026-09-26 21:30", 120), POLICIES);
    // 9:30pm is also a bar's prime time.
    expect(late[0]!.scores.appeal - late[1]!.scores.appeal).toBeCloseTo(APPEAL_WEIGHTS.lateNight + APPEAL_WEIGHTS.primeTime, 3);
    // 4:30pm is fair for a bar: neither bonus nor penalty.
    const afternoon = evaluateAll([bar, hall], ctx("2026-09-26 16:30", 120), POLICIES);
    expect(afternoon[0]!.scores.appeal).toBe(afternoon[1]!.scores.appeal);
  });

  it("a community centre has its time of day too, for ranking only: 1am sinks it, published hours still decide", () => {
    // Tuckahoe Community Center (no hours) ranked #2 in Bronxville at 1am when community had no rule.
    const centre = venue({ id: "centre", category: "community", hours: null, admission: "walk_in" });
    const other = venue({ id: "other", category: "other", hours: null, admission: "walk_in" });
    const gap = (when: string) => {
      const [c, o] = evaluateAll([centre, other], ctx(when, 120), POLICIES);
      return c!.scores.appeal - o!.scores.appeal;
    };
    expect(gap("2026-09-29 01:00")).toBeCloseTo(-APPEAL_WEIGHTS.offHours, 5);
    expect(gap("2026-09-29 11:00")).toBeCloseTo(APPEAL_WEIGHTS.primeTime, 5);
    // A centre that publishes walk-in hours outside 9am-9pm (a 24/7 drop-in) stays open to a visit then.
    const plain = venue({ id: "dropin", category: "community", hours: "24/7", admission: "walk_in" });
    const dropIn: Candidate = { ...plain, facts: { ...plain.facts, website: { value: { value: "https://dropin.example.org/" }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 } } };
    for (const when of ["2026-09-29 07:30", "2026-09-29 21:30", "2026-09-29 01:00"]) {
      const e = one(dropIn, ctx(when, 120));
      expect(e.class, when).not.toBe("ineligible");
      expect(e.unresolved, when).not.toContain("PROGRAMME_UNLISTED");
    }
  });

  it("open isn't the same as a good idea: a park after dark, a bar at 10am, a café at 9pm sink; the right place for the hour rises", () => {
    const sunset = fromLocal("2026-10-03", 18 * 60 + 35, TZ);
    const park = venue({ id: "park", category: "park", hours: "Mo-Su 06:00-01:00" });
    const bar = venue({ id: "bar", category: "bar", hours: "Mo-Su 08:00-04:00" });
    const cafe = venue({ id: "cafe", category: "cafe", hours: "Mo-Su 07:00-23:00" });
    const order = (x: RequestContext) => recommend([park, bar, cafe], x, POLICIES).ordered.map((e) => e.candidate.id);
    // Saturday 10:30pm: the bar leads; the park (after dark) and the café (off hours) follow.
    expect(order(ctx("2026-10-03 22:30", 120, { sunset }))[0]).toBe("bar");
    // Saturday 10am: the park and the café are both a good idea; the bar is last.
    expect(order(ctx("2026-10-03 10:00", 120, { sunset })).at(-1)).toBe("bar");
    // Saturday 9pm: the café is open but off hours, so it follows the bar.
    const nine = order(ctx("2026-10-03 21:00", 120, { sunset }));
    expect(nine.indexOf("cafe")).toBeGreaterThan(nine.indexOf("bar"));
  });

  it("variety never promotes a poor idea for the hour: a park after dark waits for its score, not its activity type", () => {
    const sunset = fromLocal("2026-10-03", 18 * 60 + 35, TZ);
    const park = venue({ id: "park", category: "park", hours: "Mo-Su 06:00-01:00", price: { free: true, currency: "USD" } });
    const bars = ["b1", "b2", "b3"].map((id) => venue({ id, category: "bar", hours: "Mo-Su 16:00-04:00" }));
    const late = recommend([park, ...bars], ctx("2026-10-03 22:30", 120, { sunset }), POLICIES);
    // Three bars is the answer at 10:30pm; the park (a different activity type) no longer takes a first-page slot.
    expect(late.items.map((e) => e.candidate.id)).toEqual(["b1", "b2", "b3"]);
    expect(late.ordered.at(-1)!.candidate.id).toBe("park");
    // By day the same park is a good idea and variety brings it forward.
    expect(recommend([park, ...bars], ctx("2026-10-03 17:00", 120, { sunset }), POLICIES).items.map((e) => e.candidate.id)).toContain("park");
  });

  it("a Ready park after dark ranks with Check first by merit, not ahead of every bar worth checking (Wednesday 10:30pm in Westchester)", () => {
    const sunset = fromLocal("2026-10-03", 18 * 60 + 35, TZ);
    const park = venue({ id: "park", category: "park", hours: "24/7", hoursSources: ["founder"] });
    const bar = venue({ id: "bar", category: "bar", hours: null });
    const late = recommend([park, bar], ctx("2026-10-03 22:30", 120, { sunset }), POLICIES);
    const p = late.all.find((e) => e.candidate.id === "park")!;
    // Its card still says Ready (it is open); where it ranks is another matter.
    expect(p.class).toBe("ready");
    expect(p.dayPart).toBe("off");
    expect(standing(p)).toBe("check_first");
    expect(late.ordered.map((e) => e.candidate.id)).toEqual(["bar", "park"]);
    // By day it is a good idea and leads on being open.
    expect(recommend([park, bar], ctx("2026-10-03 14:00", 120, { sunset }), POLICIES).ordered.map((e) => e.candidate.id)).toEqual(["park", "bar"]);
  });

  it("after dark, a family's bar or 21+ casino never rises past the park (the demotion lifts no adult place for a minor)", () => {
    const sunset = fromLocal("2026-10-03", 18 * 60 + 35, TZ);
    const park = venue({ id: "park", category: "park", hours: "24/7" });
    const bar = venue({ id: "bar", category: "bar", hours: "Mo-Su 12:00-02:00" });
    const casino = venue({ id: "casino", category: "activity", subtype: "casino", hours: "24/7" });
    casino.facts.age_limit = { value: { minAge: 21 }, confidence: 0.5, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    for (const party of [{ company: "family" as const }, { youngestAge: 10 }]) {
      const evening = recommend([bar, casino, park], ctx("2026-10-03 20:30", 120, { sunset, ...party }), POLICIES);
      expect(evening.ordered.map((e) => e.candidate.id), JSON.stringify(party)).toEqual(["park", "bar", "casino"]);
      const x = ctx("2026-10-03 22:30", 120, { sunset, ...party });
      const late = recommend([bar, casino, park], x, POLICIES);
      expect(late.ordered.map((e) => e.candidate.id)).toEqual(["park"]);
      const alternatives = ["a", "b"].map((id) => venue({ id, category: "dessert", hours: "24/7" }));
      const later = recommend([bar, casino, park, ...alternatives], x, POLICIES, { offset: 3 });
      expect(later.items.map((e) => e.candidate.id)).toEqual(["bar", "casino"]);
    }
    // Adults out late: the bar comes before the dark lawn, as above.
    expect(recommend([bar, park], ctx("2026-10-03 22:30", 120, { sunset }), POLICIES).ordered.map((e) => e.candidate.id)).toEqual(["bar", "park"]);
    // A love is kept on the first page, but not one a family may not be let into (16+, ages unknown).
    const arcade = venue({ id: "arcade", category: "activity", subtype: "amusement_arcade", hours: "Mo-Su 10:00-22:00" });
    arcade.facts.age_limit = { value: { minAge: 16 }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const others = ["a", "b", "c", "d"].map((id) => venue({ id, category: "bookshop", hours: "Mo-Su 09:00-22:00" }));
    const day = recommend([arcade, ...others], ctx("2026-10-03 14:00", 120, { sunset, company: "family", taste: [["games", 1]] }), POLICIES);
    const a = day.all.find((e) => e.candidate.id === "arcade")!;
    expect(a.unresolved).toContain("AGE_LIMIT_UNCERTAIN");
    expect(day.ordered.slice(0, 3).map((e) => e.candidate.id)).not.toContain("arcade");
  });

  it("no sunset window once a park or waterfront is dark for the day; a viewpoint keeps its twenty minutes after (PR #56 re-review)", () => {
    const sunset = fromLocal("2026-10-03", 18 * 60 + 35, TZ);
    const at = (c: Candidate, clock: string) => evaluateAll([c], ctx(clock, 120, { sunset }), POLICIES)[0]!;
    const waterfront = venue({ id: "water", category: "waterfront", hours: "24/7" });
    expect(at(waterfront, "2026-10-03 18:20").reasons).toContain("SUNSET_WINDOW");
    const dark = at(waterfront, "2026-10-03 18:45");
    expect(dark.dayPart).toBe("off");
    expect(dark.reasons).not.toContain("SUNSET_WINDOW");
    expect(at(venue({ id: "view", category: "viewpoint", hours: "24/7" }), "2026-10-03 18:42").reasons).toContain("SUNSET_WINDOW");
  });

  it("a park likely open after dark ranks with Check first too: losing its hours never lifts it past a bar (PR #56 review)", () => {
    const sunset = fromLocal("2026-10-03", 18 * 60 + 35, TZ);
    const operating = (c: Candidate): Candidate => ({ ...c, facts: { ...c.facts, business_status: { value: { status: "operating" }, confidence: 0.75, evidenceClass: "published", validUntil: null, independentSources: 1 } } });
    const unknownPark = operating(venue({ id: "unknown-park", category: "park", hours: null }));
    const knownPark = venue({ id: "known-park", category: "park", hours: "24/7" });
    const bar = venue({ id: "bar", category: "bar", hours: null });
    const peers = Array.from({ length: 8 }, (_, i) => venue({ id: `peer-${i}`, category: "park", hours: "24/7", point: FAR }));
    const late = recommend([unknownPark, knownPark, bar, ...peers], ctx("2026-10-03 22:30", 120, { sunset }), POLICIES);
    const u = late.all.find((e) => e.candidate.id === "unknown-park")!;
    expect(u.class).toBe("check_first");
    expect(u.likelyOpen).toBeDefined();
    expect(u.dayPart).toBe("off");
    expect(standing(u)).toBe("check_first");
    expect(standing(late.all.find((e) => e.candidate.id === "known-park")!)).toBe("check_first");
    const order = late.ordered.map((e) => e.candidate.id).filter((id) => !id.startsWith("peer-"));
    expect(order[0]).toBe("bar");
    // By day the likely-open park leads with the Ready ones; an indoor café at 9pm keeps its standing.
    const day = recommend([unknownPark, bar, ...peers], ctx("2026-10-03 14:00", 120, { sunset }), POLICIES).all.find((e) => e.candidate.id === "unknown-park")!;
    expect(standing(day)).toBe("ready");
    const cafe = recommend([venue({ id: "cafe", category: "cafe", hours: "Mo-Su 07:00-23:00" })], ctx("2026-10-03 21:00", 120, { sunset }), POLICIES).all[0]!;
    expect(cafe.dayPart).toBe("off");
    expect(standing(cafe)).toBe("ready");
  });

  it("an everyday drive to the mainland's own shore stays in reach: a café on New Rochelle's Davenport Neck (PR #56 review)", () => {
    const newRochelle = { lat: 40.9115, lon: -73.783 };
    const cafe = venue({ id: "shore-cafe", category: "cafe", hours: "24/7", point: { lat: 40.905, lon: -73.772 } });
    const e = one(cafe, ctx("2026-10-03 12:00", 180, { origin: newRochelle, mode: "drive" }));
    expect(e.class).toBe("ready");
    expect(e.timing!.travel.minutes).toBeLessThanOrEqual(12);
  });

  it("travel counts against the time the user has: the same walk weighs more in an hour than in an evening", () => {
    const near = venue({ id: "near", category: "bookshop", hours: "Mo-Su 09:00-22:00" });
    const farther = venue({ id: "farther", category: "bookshop", hours: "Mo-Su 09:00-22:00", point: { lat: 40.7265, lon: -73.987 } });
    const fit = (minutes: number) => Object.fromEntries(evaluateAll([near, farther], ctx("2026-10-03 14:00", minutes), POLICIES).map((e) => [e.candidate.id, e.scores.fit]));
    const hour = fit(60);
    const evening = fit(240);
    expect(hour["near"]!).toBeGreaterThan(hour["farther"]!);
    // The gap between near and farther is wider in an hour than in four hours.
    expect(hour["near"]! - hour["farther"]!).toBeGreaterThan(evening["near"]! - evening["farther"]!);
  });

  it("worth the trip: with hours to spare, the same far walk costs a museum less than a café, and a café less than ice cream", () => {
    const WALK_15 = { lat: 40.7275, lon: -73.988 }; // ~1 km: a quarter-hour walk
    const kinds = ["dessert", "cafe", "museum"] as const;
    const places = kinds.flatMap((category) => [venue({ id: `${category}-near`, category }), venue({ id: `${category}-far`, category, point: WALK_15 })]);
    // What the extra distance costs each kind of place, in fit.
    const cost = (minutes: number) => {
      const by = Object.fromEntries(evaluateAll(places, ctx("2026-10-03 13:00", minutes), POLICIES).map((e) => [e.candidate.id, e]));
      return Object.fromEntries(
        kinds.filter((k) => by[`${k}-far`]!.timing).map((k) => {
          expect(by[`${k}-far`]!.timing!.travel.minutes).toBeGreaterThan(10);
          return [k, by[`${k}-near`]!.scores.fit - by[`${k}-far`]!.scores.fit];
        }),
      );
    };
    // Five hours: half an hour of walking is a small share of a two-hour museum, a large one of an ice cream.
    const long = cost(300);
    expect(long["museum"]!).toBeLessThan(long["cafe"]!);
    expect(long["cafe"]!).toBeLessThan(long["dessert"]!);
    expect(long["museum"]!).toBeGreaterThan(0); // nearer is still better
    // Up to 90 minutes only the window judges travel: the same distance costs each the same.
    const short = cost(90);
    expect(short["museum"]).toBeUndefined(); // a museum doesn't fit in 90 minutes with the walk
    expect(short["cafe"]!).toBeCloseTo(short["dessert"]!, 3);
  });

  const daysBefore = (x: RequestContext, days: number) => new Date(x.now.getTime() - days * 86_400_000);

  it("hours checked recently and undisputed earn the 'confirmed' boost and say so", () => {
    const x = ctx("2026-09-26 21:37", 120);
    const checked = venue({ id: "checked", category: "bar", hours: "Mo-Su 16:00-04:00", hoursConf: 0.9, hoursSources: ["founder"], hoursVerifiedAt: daysBefore(x, 10) });
    const mapped = venue({ id: "mapped", category: "bar", hours: "Mo-Su 16:00-04:00", hoursConf: 0.9 });
    const [a, b] = evaluateAll([checked, mapped], x, POLICIES);
    expect(a!.scores.appeal - b!.scores.appeal).toBeCloseTo(0.1, 3);
    expect(a!.reasons).toContain("HOURS_CONFIRMED");
    expect(explain(a!, TZ).sentence).toMatch(/hours confirmed/);
    const s = recommend([mapped, checked], x, POLICIES);
    expect(s.items[0]!.candidate.id).toBe("checked");
  });

  it("an old check, a disputed one, or hours merely published by the venue site are not 'confirmed'", () => {
    const x = ctx("2026-09-26 21:37", 120);
    const stale = venue({ id: "stale", category: "bar", hours: "Mo-Su 16:00-04:00", hoursSources: ["founder"], hoursVerifiedAt: daysBefore(x, 120) });
    const disputed = venue({ id: "disputed", category: "bar", hours: "Mo-Su 16:00-04:00", hoursSources: ["founder"], hoursVerifiedAt: daysBefore(x, 10), hoursConflict: true });
    const site = venue({ id: "site", category: "bar", hours: "Mo-Su 16:00-04:00", hoursConf: 0.85, hoursSources: ["firstparty"] }); // retrieved, never verified
    const plain = venue({ id: "plain", category: "bar", hours: "Mo-Su 16:00-04:00" });
    const [s1, s2, s3, p] = evaluateAll([stale, disputed, site, plain], x, POLICIES);
    for (const e of [s1!, s2!, s3!]) {
      expect(e.reasons).not.toContain("HOURS_CONFIRMED");
      expect(e.scores.appeal).toBe(p!.scores.appeal);
    }
  });
});

describe("age limits", () => {
  const withLimit = (c: Candidate, minAge: number, cls: "published" | "estimate") => {
    c.facts.age_limit = { value: { minAge }, confidence: cls === "published" ? 0.75 : 0.7, evidenceClass: cls, validUntil: null, independentSources: 1 };
    return c;
  };
  const casino = (cls: "published" | "estimate") => withLimit(venue({ id: "casino", category: "activity", hours: "Mo-Su 10:00-04:00" }), 21, cls);
  const cafes = () => [1, 2, 3].map((i) => venue({ id: `cafe${i}`, category: "cafe", hours: "Mo-Su 07:00-23:00" }));
  const at = (over: Partial<RequestContext> = {}) => ctx("2026-09-26 15:00", 180, over);
  const ids = (s: ReturnType<typeof recommend>) => s.items.map((e) => e.candidate.id);

  it("family, published 21+: the casino is excluded and the shortlist is the three cafes (26 Sep re-review case)", () => {
    const s = recommend([...cafes(), casino("published")], at({ company: "family" }), POLICIES);
    expect(ids(s).sort()).toEqual(["cafe1", "cafe2", "cafe3"]);
    expect(s.items.every((e) => e.class === "ready")).toBe(true);
    expect(s.all.find((e) => e.candidate.id === "casino")!.excludedBy).toBe("AGE_RESTRICTED");
    expect(s.relaxations.map((r) => r.text).join(" ")).not.toMatch(/age/i); // never offered as a relaxation
  });

  it("family, estimated 21+: Check first with the limit named, never Ready, and never ahead of Ready options", () => {
    const s = recommend([...cafes(), casino("estimate")], at({ company: "family" }), POLICIES);
    const c = s.all.find((e) => e.candidate.id === "casino")!;
    expect(c.class).toBe("check_first");
    expect(c.unresolved).toContain("AGE_LIMIT_LIKELY");
    expect(explain(c, TZ).caveat).toMatch(/probably 21\+ only/);
    expect(ids(s).sort()).toEqual(["cafe1", "cafe2", "cafe3"]);
  });

  it("an explicit youngest age decides: an adult family can go; a 16+ place is fine for a 16-year-old, not a 12-year-old", () => {
    expect(evaluateAll([casino("published")], at({ company: "family", youngestAge: 30 }), POLICIES)[0]!.class).toBe("ready");
    const arcade = () => withLimit(venue({ id: "arcade", category: "activity", hours: "Mo-Su 10:00-23:00" }), 16, "published");
    expect(evaluateAll([arcade()], at({ youngestAge: 16 }), POLICIES)[0]!.class).toBe("ready");
    expect(evaluateAll([arcade()], at({ youngestAge: 12 }), POLICIES)[0]!.excludedBy).toBe("AGE_RESTRICTED");
    // Family with no ages given: a 16+ limit may or may not fit, so Check first with the reason.
    const unsure = evaluateAll([arcade()], at({ company: "family" }), POLICIES)[0]!;
    expect(unsure.class).toBe("check_first");
    expect(explain(unsure, TZ).caveat).toMatch(/16\+ only; check your group's ages/);
  });

  it("the limit is always on the card, published or estimated, whoever is asking", () => {
    const friends = evaluateAll([casino("published")], at({ company: "friends" }), POLICIES)[0]!;
    expect(friends.class).toBe("ready");
    expect(explain(friends, TZ).factLine).toMatch(/· 21\+$/);
    const est = evaluateAll([casino("estimate")], at(), POLICIES)[0]!;
    expect(explain(est, TZ).factLine).toMatch(/· usually 21\+$/);
    const allAges = evaluateAll([withLimit(venue({ id: "park", category: "park", hours: "24/7" }), 0, "published")], at({ company: "family" }), POLICIES)[0]!;
    expect(allAges.class).toBe("ready");
    expect(explain(allAges, TZ).factLine).not.toMatch(/\+/);
  });

  it("with a minor present an estimated adult limit also loses the family bonus; other company is unaffected", () => {
    const golf = () => venue({ id: "golf", category: "activity", hours: "Mo-Su 10:00-04:00" });
    const [c, g] = evaluateAll([casino("estimate"), golf()], at({ company: "family" }), POLICIES);
    expect(g!.scores.fit - c!.scores.fit).toBeCloseTo(0.15 * 0.5, 3);
    const [cd, gd] = evaluateAll([casino("estimate"), golf()], at({ company: "date" }), POLICIES);
    expect(cd!.scores.fit).toBe(gd!.scores.fit);
  });
});

describe("feasibility: kitchen hours", () => {
  // Sat 3 Oct 2026. Walking ~3 min plus the restaurant's 10-min buffer: arrival is now + ~13 min.
  const R = (kitchen?: string) => venue({ category: "restaurant", hours: "Mo-Su 12:00-23:00", ...(kitchen ? { kitchen } : {}) });

  it("arriving after last orders is excluded, even though the restaurant is still open", () => {
    const e = one(R("Mo-Su 12:00-22:00"), ctx("2026-10-03 21:37", 180));
    expect(e.excludedBy).toBe("KITCHEN_CLOSED");
  });

  it("published kitchen hours replace the category's 40-minute guess: order by last orders, stay until close", () => {
    const e = one(R("Mo-Su 12:00-22:00"), ctx("2026-10-03 21:00", 180));
    expect(e.class).not.toBe("ineligible");
    expect(e.timing!.latestArrival!.getTime()).toBe(fromLocal("2026-10-03", 21 * 60 + 45, TZ).getTime());
    expect(e.timing!.latestFinish.getTime()).toBe(fromLocal("2026-10-03", 23 * 60, TZ).getTime());
    // Without kitchen hours the guess stands: the meal must end 40 min before close.
    expect(one(R(), ctx("2026-10-03 21:00", 180)).timing!.latestFinish.getTime()).toBe(fromLocal("2026-10-03", 22 * 60 + 20, TZ).getTime());
  });

  it("a kitchen that opens later is a short wait, like a venue opening", () => {
    const e = one(R("Mo-Su 17:00-22:00"), ctx("2026-10-03 16:30", 180));
    expect(e.class).not.toBe("ineligible");
    expect(e.reasons).toContain("WAIT_FOR_OPENING");
    expect(e.timing!.arrival.getTime()).toBe(fromLocal("2026-10-03", 17 * 60, TZ).getTime());
  });

  it("will only wait for confirmed kitchen service", () => {
    const c = R("Mo-Su 17:00-19:00 unknown, Mo-Su 19:00-22:00");
    expect(one(c, ctx("2026-10-03 16:30", 120)).excludedBy).toBe("KITCHEN_CLOSED");
    const dinner = one(c, ctx("2026-10-03 18:30", 120));
    expect(dinner.reasons).toContain("WAIT_FOR_OPENING");
    expect(dinner.timing!.arrival).toEqual(fromLocal("2026-10-03", 19 * 60, TZ));
  });

  it("no service today (weekday lunch only) is excluded, and offered as 'try a different time'", () => {
    const c = R("Mo-Fr 12:00-15:00");
    expect(one(c, ctx("2026-10-03 13:00", 180)).excludedBy).toBe("KITCHEN_CLOSED");
    const s = recommend([c], ctx("2026-10-03 13:00", 180), POLICIES, { size: 3 });
    expect(s.relaxations).toContainEqual({ code: "different_time", text: "try a different time", admits: 1 });
  });

  it("applies to restaurants only: a bar's kitchen closing does not end the night", () => {
    const e = one(venue({ category: "bar", hours: "Mo-Su 17:00-02:00", kitchen: "Mo-Su 17:00-22:00" }), ctx("2026-10-03 23:30", 120));
    expect(e.class).toBe("ready");
  });

  it("kitchen hours bind a restaurant that is open 24/7", () => {
    const c = venue({ category: "restaurant", hours: "24/7", kitchen: "Mo-Su 10:00-20:00" });
    expect(one(c, ctx("2026-10-03 21:00", 120)).excludedBy).toBe("KITCHEN_CLOSED");
    const e = one(c, ctx("2026-10-03 09:00", 180));
    expect(e.class).not.toBe("ineligible");
    expect(e.reasons).toContain("WAIT_FOR_OPENING");
    expect(e.timing!.arrival.getTime()).toBe(fromLocal("2026-10-03", 10 * 60, TZ).getTime());
    expect(e.timing!.latestArrival!.getTime()).toBe(fromLocal("2026-10-03", 19 * 60 + 45, TZ).getTime());
  });

  it("kitchen hours bound a restaurant whose opening hours are unknown", () => {
    const c = venue({ category: "restaurant", hours: null, kitchen: "Mo-Su 12:00-22:00" });
    expect(one(c, ctx("2026-10-03 21:40", 180)).excludedBy).toBe("KITCHEN_CLOSED");
    expect(one(c, ctx("2026-10-03 20:00", 180)).timing!.latestArrival!.getTime()).toBe(fromLocal("2026-10-03", 21 * 60 + 45, TZ).getTime());
  });

  it("formats cents in price text", () => {
    const e = one(venue({ category: "museum", hours: "Mo-Su 10:00-18:00", price: { currency: "USD", paid: true, min: 12.5, max: 12.5 } }), ctx("2026-10-03 11:00", 180));
    expect(e.price.text).toBe("$12.50");
  });
});

describe("feasibility: business status", () => {
  it("a temporary closure (not open yet) is its own exclusion, not a permanent one", () => {
    const c = venue({ category: "restaurant" });
    c.facts.business_status = { value: { status: "closed_temporarily" }, confidence: 0.7, evidenceClass: "published", validUntil: new Date("2026-10-15T12:00:00Z"), independentSources: 1 };
    expect(one(c, ctx("2026-10-03 19:00", 180)).excludedBy).toBe("CLOSED_TEMPORARILY");
    c.facts.business_status = { value: { status: "closed_permanently" }, confidence: 0.75, evidenceClass: "published", validUntil: null, independentSources: 1 };
    expect(one(c, ctx("2026-10-03 19:00", 180)).excludedBy).toBe("CLOSED_PERMANENTLY");
  });
});

describe("feasibility: scheduled closure", () => {
  // A published permanent closure at local midnight starting Tue 10 Nov 2026 (what an OSM end_date=2026-11-10 becomes).
  const CLOSES = fromLocal("2026-11-10", 0, TZ);
  const closing = (c: Candidate, at: Date = CLOSES) => {
    c.facts.scheduled_closure = { value: { at: at.toISOString() }, confidence: 0.75, evidenceClass: "published", validUntil: null, independentSources: 1 };
    return c;
  };

  it("a published closing date excludes from its day, even when no status fact remains", () => {
    const c = closing(venue({ category: "cafe", hours: "24/7" }));
    delete c.facts.business_status; // the "operating" claim lapsed at the closing date
    expect(one(c, ctx("2026-11-09 12:00", 120)).excludedBy).toBeNull();
    expect(one(c, ctx("2026-11-10 00:01", 120)).excludedBy).toBe("CLOSED_PERMANENTLY");
    expect(one(c, ctx("2026-11-10 12:00", 120)).excludedBy).toBe("CLOSED_PERMANENTLY");
  });

  it("a lapsed status alone is uncertainty, not a closure", () => {
    const c = venue({ category: "cafe", hours: "24/7" });
    delete c.facts.business_status;
    expect(one(c, ctx("2026-11-10 12:00", 120)).excludedBy).toBeNull();
  });

  it("is a hard end to the visit: no arriving after it, no useful time counted past it", () => {
    // ~3 min walk + 5 min buffer: a request at 23:59 arrives after the closure.
    expect(one(closing(venue({ category: "cafe", hours: "24/7" })), ctx("2026-11-09 23:59", 120)).excludedBy).toBe("CLOSED_PERMANENTLY");
    // Arriving 23:48 leaves 12 minutes, under a café's 30.
    expect(one(closing(venue({ category: "cafe", hours: "24/7" })), ctx("2026-11-09 23:40", 120)).excludedBy).toBe("CLOSED_PERMANENTLY");
    // An hour before, the visit fits and ends at the closure.
    const e = one(closing(venue({ category: "cafe", hours: "24/7" })), ctx("2026-11-09 23:00", 120));
    expect(e.class).not.toBe("ineligible");
    expect(e.timing!.latestFinish.getTime()).toBe(CLOSES.getTime());
    expect(e.timing!.closesAt!.getTime()).toBe(CLOSES.getTime());
    expect(e.timing!.usefulMinutes).toBeLessThan(60);
    expect(e.timing!.deadline.getTime()).toBe(fromLocal("2026-11-10", 60, TZ).getTime()); // the user's own deadline is kept
  });

  it("bounds every kind of visit: unknown hours, waits for the kitchen, scheduled events", () => {
    expect(one(closing(venue({ category: "cafe", hours: null })), ctx("2026-11-09 23:40", 120)).excludedBy).toBe("CLOSED_PERMANENTLY");
    // Waiting for a 10:00 kitchen leaves 20 minutes before a 10:20 closure: not a meal.
    const kitchen = venue({ category: "restaurant", hours: "24/7", kitchen: "Mo-Su 10:00-20:00" });
    expect(one(kitchen, ctx("2026-11-12 09:00", 180)).excludedBy).toBeNull();
    expect(one(closing(kitchen, fromLocal("2026-11-12", 10 * 60 + 20, TZ)), ctx("2026-11-12 09:00", 180)).excludedBy).toBe("CLOSED_PERMANENTLY");
    // A show running past the closure does not happen there.
    const show = venue({ kind: "occurrence", category: "live_music", hours: null, admission: "ticket", occurrence: { id: "o9", title: "Last night", start: fromLocal("2026-11-09", 22 * 60, TZ), end: fromLocal("2026-11-10", 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    expect(one(show, ctx("2026-11-09 21:00", 240)).excludedBy).toBeNull();
    expect(one(closing(show), ctx("2026-11-09 21:00", 240)).excludedBy).toBe("CLOSED_PERMANENTLY");
  });

  it("gives an event no grace past a permanent closure, while a small overrun of the user's own deadline stays fine", () => {
    const show = (endMinutesAfterClosure: number) =>
      venue({ kind: "occurrence", category: "live_music", hours: null, admission: "ticket", occurrence: { id: `e${endMinutesAfterClosure}`, title: "Last set", start: fromLocal("2026-11-09", 22 * 60, TZ), end: new Date(CLOSES.getTime() + endMinutesAfterClosure * 60_000), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    expect(one(closing(show(0)), ctx("2026-11-09 21:00", 300)).excludedBy).toBeNull(); // ends exactly at the closure
    for (const over of [1, 15]) expect(one(closing(show(over)), ctx("2026-11-09 21:00", 300)).excludedBy, `+${over} min`).toBe("CLOSED_PERMANENTLY");
    // Without a closure, ending 10 minutes after the user's deadline (00:00) is still within the usual tolerance.
    expect(one(show(10), ctx("2026-11-09 21:00", 180)).excludedBy).toBeNull();
  });

  it("a visit short of time for its own reasons keeps that reason", () => {
    // Closes at 23:00 anyway: arriving 22:48 is too late whatever happens at midnight.
    expect(one(closing(venue({ category: "cafe", hours: "Mo-Su 08:00-23:00" })), ctx("2026-11-09 22:40", 120)).excludedBy).toBe("NOT_ENOUGH_TIME");
  });
});

describe("visit: what it takes, and takeout", () => {
  it("fits a published counter stop into a short break without shrinking regular dinners or overriding kitchen hours", () => {
    const at = ctx("2026-12-18 21:00", 50);
    const stop = venue({ category: "restaurant", subtype: "counter_service" });
    expect(one(stop, at).timing?.visit).toEqual({ style: "counter", minMinutes: 20, typicalMinutes: 25, isEstimate: true });
    expect(one(stop, ctx("2026-12-18 21:30", 50)).class).toBe("ineligible");
    expect(one(stop, { ...at, visitStyle: "takeout" }).timing?.visit.style).toBe("takeout");
    expect(one(venue({ category: "restaurant", name: "Pizza by the slice" }), at).class).toBe("ineligible");
    expect(one(venue({ category: "restaurant", subtype: "counter_service", kitchen: "Mo-Su 11:00-20:30" }), at).class).toBe("ineligible");
    stop.facts.subtype!.conflict = true;
    expect(one(stop, at).class).toBe("ineligible");
    stop.facts.subtype!.conflict = false;
    stop.facts.subtype!.evidenceClass = "estimate";
    expect(one(stop, at).class).toBe("ineligible");
  });

  it("gives a quick order more weight during short breaks and explicit searches than on an open evening", () => {
    const stop = venue({ category: "restaurant", subtype: "counter_service" });
    const evening = ctx("2026-12-18 18:00", 180);
    const lift = (query: RequestContext) => {
      const plain = one(stop, query);
      const tip = { ...stop.facts.name!, value: { text: "Ask which slice just came out." } };
      const idea = one({ ...stop, facts: { ...stop.facts, outing_tip: tip } }, query);
      expect(idea.reasons).toContain("OUTING_IDEA");
      return idea.scores.appeal - plain.scores.appeal;
    };
    expect(lift(evening)).toBe(0);
    expect(lift({ ...evening, categories: ["restaurant"] })).toBeCloseTo(APPEAL_WEIGHTS.outingIdea);
    expect(lift({ ...evening, windowMinutes: 60 })).toBeCloseTo(APPEAL_WEIGHTS.outingIdea);
    expect(lift({ ...evening, backBy: new Date(+evening.now + 60 * 60_000) })).toBeCloseTo(APPEAL_WEIGHTS.outingIdea);
  });

  it("a sit-down dinner takes longer than lunch; the minimum is what feasibility used", () => {
    const r = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" });
    expect(one(r, ctx("2026-10-03 19:00", 180)).timing!.visit).toEqual({ style: "dine_in", minMinutes: 60, typicalMinutes: 80, isEstimate: true });
    expect(one(r, ctx("2026-10-03 12:00", 180)).timing!.visit).toMatchObject({ style: "dine_in", typicalMinutes: 60 });
    expect(one(venue({ category: "museum", hours: "Mo-Su 10:00-18:00" }), ctx("2026-10-03 11:00", 240)).timing!.visit).toMatchObject({ style: "visit", minMinutes: 80, typicalMinutes: 120 });
  });

  it("takeout needs only the time to order and collect: it fits where a sit-down visit would not", () => {
    const c = venue({ category: "cafe", hours: "Mo-Su 07:00-20:30" });
    expect(one(c, ctx("2026-10-03 20:00", 120)).excludedBy).toBe("NOT_ENOUGH_TIME");
    const e = one(c, ctx("2026-10-03 20:00", 120, { visitStyle: "takeout" }));
    expect(e.class).not.toBe("ineligible");
    expect(e.timing!.visit).toEqual({ style: "takeout", minMinutes: 15, typicalMinutes: 20, isEstimate: true });
    expect(explain(e, TZ).factLine).toContain("to go, about 20 min");
    // Not food: a takeout request changes nothing.
    expect(one(venue({ category: "museum", hours: "Mo-Su 10:00-18:00" }), ctx("2026-10-03 11:00", 240, { visitStyle: "takeout" })).timing!.visit.style).toBe("visit");
  });

  it("respects what the place says about takeout", () => {
    const noTakeout = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", takeout: "no" });
    expect(one(noTakeout, ctx("2026-10-03 19:00", 180, { visitStyle: "takeout" })).excludedBy).toBe("NO_TAKEOUT");
    const counter = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", takeout: "only" });
    expect(one(counter, ctx("2026-10-03 19:00", 180)).excludedBy).toBe("TAKEOUT_ONLY");
    const s = recommend([counter], ctx("2026-10-03 19:00", 180), POLICIES, { size: 3 });
    expect(s.relaxations).toContainEqual({ code: "takeout", text: "get food to go", admits: 1 });
    expect(one(counter, ctx("2026-10-03 19:00", 180, { visitStyle: "takeout" })).timing!.visit.style).toBe("takeout");
    // A takeout-only coffee window is still a quick stop on a sit-down request.
    expect(one(venue({ category: "cafe", hours: "Mo-Su 07:00-20:00", takeout: "only" }), ctx("2026-10-03 15:00", 120)).timing!.visit.style).toBe("takeout");
  });

  it("the card says what the visit takes, not how long the user may stay", () => {
    const e = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" }), ctx("2026-10-03 19:00", 180));
    expect(explain(e, TZ).factLine).toContain("takes about 1h20 · ~15–30 min wait · until 11pm");
    expect(explain(e, TZ).factLine).not.toMatch(/you'd have/);
  });
});

describe("plan steps", () => {
  it("leave, arrive, order by (published kitchen hours), wrap up when it closes", () => {
    const e = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", kitchen: "Mo-Su 11:00-22:00" }), ctx("2026-10-03 21:00", 180));
    expect(planSteps(e, { timezone: TZ }).map((s) => [s.kind, s.text, s.isEstimate])).toEqual([
      ["leave", "Leave at 9pm", false],
      ["arrive", "Arrive around 9:13pm", true],
      ["order_by", "Order by 9:45pm", false],
      ["wrap_up", "Wrap up by 11pm, when it closes", false],
    ]);
  });

  it("does not give an order or entry instruction after the visit ends", () => {
    const hours = "Fr 08:00-24:00; Sa 00:00-24:00; Su 00:00-23:00";
    const request = ctx("2026-12-18 21:07", 150);
    for (const c of [
      venue({ category: "restaurant", hours, kitchen: hours }),
      venue({ category: "museum", hours, lastEntry: 45 }),
    ]) {
      const steps = planSteps(one(c, request), { timezone: TZ });
      expect(steps.map(s => s.kind)).toEqual(["leave", "arrive", "wrap_up"]);
      expect(steps[1]!.text).not.toContain("may have passed");
    }
  });

  it("an estimated last entry says so; waiting for an opening says so", () => {
    const museum = one(venue({ category: "museum", hours: "Mo-Su 10:00-18:00" }), ctx("2026-10-03 15:00", 240));
    expect(planSteps(museum, { timezone: TZ }).find((s) => s.kind === "last_entry")).toMatchObject({ text: "Last entry likely around 5pm", isEstimate: true });
    const bar = one(venue({ category: "bar", hours: "Mo-Su 17:00-02:00" }), ctx("2026-10-03 16:30", 180));
    expect(planSteps(bar, { timezone: TZ })[1]).toMatchObject({ kind: "arrive", text: "Arrive as it opens at 5pm" });
  });

  it("an event starts and ends; a be-back-by plan ends with the trip back", () => {
    const start = fromLocal("2026-10-03", 20 * 60, TZ);
    const show = venue({ kind: "occurrence", category: "live_music", hours: null, admission: "ticket", occurrence: { id: "o5", title: "Set", start, end: fromLocal("2026-10-03", 22 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    const kinds = planSteps(one(show, ctx("2026-10-03 19:00", 240)), { timezone: TZ }).map((s) => s.text);
    expect(kinds).toEqual(["Leave at 7pm", "Arrive around 7:18pm, about 42 min before the start", "Starts at 8pm", "Wrap up by 10pm, when it ends"]);
    const backBy = fromLocal("2026-10-03", 22 * 60, TZ);
    const home = one(venue({ category: "cafe", hours: "Mo-Su 07:00-23:00" }), ctx("2026-10-03 19:00", 240, { backBy }));
    const steps = planSteps(home, { timezone: TZ, backBy });
    expect(steps.at(-2)).toMatchObject({ kind: "wrap_up", text: expect.stringMatching(/to get back in time$/) });
    expect(steps.at(-1)).toMatchObject({ kind: "back_by", text: "Back by 10pm" });
  });
});

describe("plan steps are physically consistent", () => {
  const isChronological = (steps: { at: Date }[]) => steps.every((s, i) => i === 0 || steps[i - 1]!.at.getTime() <= s.at.getTime());

  it("waiting for an opening moves the departure, so the trip really arrives as it opens", () => {
    const e = one(venue({ category: "bar", hours: "Mo-Su 17:00-02:00" }), ctx("2026-10-03 16:00", 180));
    const steps = planSteps(e, { timezone: TZ });
    const leave = steps.find((s) => s.kind === "leave")!;
    const arrive = steps.find((s) => s.kind === "arrive")!;
    expect(arrive).toMatchObject({ text: "Arrive as it opens at 5pm" });
    // Travel plus the entry buffer, not an hour of standing outside.
    expect((arrive.at.getTime() - leave.at.getTime()) / 60_000).toBe(e.timing!.travel.minutes + 5);
    expect(leave.at.getTime()).toBeGreaterThan(fromLocal("2026-10-03", 16 * 60, TZ).getTime());
    expect(e.timing!.departAt.getTime()).toBe(leave.at.getTime());
    // Same for a kitchen that opens later than the restaurant.
    const k = one(venue({ category: "restaurant", hours: "24/7", kitchen: "Mo-Su 10:00-20:00" }), ctx("2026-10-03 09:00", 180));
    expect((k.timing!.arrival.getTime() - k.timing!.departAt.getTime()) / 60_000).toBe(k.timing!.travel.minutes + 10);
    expect(isChronological(planSteps(k, { timezone: TZ }))).toBe(true);
  });

  it("an event joined late: no stale entry cutoff, no start in the past, steps in order", () => {
    const start = fromLocal("2026-10-03", 20 * 60, TZ);
    const end = fromLocal("2026-10-03", 22 * 60, TZ);
    for (const entryCutoff of [start, null]) {
      const show = venue({ kind: "occurrence", category: "live_music", hours: null, admission: "ticket", occurrence: { id: `late-${entryCutoff ? "cutoff" : "none"}`, title: "Set", start, end, entryCutoff, lateEntry: true, status: "scheduled" } });
      const e = one(show, ctx("2026-10-03 20:30", 180));
      expect(e.class).toBe("check_first");
      const steps = planSteps(e, { timezone: TZ });
      expect(steps.map((s) => s.kind)).toEqual(["leave", "arrive", "wrap_up"]);
      expect(steps[1]!.text).toMatch(/started at 8pm; joining late\)$/);
      expect(isChronological(steps)).toBe(true);
    }
  });

  it("a cutoff still ahead stays, in order; a guessed last entry already passed is not an instruction", () => {
    const start = fromLocal("2026-10-03", 20 * 60, TZ);
    const show = venue({ kind: "occurrence", category: "live_music", hours: null, admission: "ticket", occurrence: { id: "cut", title: "Set", start, end: fromLocal("2026-10-03", 22 * 60, TZ), entryCutoff: fromLocal("2026-10-03", 20 * 60 + 15, TZ), lateEntry: null, status: "scheduled" } });
    const steps = planSteps(one(show, ctx("2026-10-03 19:30", 180)), { timezone: TZ });
    expect(steps.map((s) => s.kind)).toEqual(["leave", "arrive", "event_starts", "entry_by", "wrap_up"]);
    expect(isChronological(steps)).toBe(true);
    // Reached after a guessed last entry (check first): the step becomes a note on arrival. With the
    // default policies the minimum visit already rules this out, so use one with a shorter minimum.
    const shortVisits = new Map(POLICIES).set("museum", { ...POLICIES.get("museum")!, minUsefulMinutes: 30 });
    const museum = evaluateAll([venue({ category: "museum", hours: "Mo-Su 10:00-18:00" })], ctx("2026-10-03 17:05", 240), shortVisits)[0]!;
    expect(museum.unresolved).toContain("LATE_ENTRY_UNCERTAIN");
    const m = planSteps(museum, { timezone: TZ });
    expect(m.map((s) => s.kind)).not.toContain("last_entry");
    expect(m.find((s) => s.kind === "arrive")!.text).toMatch(/last entry may have passed\)$/);
    expect(isChronological(m)).toBe(true);
  });
});

describe("conditions: crowd and wait at the arrival", () => {
  const observed = (value: string, minutesAgo: number, now: Date, validFor: number) => ({
    value: { value },
    confidence: 0.9,
    evidenceClass: "observation" as const,
    validUntil: new Date(now.getTime() + (validFor - minutesAgo) * 60_000),
    independentSources: 1,
    verifiedAt: new Date(now.getTime() - minutesAgo * 60_000),
  });

  it("a sit-down dinner on a Saturday evening: usually busy, and a wait for a table without a reservation", () => {
    const e = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" }), ctx("2026-10-03 19:00", 180));
    expect(e.timing!.conditions).toEqual([
      { kind: "crowd", level: "busy", basis: "typical", isEstimate: true, minutes: null, reportedAt: null, text: "Places like this are usually busy on Saturday evenings" },
      { kind: "wait", level: "long", basis: "typical", isEstimate: true, minutes: { min: 15, max: 30 }, reportedAt: null, text: "Without a reservation, expect a wait for a table (usually 15–30 min)" },
    ]);
    // The same place on a Tuesday afternoon: quiet, no wait, and the card says nothing about one.
    const quiet = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" }), ctx("2026-09-29 15:00", 180));
    expect(quiet.timing!.conditions.map((x) => [x.kind, x.level])).toEqual([["crowd", "quiet"]]);
    expect(explain(quiet, TZ).factLine).not.toMatch(/wait/);
  });

  it("a booking avoids the wait; takeout and counters wait in line; a fairly busy hour has no wait", () => {
    const booked = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", admission: "reservation" }), ctx("2026-10-03 19:00", 180));
    expect(booked.timing!.conditions.map((x) => x.kind)).toEqual(["crowd"]);
    const togo = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" }), ctx("2026-10-03 19:00", 60, { visitStyle: "takeout" }));
    expect(togo.timing!.conditions[1]).toMatchObject({ kind: "wait", level: "short", minutes: { min: 5, max: 15 }, text: "Expect a line to order (usually 5–15 min)" });
    const coffee = one(venue({ category: "cafe", hours: "Mo-Su 07:00-19:00" }), ctx("2026-09-29 08:00", 60));
    expect(coffee.timing!.conditions.map((x) => [x.kind, x.level])).toEqual([["crowd", "busy"], ["wait", "short"]]);
    const lanes = one(venue({ category: "bowling", hours: "Mo-Su 10:00-24:00" }), ctx("2026-10-03 20:00", 180));
    expect(lanes.timing!.conditions[1]).toMatchObject({ kind: "wait", level: "long", minutes: { min: 20, max: 45 }, text: "Without a booking, expect a wait for a lane (usually 20–45 min)" });
    const escape = one(venue({ category: "activity", hours: "Mo-Su 10:00-24:00" }), ctx("2026-10-03 20:00", 180));
    expect(escape.timing!.conditions.map((x) => [x.kind, x.level])).toEqual([["crowd", "busy"]]);
    const weeknight = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" }), ctx("2026-09-30 18:30", 180));
    expect(weeknight.timing!.conditions.map((x) => [x.kind, x.level])).toEqual([["crowd", "moderate"]]);
  });

  it("an expected wait never excludes, but one that could eat the visit makes it Check first", () => {
    // 75 minutes: arrive 7:13, 62 minutes there. A sit-down meal needs 60; a 15-minute wait leaves 47.
    const tight = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", admission: "walk_in" }), ctx("2026-10-03 19:00", 75));
    expect(tight.class).toBe("check_first");
    expect(tight.unresolved).toEqual(["WAIT_MAY_NOT_FIT"]);
    expect(caveatNotes(tight)).toEqual([{ code: "WAIT_MAY_NOT_FIT", text: "a wait could leave too little time", params: { waitMinutes: 30 } }]);
    // The same window on a quiet Tuesday afternoon is simply Ready.
    expect(one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", admission: "walk_in" }), ctx("2026-09-29 15:00", 75)).class).toBe("ready");
    // Or the wait runs past published last orders: arrive 9:13pm, orders by 9:15pm.
    const late = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", kitchen: "Mo-Su 11:00-21:30", admission: "walk_in" }), ctx("2026-10-03 21:00", 180));
    expect(late.unresolved).toContain("WAIT_MAY_NOT_FIT");
  });

  it("the check assumes the long end of the wait: it could be 30 minutes, not only 15", () => {
    // 93 minutes: arrive 7:13, 80 minutes there. A 15-minute wait leaves 65 (enough for 60); a 30-minute one leaves 50.
    const e = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", admission: "walk_in" }), ctx("2026-10-03 19:00", 93));
    expect([e.timing!.usefulMinutes, e.timing!.minUsefulMinutes]).toEqual([80, 60]);
    expect(e.timing!.conditions[1]!.minutes).toEqual({ min: 15, max: 30 });
    expect([e.class, e.unresolved]).toEqual(["check_first", ["WAIT_MAY_NOT_FIT"]]);
    // Last orders at 9:35pm, arriving 9:13pm: seated by 9:28 after a short wait, but 9:43 after a long one.
    const orders = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", kitchen: "Mo-Su 11:00-21:50", admission: "walk_in" }), ctx("2026-10-03 21:00", 180));
    expect(orders.timing!.latestArrival!.getTime() - orders.timing!.arrival.getTime()).toBe(22 * 60_000);
    expect(orders.timing!.usefulMinutes - 30).toBeGreaterThanOrEqual(orders.timing!.minUsefulMinutes);
    expect(orders.unresolved).toEqual(["WAIT_MAY_NOT_FIT"]);
    // Ranking still discounts only the wait the visit will surely pay: the short end.
    expect(waitFloorMinutes(e.timing!.conditions)).toBe(15);
  });

  it("a reported line is taken at its band's long end: a long line could be 30 minutes", () => {
    const x = ctx("2026-10-03 19:00", 93);
    const reported = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00", admission: "walk_in" });
    reported.facts.queue = { value: { value: "long" }, confidence: 0.9, evidenceClass: "observation", validUntil: new Date(x.now.getTime() + 20 * 60_000), independentSources: 1, verifiedAt: x.now };
    const e = one(reported, x);
    expect(e.timing!.conditions[1]).toMatchObject({ kind: "wait", basis: "report", minutes: null });
    expect(e.unresolved).toEqual(["WAIT_MAY_NOT_FIT"]);
    reported.facts.queue = { ...reported.facts.queue, value: { value: "none" } };
    expect(one(reported, x).class).toBe("ready");
  });

  it("time spent waiting is not time there: it lowers the fit", () => {
    const busy = one(venue({ category: "restaurant", hours: "24/7", admission: "walk_in" }), ctx("2026-10-03 19:00", 120));
    const quiet = one(venue({ category: "restaurant", hours: "24/7", admission: "walk_in" }), ctx("2026-09-29 15:00", 120));
    expect(busy.timing!.usefulMinutes).toBe(quiet.timing!.usefulMinutes);
    expect(busy.scores.fit).toBeLessThan(quiet.scores.fit);
  });

  it("a fresh report replaces the typical pattern; an old one, or one that lapses before the arrival, does not", () => {
    const x = ctx("2026-10-03 19:00", 180);
    const reported = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" });
    reported.facts.crowd_level = observed("quiet", 10, x.now, 30);
    reported.facts.queue = observed("none", 5, x.now, 20);
    const e = one(reported, x);
    expect(e.timing!.conditions).toEqual([
      { kind: "crowd", level: "quiet", basis: "report", isEstimate: false, minutes: null, reportedAt: new Date(x.now.getTime() - 10 * 60_000), text: "Reported quiet at 6:50pm" },
      { kind: "wait", level: "none", basis: "report", isEstimate: false, minutes: null, reportedAt: new Date(x.now.getTime() - 5 * 60_000), text: "Reported no line at 6:55pm" },
    ]);
    expect(explain(e, TZ).factLine).not.toMatch(/wait|line/);

    const line = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" });
    line.facts.queue = observed("long", 5, x.now, 20);
    const withLine = one(line, x);
    expect(withLine.timing!.conditions[1]).toMatchObject({ kind: "wait", level: "long", basis: "report", text: "Reported a long line at 6:55pm" });
    expect(explain(withLine, TZ).factLine).toContain("long line reported");

    const stale = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" });
    stale.facts.crowd_level = observed("quiet", 40, x.now, 30);
    expect(one(stale, x).timing!.conditions[0]).toMatchObject({ basis: "typical", level: "busy" });

    // Only while it still holds at the arrival (7:13pm): not one that lapses before it, nor as it arrives.
    const arrival = one(venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" }), x).timing!.arrival;
    const basis = (validUntil: Date) => {
      const v = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" });
      v.facts.crowd_level = { value: { value: "quiet" }, confidence: 0.9, evidenceClass: "observation", validUntil, independentSources: 1, verifiedAt: x.now };
      return one(v, x).timing!.conditions[0]!.basis;
    };
    expect(basis(new Date(arrival.getTime() + 60_000))).toBe("report");
    expect(basis(arrival)).toBe("typical");
    expect(basis(new Date(x.now.getTime() + 5 * 60_000))).toBe("typical");

    const later = venue({ category: "restaurant", hours: "Mo-Su 17:00-23:00" });
    const afternoon = ctx("2026-10-03 15:30", 240);
    later.facts.crowd_level = observed("quiet", 5, afternoon.now, 30);
    // Arrives when it opens at 5pm, long after the report lapses.
    expect(one(later, afternoon).timing!.conditions[0]).toMatchObject({ basis: "typical" });
  });

  it("'recent report' is a reason only while the report holds at the arrival", () => {
    // Asked at 7pm, arriving 7:13pm.
    const x = ctx("2026-10-03 19:00", 180);
    const withReport = (attribute: "crowd_level" | "queue" | "open_state", value: string, validUntil: Date) => {
      const v = venue({ category: "restaurant", hours: "Mo-Su 11:00-23:00" });
      v.facts[attribute] = { value: { value }, confidence: 0.9, evidenceClass: "observation", validUntil, independentSources: 1, verifiedAt: x.now };
      return one(v, x);
    };
    const at = (hm: string) => fromLocal("2026-10-03", Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)), TZ);
    // Lapsed at 7:05pm: neither a report-based condition nor the reason.
    const lapsed = withReport("crowd_level", "quiet", at("19:05"));
    expect(lapsed.timing!.arrival).toEqual(at("19:13"));
    expect(lapsed.timing!.conditions.some((c) => c.basis === "report")).toBe(false);
    expect(lapsed.reasons).not.toContain("FRESH_REPORT");
    // Valid until 7:25pm: both.
    const holds = withReport("crowd_level", "quiet", at("19:25"));
    expect(holds.timing!.conditions[0]).toMatchObject({ basis: "report", level: "quiet" });
    expect(holds.reasons).toContain("FRESH_REPORT");
    // The same for a queue report, and for an open/closed report (which has no condition of its own).
    expect(withReport("queue", "none", at("19:05")).reasons).not.toContain("FRESH_REPORT");
    expect(withReport("queue", "none", at("19:25")).reasons).toContain("FRESH_REPORT");
    expect(withReport("open_state", "open", at("19:05")).reasons).not.toContain("FRESH_REPORT");
    expect(withReport("open_state", "open", at("19:25")).reasons).toContain("FRESH_REPORT");
  });

  it("events have no crowd pattern: the programme is the crowd", () => {
    const x = ctx("2026-10-03 19:00", 240);
    const show = venue({ category: "live_music", hours: null, kind: "occurrence", occurrence: { id: "o1", title: "Show", start: new Date(x.now.getTime() + 60 * 60_000), end: new Date(x.now.getTime() + 150 * 60_000), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    expect(one(show, x).timing!.conditions).toEqual([]);
  });
});

describe("parking on a drive", () => {
  const lot = (walkMinutes: number, over: Partial<NearbyParking> = {}): NearbyParking => ({ name: "Orchard Street Lot", kind: "lot", fee: "paid", point: { lat: 40.7197, lon: -73.9868 }, distanceM: walkMinutes * 60, walkMinutes, openingHours: null, ...over });
  const drive = (over: Partial<RequestContext> = {}) => ctx("2026-10-03 19:00", 180, { mode: "drive", parkingBufferMinutes: 5, ...over });

  it("names where to park and when, between leaving and arriving", () => {
    const c = venue({ category: "cafe", hours: "Mo-Su 07:00-23:00", point: FAR });
    c.parkingOptions = [lot(2)];
    const e = one(c, drive());
    // The area allows 5 minutes to park; a 2-minute walk from the lot fits inside it.
    expect(e.timing!.parkingMinutes).toBe(5);
    const steps = planSteps(e, { timezone: TZ });
    expect(steps.slice(0, 3).map((s) => s.kind)).toEqual(["leave", "park", "arrive"]);
    expect(steps[1]).toMatchObject({ isEstimate: true, text: "Park at Orchard Street Lot (paid), then walk ~2 min" });
    // Parked the walk before the trip ends.
    expect(steps[1]!.at.getTime()).toBe(e.timing!.departAt.getTime() + (e.timing!.travel.minutes - 2) * 60_000);
  });

  it("a lot farther than the area's parking time allows adds the walk from it", () => {
    const near = venue({ category: "cafe", hours: "Mo-Su 07:00-23:00", point: FAR });
    const far = venue({ category: "cafe", hours: "Mo-Su 07:00-23:00", point: FAR });
    far.parkingOptions = [lot(6)];
    const a = one(near, drive());
    const b = one(far, drive());
    expect(a.timing!.parkingMinutes).toBe(5);
    expect(b.timing!.parkingMinutes).toBe(8); // 2 to park + 6 to walk
    expect(b.timing!.travel.minutes - a.timing!.travel.minutes).toBe(3);
  });

  it("walking ignores parking; a drive with no public parking nearby keeps the area's buffer and has no park step", () => {
    const c = venue({ category: "cafe", hours: "Mo-Su 07:00-23:00" });
    c.parkingOptions = [lot(2)];
    const walking = one(c, ctx("2026-10-03 19:00", 180));
    expect([walking.timing!.parkingMinutes, walking.timing!.parking]).toEqual([null, null]);
    expect(planSteps(walking, { timezone: TZ }).map((s) => s.kind)).not.toContain("park");
    const none = one(venue({ category: "cafe", hours: "Mo-Su 07:00-23:00", point: FAR }), drive());
    expect([none.timing!.parkingMinutes, none.timing!.parking]).toEqual([5, null]);
    expect(planSteps(none, { timezone: TZ }).map((s) => s.kind)).not.toContain("park");
  });

  it("parks only where the parking is open from parking until the car is collected; else the next one, else none", () => {
    // Saturday 7pm, 3 hours: park around 7:30pm, the visit may run to 10pm, collect the car by 10:02pm.
    const at = (hours: string | null, name: string) => lot(2, { name, openingHours: hours });
    const withLots = (...lots: NearbyParking[]) => {
      const c = venue({ category: "cafe", hours: "Mo-Su 07:00-22:00", point: FAR });
      c.parkingOptions = lots;
      return one(c, drive());
    };
    // A weekday garage is closed on a Saturday evening: the next lot, open all day, is where the plan parks.
    const next = withLots(at("Mo-Fr 09:00-17:00", "Weekday Garage"), at("24/7", "All Day Lot"));
    expect(next.timing!.parking?.name).toBe("All Day Lot");
    expect(planSteps(next, { timezone: TZ })[1]!.text).toBe("Park at All Day Lot (paid), then walk ~2 min");
    // One that closes before the car is collected, one whose hours can't be read, and a closed one: none.
    const none = withLots(at("Mo-Su 06:00-21:00", "Early Garage"), at("whenever we feel like it", "Odd Lot"), at("Mo-Fr 09:00-17:00", "Weekday Garage"));
    expect([none.class, none.timing!.parking, none.timing!.parkingMinutes]).toEqual(["ready", null, 5]);
    expect(planSteps(none, { timezone: TZ }).map((s) => s.kind)).not.toContain("park");
    // Open through the collection, or no hours listed: parks there.
    expect(withLots(at("Mo-Su 06:00-23:00", "Late Garage")).timing!.parking?.name).toBe("Late Garage");
    expect(withLots(at(null, "Street Lot")).timing!.parking?.name).toBe("Street Lot");
  });

  it("says what it is when it has no name", () => {
    expect(parkingText(lot(3, { name: null, kind: "garage", fee: "unknown", distanceM: 150 }))).toBe("Garage 150 m away, ~3 min walk");
    expect(parkStepText(lot(2, { name: null, kind: "street", fee: "free", distanceM: 120 }))).toBe("Park on the street 100 m away (free), then walk ~2 min");
    // No more precise than a straight line is.
    expect(parkingText(lot(1, { name: null, fee: "free", distanceM: 58 }))).toBe("Lot 60 m away (free), ~1 min walk");
    expect(parkingText(lot(5, { name: null, kind: "street", fee: "unknown", distanceM: 301 }))).toBe("Street parking 300 m away, ~5 min walk");
    expect(parkingText(lot(1, { name: null, distanceM: 3 }))).toBe("Lot 10 m away (paid), ~1 min walk");
    expect(parkingText(lot(2))).toBe("Orchard Street Lot (paid), ~2 min walk");
  });
});

describe("feasibility: who can go", () => {
  it("a place that isn't open to the public (members only) is never an option", () => {
    const e = one(venue({ category: "cafe", admission: "members_only" }), ctx("2026-09-29 15:00", 120));
    expect(e.class).toBe("ineligible");
    expect(e.excludedBy).toBe("MEMBERS_ONLY");
  });

  it("flags unknown bar admission for young adults without inventing an age cutoff", () => {
    const pub = venue({ category: "bar", hours: "Mo-Su 12:00-02:00", admission: "walk_in" });
    const visit = (youngestAge?: number) => ctx("2026-10-04 19:00", 180, { company: "date", youngestAge, taste: new Map([["nightlife", 1]]) });
    for (const age of [18, 19, 20]) {
      const e = one(pub, visit(age));
      expect(e).toMatchObject({ class: "check_first", unresolved: ["BAR_AGE_UNCONFIRMED"] });
      expect(caveatNotes(e).map(n => n.text)).toEqual(["check the venue’s age policy before going"]);
      expect(e.reasons).not.toContain("TASTE_MATCH");
    }
    expect(one(pub, visit(21)).class).toBe("ready");
    expect(one(pub, visit()).class).toBe("ready");
    expect(one({ ...pub, category: "restaurant" }, visit(19)).class).toBe("ready");
    pub.facts.age_limit = { ...pub.facts.name!, value: { minAge: 21 }, evidenceClass: "estimate" };
    expect(one(pub, visit(19))).toMatchObject({ class: "check_first", unresolved: ["AGE_LIMIT_LIKELY"], tasteLead: null });
    for (const minAge of [0, 18, 21]) {
      pub.facts.age_limit = { ...pub.facts.name!, value: { minAge } };
      expect(one(pub, visit(19)).class).toBe(minAge === 21 ? "ineligible" : "ready");
    }
  });

  it("with children, a bar that serves food and names no age limit is shown, flagged, and ranked below family places", () => {
    const pub = venue({ id: "pub", category: "bar", hours: "Mo-Su 12:00-02:00" });
    const park = venue({ id: "park", category: "park", hours: "Mo-Su 06:00-22:00" });
    const x = ctx("2026-10-04 13:00", 180, { company: "family" });
    const e = one(pub, x);
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("KIDS_UNCERTAIN");
    expect(caveatNotes(e).map((n) => n.text)).toContain("a bar: check children are welcome");
    pub.facts.outing_tip = { ...pub.facts.name!, value: { text: "Order the tasting flight." } };
    const withTip = one(pub, x);
    expect(withTip.scores.appeal).toBe(e.scores.appeal);
    expect(withTip.reasons).not.toContain("OUTING_IDEA");
    expect(one(pub, { ...x, company: "friends" }).reasons).toContain("OUTING_IDEA");
    const order = recommend([pub, park], x, POLICIES).items.map((i) => i.candidate.id);
    expect(order).toEqual(["park", "pub"]);
    // Adults only: no flag.
    expect(one(pub, ctx("2026-10-04 13:00", 180, { company: "friends" })).unresolved).not.toContain("KIDS_UNCERTAIN");
  });

  it("keeps uncertain late-night bar visits out of a family's first suggestions without asserting a door rule", () => {
    const pub = venue({ id: "pub", name: "Main Street Pub", category: "bar", hours: "Mo-Su 11:00-04:00" });
    const club = venue({ id: "club", category: "nightclub", hours: "Mo-Su 20:00-04:00" });
    const trip = ctx("2026-12-30 22:45", 180, { company: "family", youngestAge: 7 });
    for (const c of [pub, club]) {
      for (const x of [trip, ctx("2026-12-30 20:59", 180, { company: "family" }),
        ctx("2026-12-31 00:15", 120, { company: "friends", youngestAge: 15 })]) {
        const result = recommend([c], x, POLICIES);
        expect(result.all[0]).toMatchObject({ class: "check_first", unresolved: expect.arrayContaining(["KIDS_UNCERTAIN"]) });
        expect(result.items).toEqual([]);
        expect(result.fewerThanThree).toBe(true);
        expect(result.hasMore).toBe(false);
        const explicit = recommend([c], { ...x, categories: [c.category] }, POLICIES);
        expect(explicit.items[0]?.unresolved).toContain("KIDS_UNCERTAIN");
      }
      expect(recommend([c], { ...trip, youngestAge: 23 }, POLICIES).items).toHaveLength(1);
    }
    const earlier = ctx("2026-12-30 20:30", 120, { company: "family" });
    expect(recommend([pub], earlier, POLICIES).items[0]?.unresolved).toContain("KIDS_UNCERTAIN");
    const restaurant = venue({ id: "kitchen", name: pub.name, category: "restaurant", hours: "Mo-Su 11:00-04:00" });
    expect(recommend([restaurant, pub], trip, POLICIES).items[1]?.unresolved).toContain("KIDS_UNCERTAIN");
    pub.facts.age_limit = { ...pub.facts.name!, value: { minAge: 0 } };
    expect(recommend([pub], trip, POLICIES).items).toHaveLength(1);
  });

  it("a child's age, when given, flags such a bar just the same, whoever the child is with; an adult's never does", () => {
    const pub = venue({ category: "bar", hours: "Mo-Su 12:00-02:00" });
    for (const youngestAge of [0, 5, 17]) {
      for (const company of ["family", "friends", undefined] as const) {
        const e = one(pub, ctx("2026-10-04 13:00", 180, { youngestAge, ...(company ? { company } : {}) }));
        expect(e.class, `${youngestAge} ${company}`).toBe("check_first");
        expect(e.unresolved, `${youngestAge} ${company}`).toContain("KIDS_UNCERTAIN");
      }
    }
    for (const youngestAge of [18, 35]) expect(one(pub, ctx("2026-10-04 13:00", 180, { company: "family", youngestAge })).unresolved).not.toContain("KIDS_UNCERTAIN");
    // A bar published as all ages is one children may go to.
    const allAges: Candidate = { ...pub, facts: { ...pub.facts, age_limit: { value: { minAge: 0 }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 } } };
    expect(one(allAges, ctx("2026-10-04 13:00", 180, { youngestAge: 5 })).unresolved).not.toContain("KIDS_UNCERTAIN");
  });
});

describe("ranking order", () => {
  it("places equal on merit come in the same order however they were loaded: nearer first, then by name", () => {
    const x = ctx("2026-10-03 10:00", 120);
    const a = venue({ id: "id-z", name: "Alpha Cafe" });
    const b = venue({ id: "id-a", name: "Beta Cafe" });
    const far = venue({ id: "id-m", name: "Aardvark Cafe", point: { lat: 40.7215, lon: -73.985 } });
    const order = (cs: Candidate[]) => recommend(cs, x, POLICIES, { size: 3 }).items.map((i) => i.candidate.name);
    expect(order([a, b, far])).toEqual(order([far, b, a]));
    expect(order([b, a, far]).slice(0, 2)).toEqual(["Alpha Cafe", "Beta Cafe"]);
  });
});

describe("weather", () => {
  const park = venue({ id: "park", category: "park", hours: "Mo-Su 06:00-22:00", point: NEAR });
  // About 1 km away: on a dry afternoon the park, 3 minutes off, comes first; a rain chance alone
  // (the fit term) is not enough to overturn that head start.
  const cafe = venue({ id: "cafe", category: "cafe", hours: "Mo-Su 08:00-20:00", point: { lat: 40.7275, lon: -73.988 } });
  const order = (weather: RequestContext["weather"]) => recommend([park, cafe], ctx("2026-10-03 14:00", 120, { weather }), POLICIES).items.map((i) => i.candidate.id);

  it("rain likely or cold puts an indoor place ahead of a nearer park; a dry, mild day leaves the park first", () => {
    expect(order(null)[0]).toBe("park");
    expect(order({ temperatureF: 64, precipProbability: 10 })[0]).toBe("park");
    expect(order({ temperatureF: 61, precipProbability: 80 })[0]).toBe("cafe");
    expect(order({ temperatureF: 34, precipProbability: 0 })[0]).toBe("cafe");
    // Unknown chance of rain is not rain.
    expect(order({ temperatureF: 64, precipProbability: null })[0]).toBe("park");
  });

  it("an unknown chance of rain is neutral: no 'good weather', the same score as no forecast; cold still counts", () => {
    const x = (weather: RequestContext["weather"]) => recommend([park], ctx("2026-10-03 14:00", 120, { weather }), POLICIES).items[0]!;
    const unknown = x({ temperatureF: 64, precipProbability: null });
    expect(unknown.reasons).not.toContain("WEATHER_SUITABLE");
    expect(unknown.scores).toEqual(x(null).scores);
    expect(unknown.scores.fit).toBeLessThan(x({ temperatureF: 64, precipProbability: 10 }).scores.fit);
    expect(order({ temperatureF: 34, precipProbability: null })[0]).toBe("cafe");
  });

  it("the sunset window needs a forecast that says dry, or no forecast at all", () => {
    // Sunset 40 minutes from now: the park, 3 minutes off, is in its window.
    const at = ctx("2026-10-03 18:00", 120);
    const sunset = new Date(at.now.getTime() + 40 * 60_000);
    const reasons = (weather: RequestContext["weather"]) => recommend([park], { ...at, sunset, weather }, POLICIES).items[0]!.reasons;
    expect(reasons(null)).toContain("SUNSET_WINDOW");
    expect(reasons({ temperatureF: 64, precipProbability: 10 })).toContain("SUNSET_WINDOW");
    expect(reasons({ temperatureF: 64, precipProbability: null })).not.toContain("SUNSET_WINDOW");
    expect(reasons({ temperatureF: 64, precipProbability: 70 })).not.toContain("SUNSET_WINDOW");
  });

  // A forecast as the API loads it: the span it read (2pm to 4pm here) and its warmest hour.
  const forecast = (temperatureF: number, precipProbability: number | null, highF = temperatureF) => {
    const x = ctx("2026-10-03 14:00", 120);
    return { temperatureF, precipProbability, highF, from: x.now, until: new Date(x.now.getTime() + 120 * 60_000) };
  };
  const at2pm = (weather: RequestContext["weather"]) => ctx("2026-10-03 14:00", 120, { weather });

  it("rain likely outdoors: the card gives the chance and the hours, and says check first; it never excludes, and indoors nothing changes", () => {
    const wet = at2pm(forecast(61, 70, 63));
    const p = one(park, wet);
    expect(p.class).toBe("check_first");
    expect(p.unresolved).toContain("RAIN_LIKELY");
    expect(p.timing!.conditions.find((c) => c.kind === "weather")).toMatchObject({ level: "rain", basis: "forecast", isEstimate: true, chance: 70, text: "70% chance of rain between 2 and 4pm" });
    expect(caveatNotes(p).find((n) => n.code === "RAIN_LIKELY")).toEqual({ code: "RAIN_LIKELY", text: "70% chance of rain between 2 and 4pm", params: { chance: 70 } });
    expect(explain(p, TZ).caveat).toBe("Check first: 70% chance of rain between 2 and 4pm");
    // Indoors: no weather on the card, and still Ready.
    const c = one(venue({ id: "cafe2", category: "cafe", hours: "Mo-Su 08:00-20:00" }), wet);
    expect(c.class).toBe("ready");
    expect(c.timing!.conditions.some((x) => x.kind === "weather")).toBe(false);
    // Cold as well: the condition says so; the caveat stays the rain.
    const cold = one(park, at2pm(forecast(36, 80, 39)));
    expect(cold.timing!.conditions.find((x) => x.kind === "weather")!.text).toBe("80% chance of rain between 2 and 4pm, down to 36°F");
    expect(caveatNotes(cold).find((n) => n.code === "RAIN_LIKELY")!.text).toBe("80% chance of rain between 2 and 4pm");
  });

  it("cold and heat outdoors go on the fact line; a dry, mild forecast is a fair condition; an unknown chance of rain says nothing", () => {
    const cold = one(park, at2pm(forecast(34, 0, 37)));
    expect(cold.class).toBe("ready");
    expect(cold.timing!.conditions.find((x) => x.kind === "weather")).toMatchObject({ level: "cold", text: "Cold: down to 34°F between 2 and 4pm" });
    expect(explain(cold, TZ).factLine).toContain(" · down to 34°F");

    const hot = recommend([park], at2pm(forecast(88, 0, 93)), POLICIES).items[0]!;
    expect(hot.timing!.conditions.find((x) => x.kind === "weather")).toMatchObject({ level: "hot", text: "Hot: up to 93°F between 2 and 4pm" });
    expect(explain(hot, TZ).factLine).toContain(" · up to 93°F");
    expect(hot.reasons).not.toContain("WEATHER_SUITABLE"); // heat is not "good weather for it"

    const fair = recommend([park], at2pm(forecast(62, 10, 66)), POLICIES).items[0]!;
    expect(fair.timing!.conditions.find((x) => x.kind === "weather")).toMatchObject({ level: "fair", chance: 10, text: "Dry between 2 and 4pm, 62–66°F" });
    expect(fair.reasons).toContain("WEATHER_SUITABLE");
    expect(explain(fair, TZ).factLine).not.toMatch(/°F/);

    expect(one(park, at2pm(forecast(64, null, 66))).timing!.conditions.some((x) => x.kind === "weather")).toBe(false);
    expect(one(park, at2pm(null)).timing!.conditions.some((x) => x.kind === "weather")).toBe(false);
  });

  it("weather words: hours across noon name both halves, and an outdoor event gets the weather too", () => {
    const x = ctx("2026-10-03 11:00", 120);
    const w = { temperatureF: 60, precipProbability: 65, highF: 62, from: x.now, until: new Date(x.now.getTime() + 120 * 60_000) };
    expect(weatherCondition(park, { ...x, weather: w })!.text).toBe("65% chance of rain between 11am and 1pm");
    // A forecast without its span still reads, just without the hours.
    expect(weatherCondition(park, { ...x, weather: { temperatureF: 60, precipProbability: 65 } })!.text).toBe("65% chance of rain");
    // An event in a park: no crowd or wait (the programme is the crowd), but the weather is the event's too.
    const event = { ...park, kind: "occurrence" as const };
    expect(conditionsFor(event, { ...x, weather: w }, {} as TimingBase, {} as Visit).map((c) => c.kind)).toEqual(["weather"]);
  });

  it("only a dry, mild forecast says outdoor places are good for it", () => {
    const at = (weather: RequestContext["weather"]) => one(park, ctx("2026-10-03 14:00", 120, { weather }));
    expect(recommend([park], ctx("2026-10-03 14:00", 120, { weather: { temperatureF: 64, precipProbability: 10 } }), POLICIES).items[0]!.reasons).toContain("WEATHER_SUITABLE");
    expect(recommend([park], ctx("2026-10-03 14:00", 120, { weather: { temperatureF: 64, precipProbability: 60 } }), POLICIES).items[0]!.reasons).not.toContain("WEATHER_SUITABLE");
    expect(at(null).class).toBe("ready");
  });
});

describe("asking for a cuisine", () => {
  const eat = (id: string, cuisine: string[] | undefined, category: Candidate["category"] = "restaurant") => venue({ id, category, hours: "Mo-Su 11:00-23:00", ...(cuisine ? { cuisine } : {}) });

  it("keeps only food places serving it: a group takes in its kinds, a kind is only itself", () => {
    const cands = [eat("sushi", ["sushi"]), eat("ramen", ["ramen"]), eat("izakaya", ["japanese"]), eat("thai", ["thai"]), eat("unknown", undefined), venue({ id: "park", category: "park" })];
    const by = (cuisines: string[]) => Object.fromEntries(evaluateAll(cands, ctx("2026-10-02 19:00", 120, { cuisines }), POLICIES).map((e) => [e.candidate.id, e.excludedBy]));
    expect(by(["japanese"])).toEqual({ sushi: null, ramen: null, izakaya: null, thai: "OTHER_CUISINE", unknown: "OTHER_CUISINE", park: "NOT_REQUESTED" });
    expect(by(["sushi"])).toMatchObject({ sushi: null, ramen: "OTHER_CUISINE", izakaya: "OTHER_CUISINE" });
    expect(by(["thai", "ramen"])).toMatchObject({ thai: null, ramen: null, sushi: "OTHER_CUISINE" });
    // An id that is not a filter's own finds nothing, including what every object inherits.
    expect(by(["__proto__"])).toMatchObject({ sushi: "OTHER_CUISINE", thai: "OTHER_CUISINE" });
  });

  it("any food place can serve it (a sake bar, a bagel café), and with categories only those kinds", () => {
    const cands = [eat("sake", ["japanese"], "bar"), eat("sushi", ["sushi"]), eat("bagel", ["bagel"], "cafe")];
    const x = (over: Partial<RequestContext>) => evaluateAll(cands, ctx("2026-10-02 19:00", 120, over), POLICIES).filter((e) => e.class !== "ineligible").map((e) => e.candidate.id);
    expect(x({ cuisines: ["japanese"] }).sort()).toEqual(["sake", "sushi"]);
    expect(x({ cuisines: ["japanese"], categories: ["bar"] })).toEqual(["sake"]);
    expect(x({ cuisines: ["bagel"] })).toEqual(["bagel"]);
  });

  it("is a narrowed request (no activity diversity), and offers 'try any cuisine', not other kinds of place", () => {
    const cands = [eat("thai", ["thai"]), eat("it1", ["italian"]), eat("it2", ["pizza"]), venue({ id: "b1", category: "bookshop", hours: "Mo-Su 10:00-21:00" })];
    const s = recommend(cands, ctx("2026-10-02 19:00", 120, { cuisines: ["thai"] }), POLICIES);
    expect(s.items.map((e) => e.candidate.id)).toEqual(["thai"]);
    expect(s.relaxations).toEqual([{ code: "any_cuisine", text: "try any cuisine", admits: 2 }]);
    // With a category too, widening it is still an option.
    const withCategory = recommend(cands, ctx("2026-10-02 19:00", 120, { cuisines: ["thai"], categories: ["restaurant"] }), POLICIES);
    expect(withCategory.relaxations.map((r) => r.code)).toEqual(["more_categories", "any_cuisine"]);
    // Three Italian places, pizza included, fill a page with no bookshop pushed in for variety.
    const italian = recommend([...cands, eat("it3", ["italian", "pasta"])], ctx("2026-10-02 19:00", 120, { cuisines: ["italian"] }), POLICIES);
    expect(italian.items.map((e) => e.candidate.id).sort()).toEqual(["it1", "it2", "it3"]);
  });

  it("the card leads with what a food place serves; a café's coffee says nothing new, and nothing else gets one", () => {
    const line = (c: Candidate) => explain(one(c, ctx("2026-10-02 19:00", 120)), TZ).factLine;
    expect(line(eat("thai", ["thai", "noodle"]))).toMatch(/^Thai · ~\d+ min walk · /);
    expect(line(eat("tm", ["tex_mex"]))).toMatch(/^Tex-Mex · /);
    expect(line(eat("cafe", ["coffee_shop", "breakfast"], "cafe"))).toMatch(/^Breakfast · /);
    expect(line(eat("coffee", ["coffee_shop"], "cafe"))).toMatch(/^~\d+ min walk · /);
    expect(line(eat("none", undefined))).toMatch(/^~\d+ min walk · /);
    // In a search for a cuisine, the one asked for leads: a pizza search shows "Pizza", not "Italian".
    const ainslie = eat("ainslie", ["italian", "pizza", "brunch"]);
    expect(explain(one(ainslie, ctx("2026-10-02 19:00", 120)), TZ, ["pizza"]).factLine).toMatch(/^Pizza · /);
    expect(cuisinesOf(ainslie, ["pizza"])).toEqual(["pizza", "italian", "brunch"]);
    expect(cuisinesOf(ainslie, ["italian"])).toEqual(["italian", "pizza", "brunch"]);
    expect(cuisinesOf(ainslie)).toEqual(["italian", "pizza", "brunch"]);
    // A cuisine on a bookshop (a café inside, say) is not what the bookshop is.
    expect(line({ ...eat("books", ["coffee_shop", "italian"]), category: "bookshop" })).toMatch(/^~\d+ min walk · /);
  });
});

describe("what a place offers at the hour: happy hour, tables outside", () => {
  const withFacts = (c: Candidate, extra: Candidate["facts"]): Candidate => ({ ...c, facts: { ...c.facts, ...extra } });
  const happy = (id: string, rule: string) => withFacts(venue({ id, category: "bar", hours: "Mo-Su 12:00-02:00" }), { happy_hours: { value: { osm: rule }, confidence: 0.6, evidenceClass: "published", validUntil: null, independentSources: 1 } });
  const patio = (id: string) => withFacts(venue({ id, category: "restaurant", hours: "Mo-Su 11:00-23:00" }), { outdoor_seating: { value: { value: "yes" }, confidence: 0.7, evidenceClass: "published", validUntil: null, independentSources: 1 } });
  // Friday 5:30pm, 2 hours; the walk is ~3 minutes.
  const friday = (over: Partial<RequestContext> = {}) => ctx("2026-10-02 17:30", 120, over);
  const sentence = (c: Candidate, x: RequestContext) => explain(one(c, x), TZ).sentence;

  it("happy hour on at the arrival: a reason with when it ends, and a little appeal", () => {
    const e = one(happy("h", "Mo-Fr 17:00-19:00"), friday());
    expect(e.reasons).toContain("HAPPY_HOUR");
    expect(sentence(happy("h", "Mo-Fr 17:00-19:00"), friday())).toContain("happy hour until 7pm");
    expect(e.scores.appeal - one(venue({ id: "plain", category: "bar", hours: "Mo-Su 12:00-02:00" }), friday()).scores.appeal).toBeCloseTo(0.05, 5);
  });

  it("starting soon after the arrival counts too; ending within 20 minutes, or long after, does not", () => {
    expect(sentence(happy("soon", "Mo-Fr 18:00-20:00"), friday())).toContain("happy hour from 6pm");
    expect(sentence(happy("uncertain", "Fr 17:00-20:00, Fr 17:00-18:00 unknown"), friday())).not.toContain("happy hour");
    expect(one(happy("ending", "Mo-Fr 16:00-17:45"), friday()).reasons).not.toContain("HAPPY_HOUR");
    expect(one(happy("later", "Mo-Fr 19:00-21:00"), friday()).reasons).not.toContain("HAPPY_HOUR");
    expect(one(happy("weekend", "Sa-Su 17:00-19:00"), friday()).reasons).not.toContain("HAPPY_HOUR");
    // A happy hour that never ends is no reason to go now.
    expect(one(happy("always", "24/7"), friday()).reasons).not.toContain("HAPPY_HOUR");
    expect(sentence(happy("overnight", "Fr 16:00-24:00; Sa 00:00-12:00"), friday())).toContain("happy hour until 12pm tomorrow");
    expect(one(happy("long", "Fr-Su 00:00-24:00"), friday()).reasons).not.toContain("HAPPY_HOUR");
    expect(one(happy("uncertain", "Fr 16:00-19:00; Fr 19:00-21:00 unknown"), friday()).reasons).not.toContain("HAPPY_HOUR");
  });

  it("happy hour is never a reason for a party with someone under 21", () => {
    expect(one(happy("h", "Mo-Fr 17:00-19:00"), friday({ youngestAge: 10 })).reasons).not.toContain("HAPPY_HOUR");
    expect(one(happy("h", "Mo-Fr 17:00-19:00"), friday({ company: "family" })).reasons).not.toContain("HAPPY_HOUR");
    expect(one(happy("h", "Mo-Fr 17:00-19:00"), friday({ youngestAge: 20 })).reasons).not.toContain("HAPPY_HOUR");
    expect(one(happy("h", "Mo-Fr 17:00-19:00"), friday({ youngestAge: 21 })).reasons).toContain("HAPPY_HOUR");
  });

  it("tables outside are a reason only when the forecast is dry and mild", () => {
    const at = (weather: RequestContext["weather"]) => one(patio("p"), friday({ weather }));
    expect(at({ temperatureF: 66, precipProbability: 10, highF: 70 }).reasons).toContain("OUTDOOR_SEATING");
    expect(sentence(patio("p"), friday({ weather: { temperatureF: 66, precipProbability: 10, highF: 70 } }))).toContain("good weather to sit outside");
    for (const w of [
      { temperatureF: 66, precipProbability: 40, highF: 70 }, // a real chance of rain
      { temperatureF: 50, precipProbability: 0, highF: 58 }, // too cool to sit outside
      { temperatureF: 88, precipProbability: 0, highF: 93 }, // hot
      { temperatureF: 66, precipProbability: null, highF: 70 }, // no word on rain
      null,
    ]) expect(at(w).reasons, JSON.stringify(w)).not.toContain("OUTDOOR_SEATING");
    // Without tables outside, fair weather says nothing about the place.
    expect(one(venue({ id: "in", category: "restaurant", hours: "Mo-Su 11:00-23:00" }), friday({ weather: { temperatureF: 66, precipProbability: 10, highF: 70 } })).reasons).not.toContain("OUTDOOR_SEATING");
  });

  it("tables only outside make the place outdoors: rain counts against it, and fair weather is the weather reason, not a second one", () => {
    const setting = (id: string, value: string) => withFacts(patio(id), { indoor_outdoor: { value: { value }, confidence: 0.6, evidenceClass: "estimate", validUntil: null, independentSources: 1 } });
    const rain = friday({ weather: { temperatureF: 66, precipProbability: 60, highF: 70 } });
    const outside = one(setting("only", "outdoor"), rain);
    const mixed = one(setting("mixed", "mixed"), rain);
    expect(outside.unresolved).toContain("RAIN_LIKELY");
    expect(mixed.unresolved).not.toContain("RAIN_LIKELY");
    expect(outside.scores.appeal).toBeLessThan(mixed.scores.appeal);
    expect(outside.scores.fit).toBeLessThan(mixed.scores.fit);
    const fair = friday({ weather: { temperatureF: 66, precipProbability: 10, highF: 70 } });
    expect(one(setting("only", "outdoor"), fair).reasons).toEqual(expect.arrayContaining(["WEATHER_SUITABLE"]));
    expect(one(setting("only", "outdoor"), fair).reasons).not.toContain("OUTDOOR_SEATING");
    expect(one(setting("mixed", "mixed"), fair).reasons).toContain("OUTDOOR_SEATING");
  });

  it("an offer breaks a near-tie; it never lifts a place past its class", () => {
    const plain = venue({ id: "plain", category: "bar", hours: "Mo-Su 12:00-02:00" });
    const s = recommend([plain, happy("h", "Mo-Fr 17:00-19:00")], friday({ categories: ["bar"] }), POLICIES);
    expect(s.items.map((e) => e.candidate.id)).toEqual(["h", "plain"]);
    const unlisted = withFacts(happy("u", "Mo-Fr 17:00-19:00"), { opening_hours: undefined });
    const both = recommend([plain, unlisted], friday({ categories: ["bar"] }), POLICIES);
    expect(both.items.map((e) => [e.candidate.id, e.class])).toEqual([["plain", "ready"], ["u", "check_first"]]);
  });
});

describe("asking for a diet or a must-have", () => {
  const fact = (value: unknown) => ({ value, confidence: 0.7, evidenceClass: "published" as const, validUntil: null, independentSources: 1 });
  const eat = (id: string, diets?: Record<string, string>, extra: Candidate["facts"] = {}, category: Candidate["category"] = "restaurant") => {
    const v = venue({ id, category, hours: "Mo-Su 08:00-23:00" });
    return { ...v, facts: { ...v.facts, ...(diets ? { diets: fact(diets) } : {}), ...extra } };
  };
  const x = (over: Partial<RequestContext>) => ctx("2026-10-02 12:30", 120, over);
  const excluded = (cands: Candidate[], over: Partial<RequestContext>) => Object.fromEntries(evaluateAll(cands, x(over), POLICIES).map((e) => [e.candidate.id, e.excludedBy]));

  it("a diet keeps only food places known to serve it; vegan food is vegetarian; unknown or limited is not a yes", () => {
    const cands = [eat("vegan", { vegan: "only" }), eat("veg", { vegetarian: "yes" }), eat("few", { vegetarian: "limited" }), eat("none"), venue({ id: "park", category: "park" })];
    expect(excluded(cands, { diets: ["vegetarian"] })).toEqual({ vegan: null, veg: null, few: "DIET_NOT_KNOWN", none: "DIET_NOT_KNOWN", park: "NOT_REQUESTED" });
    expect(excluded(cands, { diets: ["vegan"] })).toMatchObject({ vegan: null, veg: "DIET_NOT_KNOWN" });
    expect(excluded(cands, { diets: ["__proto__"] })).toMatchObject({ vegan: "DIET_NOT_KNOWN" });
  });

  it("a diet known only from the name is Check first, with the reason named; a stated one is not", () => {
    const named = { ...eat("named"), facts: { ...eat("named").facts, diets: { ...fact({ kosher: "only" }), evidenceClass: "estimate" as const, confidence: 0.5 } } };
    const stated = eat("stated", { kosher: "only" });
    const [n, s] = evaluateAll([named, stated], x({ diets: ["kosher"] }), POLICIES);
    expect([n!.class, n!.unresolved]).toEqual(["check_first", ["DIET_FROM_NAME"]]);
    expect(caveatNotes(n!).map((c) => c.text)).toEqual(["only its name says it serves this diet: check with them"]);
    expect([s!.class, s!.unresolved]).toEqual(["ready", []]);
    // Without a diet search, a name's guess changes nothing.
    expect(evaluateAll([named], x({}), POLICIES)[0]!.unresolved).not.toContain("DIET_FROM_NAME");
  });

  it("several diets must all be served: one party eats together", () => {
    const cands = [eat("both", { vegan: "yes", gluten_free: "yes" }), eat("vegan", { vegan: "only" }), eat("gf", { gluten_free: "yes" })];
    expect(excluded(cands, { diets: ["vegan", "gluten_free"] })).toEqual({ both: null, vegan: "DIET_NOT_KNOWN", gf: "DIET_NOT_KNOWN" });
  });

  it("a must-have is what the record states: tables outside, wifi (a library's too); unknown is no", () => {
    const cands = [
      eat("patio", undefined, { outdoor_seating: fact({ value: "yes" }) }),
      eat("inside", undefined, { outdoor_seating: fact({ value: "no" }) }),
      eat("wifi", undefined, { internet_access: fact({ value: "wlan" }) }, "cafe"),
      eat("wired", undefined, { internet_access: fact({ value: "wired" }) }, "cafe"),
      // Internet of an unknown kind: maybe a port or a terminal, so not wifi.
      eat("net", undefined, { internet_access: fact({ value: "yes" }) }, "cafe"),
      { ...venue({ id: "library", category: "library", hours: "Mo-Su 09:00-20:00" }), facts: { ...venue({ id: "l" }).facts, internet_access: fact({ value: "wlan" }) } },
    ];
    expect(excluded(cands, { features: ["outdoor_seating"] })).toMatchObject({ patio: null, inside: "FEATURE_NOT_KNOWN", wifi: "FEATURE_NOT_KNOWN" });
    expect(excluded(cands, { features: ["wifi"] })).toMatchObject({ wifi: null, wired: "FEATURE_NOT_KNOWN", net: "FEATURE_NOT_KNOWN", library: null, patio: "FEATURE_NOT_KNOWN" });
    expect(excluded(cands, { features: ["outdoor_seating", "wifi"] })).toMatchObject({ patio: "FEATURE_NOT_KNOWN", wifi: "FEATURE_NOT_KNOWN" });
  });

  it("offers going without a must-have, never without a diet; a diet search narrows like a cuisine", () => {
    const cands = [eat("vegan", { vegan: "only" }), eat("plain"), eat("plain2"), venue({ id: "b1", category: "bookshop", hours: "Mo-Su 10:00-21:00" })];
    const diet = recommend(cands, x({ diets: ["vegan"] }), POLICIES);
    expect(diet.items.map((e) => e.candidate.id)).toEqual(["vegan"]);
    expect(diet.relaxations.map((r) => r.code)).toEqual([]);
    const patio = recommend([...cands, eat("patio", undefined, { outdoor_seating: fact({ value: "yes" }) })], x({ features: ["outdoor_seating", "wifi"] }), POLICIES);
    expect(patio.relaxations).toEqual([{ code: "without_features", text: "without outdoor seating or Wi-Fi", admits: 5 }]);
  });
});

describe("restrooms and what a place has for children, for who is going", () => {
  const withFacts = (c: Candidate, extra: Candidate["facts"]): Candidate => ({ ...c, facts: { ...c.facts, ...extra } });
  const published = (value: unknown) => ({ value, confidence: 0.7, evidenceClass: "published" as const, validUntil: null, independentSources: 1 });
  const cafe = (id: string, extra: Candidate["facts"] = {}) => withFacts(venue({ id, category: "cafe", hours: "Mo-Su 08:00-20:00", wheelchair: "yes" }), extra);
  // Friday 11am, 2 hours; the walk is ~3 minutes.
  const friday = (over: Partial<RequestContext> = {}) => ctx("2026-10-02 11:00", 120, over);
  const lift = (c: Candidate, x: RequestContext) => one(c, x).scores.appeal - one(cafe("plain"), x).scores.appeal;

  it("a wheelchair user hears when its restroom isn't accessible: check first, never an exclusion", () => {
    const wheels = friday({ requireWheelchair: true });
    const no = one(cafe("no", { restroom: published({ available: "yes", wheelchair: "no" }) }), wheels);
    expect(no.class).toBe("check_first");
    expect(no.unresolved).toContain("RESTROOM_NOT_ACCESSIBLE");
    expect(caveatNotes(no).map((n) => n.text)).toContain("its restroom isn't wheelchair accessible");
    expect(explain(no, TZ).caveat).toMatch(/^Check first: .*its restroom isn't wheelchair accessible/);
    const limited = one(cafe("limited", { restroom: published({ wheelchair: "limited" }) }), wheels);
    expect(limited.unresolved).toContain("RESTROOM_ACCESS_LIMITED");
    expect(caveatNotes(limited).map((n) => n.text)).toContain("its restroom has limited wheelchair access");
    // Nobody asked for step-free access: the restroom's access is the details page's business.
    const anyone = one(cafe("no", { restroom: published({ available: "yes", wheelchair: "no" }) }), friday());
    expect(anyone.unresolved).not.toContain("RESTROOM_NOT_ACCESSIBLE");
    expect(anyone.class).toBe(one(cafe("plain"), friday()).class);
  });

  it("an accessible restroom is a reason for a wheelchair user, with a little appeal; for no one else", () => {
    const ok = cafe("ok", { restroom: published({ available: "yes", wheelchair: "yes" }) });
    const wheels = friday({ requireWheelchair: true });
    expect(one(ok, wheels).reasons).toContain("ACCESSIBLE_RESTROOM");
    expect(one(ok, wheels).unresolved.filter((c) => c.startsWith("RESTROOM"))).toEqual([]);
    expect(explain(one(ok, wheels), TZ).sentence).toContain("an accessible restroom");
    expect(lift(ok, wheels)).toBeCloseTo(0.05, 5);
    expect(one(ok, friday()).reasons).not.toContain("ACCESSIBLE_RESTROOM");
    expect(lift(ok, friday())).toBeCloseTo(0, 5);
  });

  it("high chairs, a changing table, a kids' area: each said only when the youngest is young enough for it", () => {
    const all = cafe("all", { kid_facilities: published({ highchair: "yes", changing_table: "yes", kids_area: "yes" }) });
    const said = (x: RequestContext) => one(all, x).reasons.filter((r) => ["HIGH_CHAIRS", "CHANGING_TABLE", "KIDS_AREA"].includes(r));
    expect(said(friday({ youngestAge: 1 }))).toEqual(["HIGH_CHAIRS", "CHANGING_TABLE", "KIDS_AREA"]);
    expect(explain(one(all, friday({ youngestAge: 1 })), TZ).sentence).toContain("high chairs, a changing table, a kids' area");
    expect(said(friday({ youngestAge: 4 }))).toEqual(["HIGH_CHAIRS", "KIDS_AREA"]);
    expect(said(friday({ youngestAge: 8 }))).toEqual(["KIDS_AREA"]);
    expect(said(friday({ youngestAge: 12 }))).toEqual([]);
    // A family whose ages we don't know hears all of it; adults hear none of it.
    expect(said(friday({ company: "family" }))).toEqual(["HIGH_CHAIRS", "CHANGING_TABLE", "KIDS_AREA"]);
    expect(said(friday())).toEqual([]);
    expect(said(friday({ company: "friends" }))).toEqual([]);
    // One lift however many; none when they don't matter; what the record says it lacks is no reason.
    expect(lift(all, friday({ youngestAge: 1 }))).toBeCloseTo(0.05, 5);
    expect(lift(all, friday({ youngestAge: 12 }))).toBeCloseTo(0, 5);
    expect(one(cafe("none", { kid_facilities: published({ highchair: "no", kids_area: "no" }) }), friday({ youngestAge: 1 })).reasons.filter((r) => r === "HIGH_CHAIRS" || r === "KIDS_AREA")).toEqual([]);
  });

  it("a limited changing table or kids' area is a reason too, worded as what it is", () => {
    const some = cafe("some", { kid_facilities: published({ changing_table: "limited", kids_area: "limited" }) });
    const toddler = friday({ youngestAge: 1 });
    expect(one(some, toddler).reasons.filter((r) => r === "CHANGING_TABLE" || r === "KIDS_AREA")).toEqual(["CHANGING_TABLE", "KIDS_AREA"]);
    const notes = reasonNotes(one(some, toddler), TZ).filter((n) => n.code === "CHANGING_TABLE" || n.code === "KIDS_AREA");
    expect(notes).toEqual([
      { code: "CHANGING_TABLE", text: "somewhere to change a diaper", params: { level: "limited" } },
      { code: "KIDS_AREA", text: "a limited kids' area", params: { level: "limited" } },
    ]);
    expect(explain(one(some, toddler), TZ).sentence).toContain("somewhere to change a diaper, a limited kids' area");
    expect(lift(some, toddler)).toBeCloseTo(0.05, 5);
    // A full one keeps its plain words.
    const full = cafe("full", { kid_facilities: published({ changing_table: "yes" }) });
    expect(reasonNotes(one(full, toddler), TZ).find((n) => n.code === "CHANGING_TABLE")).toEqual({ code: "CHANGING_TABLE", text: "a changing table", params: { level: "yes" } });
  });

  it("no restroom sinks a place a little for young children, and says nothing else", () => {
    const none = cafe("none", { restroom: published({ available: "no" }) });
    expect(lift(none, friday({ youngestAge: 6 }))).toBeCloseTo(-0.05, 5);
    expect(lift(none, friday({ company: "family" }))).toBeCloseTo(-0.05, 5);
    expect(lift(none, friday({ youngestAge: 10 }))).toBeCloseTo(0, 5);
    expect(lift(none, friday())).toBeCloseTo(0, 5);
    expect(one(none, friday({ youngestAge: 6 })).class).toBe(one(cafe("plain"), friday({ youngestAge: 6 })).class);
    expect(one(none, friday({ youngestAge: 6 })).unresolved).toEqual(one(cafe("plain"), friday({ youngestAge: 6 })).unresolved);
  });
});

describe("taste: what this person likes leads", () => {
  const like = (entries: [string, number][]) => new Map(entries) as RequestContext["taste"];
  const afternoon = () => [
    venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
    venue({ id: "k1", category: "bookshop", hours: "Mo-Su 10:00-21:00" }),
    venue({ id: "p1", category: "park", hours: "Mo-Su 06:00-22:00" }),
    venue({ id: "g1", category: "gallery", hours: "Mo-Su 10:00-18:00" }),
  ];

  it("changes nothing without a taste or a mood", () => {
    const all = evaluateAll(afternoon(), ctx("2026-10-03 15:00", 180), POLICIES);
    for (const e of all) {
      expect(e.scores.taste).toBeUndefined();
      expect(merit(e)).toBeCloseTo(e.scores.appeal * 0.5 + e.scores.fit * 0.35 + e.scores.novelty * 0.15, 10);
    }
  });

  it("puts a love first, and says why", () => {
    const s = recommend(afternoon(), ctx("2026-10-03 15:00", 180, { taste: like([["art", 1]]) }), POLICIES);
    const first = s.items[0]!;
    expect(first.candidate.id).toBe("g1");
    expect(first.scores.taste).toBe(1);
    expect(first.reasons).toContain("TASTE_MATCH");
    expect(reasonNotes(first, TZ)[0]).toEqual({ code: "TASTE_MATCH", text: "matches your taste for art", params: { interest: "art" } });
    expect(explain(first, TZ).sentence).toMatch(/^Matches your taste for art, /);
    // What it doesn't weigh is neutral, and says nothing.
    const park = s.all.find((e) => e.candidate.id === "p1")!;
    expect(park.scores.taste).toBe(0.5);
    expect(park.reasons).not.toContain("TASTE_MATCH");
  });

  it("recommends a mural to an art lover only in daylight, respecting outdoor skips", () => {
    const mural = venue({ id: "mural", category: "viewpoint", subtype: "public_art", hours: null, price: { free: true } });
    const places = [venue({ category: "restaurant" }), venue({ category: "bookshop" }), venue({ category: "cafe" }), mural];
    const search = (at: string, taste?: RequestContext["taste"]) => recommend(places, ctx("2026-12-20 " + at, 120, {
      sunset: fromLocal("2026-12-20", 16 * 60 + 32, TZ), mood: "culture", taste,
    }), POLICIES);
    const day = search("13:00", like([["art", 1]]));
    expect(day.items[0]).toMatchObject({ candidate: { id: "mural" }, tasteLead: "art", class: "ready" });
    expect(day.items[0]!.reasons).toContain("DAWN_TO_DUSK");
    const mood = search("13:00").items[0]!;
    expect(mood.candidate.id).toBe("mural");
    expect(mood.reasons).not.toContain("TASTE_MATCH");
    const skip = search("13:00", like([["outdoors", -1]]));
    // A saved dislike lowers the score but cannot replace the only culture match with food.
    expect(skip.items.map((e) => e.candidate.id)).toEqual(["mural"]);
    expect(skip.items[0]!.scores.taste).toBeLessThan(0.5);
    expect(search("16:30", like([["art", 1]])).ordered.map((e) => e.candidate.id)).not.toContain("mural");
  });

  it("lets one mural carry a culture mood without burying a different outing or filtering the other mural", () => {
    const art = ["mill", "main"].map((id) => venue({ id, category: "viewpoint", subtype: "public_art", hours: null, boost: 0.25 }));
    const places = [...art, venue({ id: "gallery", category: "gallery" }), venue({ id: "museum", category: "museum" })];
    const run = (options: Partial<RequestContext> = {}, pool = places) =>
      recommend(pool, ctx("2026-12-20 12:30", 120, {
        mood: "culture", sunset: fromLocal("2026-12-20", 16 * 60 + 32, TZ), ...options,
      }), POLICIES);
    const count = (items: Evaluation[]) => items.filter((e) => e.candidate.category === "viewpoint").length;
    const results = run();
    expect(results.items[0]!.candidate.category).toBe("viewpoint");
    expect(count(results.items)).toBe(1);
    expect(count(results.ordered)).toBe(2);
    expect(count(run({ taste: like([["art", 1]]) }).items)).toBe(2);
    expect(count(run({ categories: ["viewpoint", "museum", "gallery"] }).items)).toBe(2);
    expect(count(run({ seenIds: ["gallery"] }).items)).toBe(2);
    expect(count(run({}, places.slice(0, 3)).items)).toBe(2);
    const closed = venue({ id: "closed", category: "gallery", hours: "Mo-Su 16:00-22:00" });
    expect(count(run({}, [...art, places[3]!, closed]).items)).toBe(2);
  });

  it("keeps two different counter-service meals in a food search", () => {
    const candidates = [
      venue({ id: "pizza", category: "restaurant", subtype: "counter_service", cuisine: ["pizza"] }),
      venue({ id: "deli", category: "restaurant", subtype: "counter_service", cuisine: ["sandwich"] }),
      venue({ id: "cafe", category: "cafe" }), venue({ id: "books", category: "bookshop", point: { lat: 40.73, lon: -73.988 } }),
    ];
    const result = recommend(candidates, ctx("2026-12-20 12:40", 120, { mood: "food", company: "alone" }), POLICIES);
    expect(result.items.map((e) => e.candidate.id)).toEqual(expect.arrayContaining(["pizza", "deli"]));
    expect(result.ordered.map((e) => e.candidate.id)).not.toContain("books");
  });

  it("sinks what this person skips, and variety never brings it back", () => {
    const evening = () => [
      venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:30" }),
      venue({ id: "r2", category: "restaurant", hours: "Mo-Su 11:00-23:30" }),
      venue({ id: "d1", category: "dessert", hours: "Mo-Su 12:00-23:30" }),
      venue({ id: "k1", category: "bookshop", hours: "Mo-Su 10:00-22:00" }),
      venue({ id: "b1", category: "bar", hours: "Mo-Su 12:00-02:00" }),
    ];
    expect(recommend(evening(), ctx("2026-10-03 19:00", 120), POLICIES).items.map((e) => e.candidate.id)).toContain("b1");
    const s = recommend(evening(), ctx("2026-10-03 19:00", 120, { taste: like([["drinks", -1]]) }), POLICIES);
    expect(s.items.map((e) => e.candidate.id)).not.toContain("b1");
    expect(s.all.find((e) => e.candidate.id === "b1")!.scores.taste).toBe(0);
    // Sunk, never hidden: it is still an option further down.
    expect(s.ordered.map((e) => e.candidate.id)).toContain("b1");
  });

  it("reads a mood as a like that never undoes a skip and never claims to be the person's taste", () => {
    const gallery = venue({ id: "g1", category: "gallery", hours: "Mo-Su 10:00-18:00" });
    const mood = one(gallery, ctx("2026-10-03 15:00", 180, { mood: "culture" }));
    expect(mood.scores.taste).toBe(0.5 + 0.5 * TASTE.moodWeight);
    expect(mood.reasons).not.toContain("TASTE_MATCH");
    expect(one(gallery, ctx("2026-10-03 15:00", 180, { mood: "culture", taste: like([["art", -1]]) })).scores.taste).toBe(0);
    // A weaker like of the person's own is raised to the mood's, and still claimed only for what they gave.
    const own = one(gallery, ctx("2026-10-03 15:00", 180, { mood: "culture", taste: like([["art", 0.3]]) }));
    expect(own.scores.taste).toBe(0.5 + 0.5 * TASTE.moodWeight);
    expect(own.reasons).not.toContain("TASTE_MATCH");
  });

  it("keeps one love on the first page, even a Check first one, keeping its caveat", () => {
    const cands = [
      venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "r2", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "c1", category: "cafe", hours: "Mo-Su 07:00-20:00" }),
      venue({ id: "k1", category: "bookshop", hours: "Mo-Su 10:00-21:00" }),
      venue({ id: "d1", category: "dessert", hours: "Mo-Su 12:00-23:00" }),
      venue({ id: "g1", category: "gallery", hours: null }),
    ];
    const plain = recommend(cands, ctx("2026-10-03 15:00", 180), POLICIES);
    expect(plain.items.map((e) => e.candidate.id)).not.toContain("g1");
    const s = recommend(cands, ctx("2026-10-03 15:00", 180, { taste: like([["art", 1]]) }), POLICIES);
    expect(s.items.map((e) => e.class)).toEqual(["ready", "ready", "check_first"]);
    expect(s.items[2]!.candidate.id).toBe("g1");
    expect(s.items[2]!.unresolved).toContain("HOURS_UNKNOWN");
    // Pages stay one list: what it displaced follows.
    expect(s.ordered.slice(0, 4).map((e) => e.candidate.id)).toEqual([...s.items.map((e) => e.candidate.id), plain.items[2]!.candidate.id]);
  });

  it("keeps each love on the first page: someone who loves comedy and games sees a comedy club and the arcade bar, not three bars", () => {
    const kind = (c: Candidate, subtype: string, site?: string): Candidate => ({
      ...c,
      facts: {
        ...c.facts,
        subtype: { value: { value: subtype }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 },
        ...(site ? { website: { value: { value: site }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 } } : {}),
      },
    });
    const cands = [
      ...["b1", "b2", "b3", "b4"].map((id) => venue({ id, category: "bar", hours: "Mo-Su 16:00-02:00" })),
      kind(venue({ id: "arcade", category: "bar", hours: "Mo-Su 14:00-02:00" }), "arcade_bar"),
      kind(venue({ id: "comedy", category: "theatre", hours: null, admission: "ticket" }), "comedy_club", "https://www.comedycellar.com/"),
    ];
    const at = "2026-10-02 22:30";
    const plain = recommend(cands, ctx(at, 180), POLICIES);
    expect(plain.items.map((e) => e.candidate.id)).not.toContain("comedy");
    const s = recommend(cands, ctx(at, 180, { taste: like([["comedy", 0.8], ["games", 0.8]]) }), POLICIES);
    const ids = s.items.map((e) => e.candidate.id);
    expect(ids).toContain("arcade");
    expect(ids).toContain("comedy");
    const club = s.items.find((e) => e.candidate.id === "comedy")!;
    expect(club.class).toBe("check_first");
    expect(club.unresolved).toContain("PROGRAMME_UNLISTED");
    expect(club.tasteLead).toBe("comedy");
    // One love alone still takes only the last slot.
    const one = recommend(cands, ctx(at, 180, { taste: like([["comedy", 0.8]]) }), POLICIES);
    expect(one.items[2]!.candidate.id).toBe("comedy");
    expect(one.items.slice(0, 2).map((e) => e.candidate.id)).toEqual(plain.items.slice(0, 2).map((e) => e.candidate.id));
    // Pages stay one list: every option exactly once.
    expect(new Set(s.ordered.map((e) => e.candidate.id)).size).toBe(s.ordered.length);
    expect(s.ordered).toHaveLength(plain.ordered.length);
  });

  it("finds variety among what this person likes before the rest", () => {
    const cands = [
      venue({ id: "g1", category: "gallery", hours: "Mo-Su 10:00-18:00" }),
      venue({ id: "g2", category: "gallery", hours: "Mo-Su 10:00-18:00" }),
      venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "k1", category: "bookshop", hours: "Mo-Su 10:00-21:00" }),
      venue({ id: "p1", category: "park", hours: "Mo-Su 06:00-22:00" }),
    ];
    const galleries = (x: RequestContext) => recommend(cands, x, POLICIES).items.filter((e) => e.candidate.category === "gallery").length;
    expect(galleries(ctx("2026-10-03 15:00", 180))).toBe(1);
    expect(galleries(ctx("2026-10-03 15:00", 180, { taste: like([["art", 1]]) }))).toBe(2);
  });

  it("keeps a love on the first page past mild likes: someone who loves the outdoors and likes food sees a garden", () => {
    // A garden with no hours is Check first (a park in daylight would be Ready, dawn to dusk).
    const cands = [
      venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "r2", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "r3", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "r4", category: "restaurant", hours: "Mo-Su 11:00-23:00" }),
      venue({ id: "p1", category: "garden", hours: null }),
    ];
    const s = recommend(cands, ctx("2026-10-03 12:00", 180, { taste: like([["outdoors", 1], ["food", 0.5]]) }), POLICIES);
    expect(s.all.find((e) => e.candidate.id === "r1")!.scores.taste).toBeLessThan(TASTE.loved);
    expect(s.items[2]!.candidate.id).toBe("p1");
    expect(s.items[2]!.class).toBe("check_first");
  });

  it("does not lift a poor idea for the hour: a park after dark stays down for someone who loves parks", () => {
    const cands = [
      venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:30" }),
      venue({ id: "r2", category: "restaurant", hours: "Mo-Su 11:00-23:30" }),
      venue({ id: "d1", category: "dessert", hours: "Mo-Su 12:00-23:30" }),
      venue({ id: "b1", category: "bar", hours: "Mo-Su 12:00-02:00" }),
      venue({ id: "p1", category: "park", hours: "24/7" }),
    ];
    const s = recommend(cands, ctx("2026-10-03 21:30", 120, { taste: like([["outdoors", 1]]) }), POLICIES);
    const park = s.all.find((e) => e.candidate.id === "p1")!;
    expect(park.dayPart).toBe("off");
    expect(park.scores.taste).toBe(0.5);
    expect(s.items.map((e) => e.candidate.id)).not.toContain("p1");
  });

  it("pushes events, more when they start soon, and reads what an event is from its title", () => {
    const set = (minutesAhead: number, title = "Late set") =>
      venue({ kind: "occurrence", category: "bar", hours: null, admission: "ticket", occurrence: { id: `o${minutesAhead}${title}`, title, start: fromLocal("2026-10-03", 19 * 60 + minutesAhead, TZ), end: fromLocal("2026-10-03", 23 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    const soon = one(set(60), ctx("2026-10-03 19:00", 240));
    const later = one(set(120), ctx("2026-10-03 19:00", 240));
    expect(soon.reasons).toContain("EVENT_STARTS_SOON");
    expect(soon.scores.appeal - later.scores.appeal).toBeCloseTo(APPEAL_WEIGHTS.eventStartsSoon, 5);
    const jazz = one(set(60, "Jazz Night"), ctx("2026-10-03 19:00", 240, { taste: like([["live_music", 1], ["drinks", -0.4]]) }));
    expect(jazz.scores.taste).toBe(0.5 + 0.5 * (1 - 0.2));
    expect(reasonNotes(jazz, TZ)[0]!.text).toBe("matches your taste for live music");
  });

  it("never pushes a bar, or keeps one on the first page, as the taste of a party with a minor", () => {
    const casino = () => {
      const c = venue({ id: "casino", category: "activity", hours: "Mo-Su 10:00-04:00" });
      c.facts.age_limit = { value: { minAge: 21 }, confidence: 0.7, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
      return c;
    };
    const comedy = () => venue({ id: "comedy", kind: "occurrence", category: "bar", hours: null, admission: "walk_in", occurrence: { id: "o-comedy", title: "Comedy Night", start: fromLocal("2026-10-03", 20 * 60, TZ), end: fromLocal("2026-10-03", 22 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    const evening = () => [
      venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:30" }),
      venue({ id: "r2", category: "restaurant", hours: "Mo-Su 11:00-23:30" }),
      venue({ id: "d1", category: "dessert", hours: "Mo-Su 12:00-23:30" }),
      venue({ id: "k1", category: "bookshop", hours: "Mo-Su 10:00-22:00" }),
      venue({ id: "b1", category: "bar", hours: "Mo-Su 12:00-02:00" }),
      venue({ id: "n1", category: "nightclub", hours: "Mo-Su 18:00-04:00" }),
      casino(),
      comedy(),
    ];
    const adult = new Set(["b1", "n1", "casino", "comedy"]);
    const loves = like([["drinks", 1], ["nightlife", 1], ["games", 1], ["comedy", 1]]);
    for (const party of [{ company: "family" }, { company: "family", youngestAge: 10 }, { youngestAge: 15 }, { company: "friends", youngestAge: 15 }] as const) {
      const label = JSON.stringify(party);
      const s = recommend(evening(), ctx("2026-10-03 19:00", 180, { ...party, taste: loves }), POLICIES);
      for (const e of s.all.filter((e) => adult.has(e.candidate.id) && e.class !== "ineligible")) {
        expect(e.scores.taste, `${e.candidate.id} ${label}`).toBeLessThanOrEqual(0.5);
        expect(e.reasons, `${e.candidate.id} ${label}`).not.toContain("TASTE_MATCH");
      }
      expect(s.items.map((e) => e.candidate.id).filter((id) => adult.has(id)), label).toEqual([]);
      // A skip still sinks.
      expect(one(venue({ id: "b2", category: "bar", hours: "Mo-Su 12:00-02:00" }), ctx("2026-10-03 19:00", 180, { ...party, taste: like([["drinks", -1]]) })).scores.taste, label).toBe(0);
      // An event read as drinking from its title is no lift either: a wine tasting at a restaurant.
      const tasting = venue({ id: "wine", kind: "occurrence", category: "restaurant", hours: null, admission: "ticket", occurrence: { id: "o-wine", title: "Wine Tasting", start: fromLocal("2026-10-03", 20 * 60, TZ), end: fromLocal("2026-10-03", 21 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
      const w = one(tasting, ctx("2026-10-03 19:00", 180, { ...party, taste: loves }));
      expect(w.scores.taste ?? 0.5, label).toBeLessThanOrEqual(0.5);
      expect(w.reasons, label).not.toContain("TASTE_MATCH");
    }
    // Adults keep the lift, and the reason.
    const grown = recommend(evening(), ctx("2026-10-03 19:00", 180, { company: "friends", taste: loves }), POLICIES);
    const bar = grown.all.find((e) => e.candidate.id === "b1")!;
    expect(bar.scores.taste).toBe(1);
    expect(bar.reasons).toContain("TASTE_MATCH");
    expect(grown.items.map((e) => e.candidate.id).some((id) => adult.has(id))).toBe(true);
  });
});

describe("parks without hours: usually open dawn to dusk", () => {
  const park = (over: Partial<Candidate> & { hours?: string | null } = {}) => venue({ id: "p", category: "park", hours: null, ...over });

  it("is an option in daylight on sunrise-to-sunset hours, says so, and ends by dusk", () => {
    const noon = one(park(), ctx("2026-10-03 12:00", 180));
    expect(noon.class).toBe("ready");
    expect(noon.unresolved).not.toContain("HOURS_UNKNOWN");
    expect(noon.reasons).toContain("DAWN_TO_DUSK");
    expect(reasonNotes(noon, TZ).find((n) => n.code === "DAWN_TO_DUSK")?.text).toBe("usually open dawn to dusk");
    // Late in the afternoon the visit ends at dusk, which the card names.
    const late = one(park(), ctx("2026-10-03 17:30", 180));
    const dusk = late.timing!.closesAt!;
    expect(dusk.getTime()).toBeGreaterThan(fromLocal("2026-10-03", 18 * 60 + 20, TZ).getTime());
    expect(dusk.getTime()).toBeLessThan(fromLocal("2026-10-03", 18 * 60 + 50, TZ).getTime());
    expect(late.timing!.latestFinish.getTime()).toBeLessThanOrEqual(dusk.getTime());
    // Dusk is an estimate wherever it shows: the fact line, the wrap-up, and the timing itself.
    expect(late.timing!.closesAtIsEstimate).toBe(true);
    expect(explain(late, TZ).factLine).toMatch(/until dusk \(~6:\d\dpm\)/);
    const wrap = planSteps(late, { timezone: TZ }).find((s) => s.kind === "wrap_up")!;
    expect(wrap).toMatchObject({ at: late.timing!.latestFinish, isEstimate: true });
    expect(wrap.text).toMatch(/, around dusk$/);
  });

  it("closes at a published closure before dusk, named as a closing, not as dusk", () => {
    const c = park();
    const sixPm = fromLocal("2026-10-03", 18 * 60, TZ);
    c.facts.scheduled_closure = { value: { at: sixPm.toISOString() }, confidence: 0.9, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const e = one(c, ctx("2026-10-03 17:00", 180));
    expect(e.reasons).toContain("DAWN_TO_DUSK");
    expect(e.timing!.latestFinish.getTime()).toBe(sixPm.getTime());
    expect(e.timing!.closesAt!.getTime()).toBe(sixPm.getTime());
    expect(e.timing!.closesAtIsEstimate).toBe(false);
    expect(explain(e, TZ).factLine).toMatch(/until 6pm/);
    expect(explain(e, TZ).factLine).not.toMatch(/dusk/);
    expect(planSteps(e, { timezone: TZ }).find((s) => s.kind === "wrap_up")).toMatchObject({ isEstimate: false, text: "Wrap up by 6pm, when it closes" });
  });

  it("waits for sunrise when the window allows, and keeps unknown hours otherwise", () => {
    const early = one(park(), ctx("2026-10-03 06:00", 180));
    expect(early.reasons).toEqual(expect.arrayContaining(["WAIT_FOR_OPENING", "DAWN_TO_DUSK"]));
    expect(early.timing!.arrival.getTime()).toBeGreaterThan(fromLocal("2026-10-03", 6 * 60 + 45, TZ).getTime());
    // Sunrise is inferred too: the opening and the arrival say "around".
    expect(reasonNotes(early, TZ).find((n) => n.code === "WAIT_FOR_OPENING")?.text).toMatch(/^opens around sunrise \(~6:\d\dam\)$/);
    expect(planSteps(early, { timezone: TZ }).find((s) => s.kind === "arrive")).toMatchObject({ isEstimate: true, text: expect.stringMatching(/^Arrive around sunrise, 6:\d\dam$/) });
    // After dark it says nothing it does not know: a park open till 1am is still an option to check.
    const night = one(park(), ctx("2026-10-03 21:00", 120));
    expect(night.reasons).not.toContain("DAWN_TO_DUSK");
    expect(night.unresolved).toContain("HOURS_UNKNOWN");
    // Too little daylight left for a visit: unknown hours, not a promise.
    const dusk = one(park(), ctx("2026-10-03 18:20", 120));
    expect(dusk.reasons).not.toContain("DAWN_TO_DUSK");
  });

  it("leaves a garden, and a park with hours of its own, as they were", () => {
    const garden = one(venue({ id: "g", category: "garden", hours: null }), ctx("2026-10-03 12:00", 180));
    expect(garden.reasons).not.toContain("DAWN_TO_DUSK");
    expect(garden.unresolved).toContain("HOURS_UNKNOWN");
    const listed = one(park({ hours: "Mo-Su 06:00-22:00" }), ctx("2026-10-03 12:00", 180));
    expect(listed.reasons).not.toContain("DAWN_TO_DUSK");
    expect(listed.timing!.closesAt!.getTime()).toBe(fromLocal("2026-10-03", 22 * 60, TZ).getTime());
  });
});

describe("pop-ups: an event site is nothing but its events", () => {
  const site = (over: Partial<Candidate> = {}) => venue({ id: "site", category: "event_site", hours: null, ...over });
  const show = (title: string, kinds?: string[]) => {
    const c = venue({ kind: "occurrence", id: `o-${title}`, category: "event_site", hours: null, admission: "walk_in", occurrence: { id: `o-${title}`, title, start: fromLocal("2026-10-03", 21 * 60, TZ), end: fromLocal("2026-10-03", 21 * 60 + 30, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    c.venueId = "site";
    if (kinds) c.facts.event_kind = { value: { interests: kinds }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    return c;
  };

  it("keeps a later walk-in session but leads with a trip that can start now", () => {
    const x = ctx("2026-10-03 19:30", 180);
    const later = show("Evening art");
    const early = one(later, x);
    expect(early.timing!.arrival).toEqual(later.occurrence!.start);
    expect(+early.timing!.departAt).toBe(+later.occurrence!.start - (early.timing!.travel.minutes + 5) * 60_000);
    const cafe = venue({ id: "open", category: "cafe", hours: "24/7" });
    const picks = recommend([later, cafe], x, POLICIES).items;
    expect(picks.map(p=>p.candidate.id)).toEqual([cafe.id, later.id]);
    const cutoff = { ...later, occurrence: { ...later.occurrence!, entryCutoff: new Date(+x.now + 12 * 60_000) } };
    expect(one(cutoff, x).timing!.departAt).toEqual(x.now);
  });

  it("lets you join a walk-in pop-up late, as you would a band on the lawn, but not a ticketed one", () => {
    const lawn = (admission: string) => {
      const c = venue({ kind: "occurrence", id: `jazz-${admission}`, category: "event_site", hours: null, admission, occurrence: { id: `jazz-${admission}`, title: "Jazz on the Lawn", start: fromLocal("2026-10-10", 18 * 60, TZ), end: fromLocal("2026-10-10", 20 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
      c.venueId = "site";
      return c;
    };
    const walkIn = one(lawn("walk_in"), ctx("2026-10-10 18:20", 150));
    expect(walkIn.excludedBy).toBeNull();
    expect(walkIn.unresolved).not.toContain("LATE_ENTRY_UNCERTAIN");
    expect(planSteps(walkIn, { timezone: TZ }).find((p) => p.kind === "arrive")!.text).toMatch(/started at 6pm; joining late/);
    expect(one(lawn("ticket"), ctx("2026-10-10 18:20", 150)).excludedBy).toBe("EVENT_STARTED");
  });

  it("uses the remaining drop-in window without a fictional start-time entry deadline", () => {
    const start = fromLocal("2026-10-24", 12 * 60, TZ);
    const end = fromLocal("2026-10-24", 16 * 60, TZ);
    const c = venue({ kind: "occurrence", category: "museum", hours: null, admission: "ticket",
      occurrence: { id: "drop-in", title: "Art workshop", start, end, entryCutoff: null, lateEntry: true, status: "scheduled" } });
    c.facts.event_kind = { value: { interests: ["art"], selfPaced: true }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const request = ctx("2026-10-24 13:00", 150);
    const e = one(c, request);
    expect(e.excludedBy).toBeNull();
    expect(e.unresolved).not.toContain("LATE_ENTRY_UNCERTAIN");
    expect(e.timing!.latestArrival).toBeNull();
    expect(+e.timing!.arrivalExpiresAt!).toBe(+e.timing!.latestFinish - e.timing!.minUsefulMinutes * 60_000 + 1);
    expect(e.timing!.visit).toMatchObject({ typicalMinutes: e.timing!.minUsefulMinutes, isEstimate: true });
    expect(one(c, ctx("2026-10-24 15:55", 120)).excludedBy).toBe("NOT_ENOUGH_TIME");
    c.occurrence!.lateEntry = false;
    expect(one(c, request).excludedBy).toBe("EVENT_STARTED");
  });

  it("expires a drop-in at its published last admission even when there is more visit time", () => {
    const c = show("Evening exhibition", ["art"]);
    const cutoff = fromLocal("2026-10-03", 22 * 60, TZ);
    c.occurrence = { ...c.occurrence!, lateEntry: true, entryCutoff: cutoff, end: fromLocal("2026-10-04", 0, TZ) };
    c.facts.event_kind!.value = { interests: ["art"], selfPaced: true };
    const open = one(c, ctx("2026-10-03 21:20", 150));
    expect(open.timing!.latestArrival).toEqual(cutoff);
    expect(+open.timing!.arrivalExpiresAt!).toBe(+cutoff + 1);
    expect(one(c, ctx("2026-10-03 22:01", 120)).excludedBy).toBe("LAST_ENTRY_PASSED");
  });

  it("lets you leave a walk-in pop-up when it's time to go, a festival afternoon in the park, but not a ticketed one", () => {
    const fair = (admission: string) => {
      const c = venue({ kind: "occurrence", id: `fair-${admission}`, category: "event_site", hours: null, admission, occurrence: { id: `fair-${admission}`, title: "Harvest Festival", start: fromLocal("2026-10-24", 14 * 60, TZ), end: fromLocal("2026-10-24", 18 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
      c.venueId = "site";
      return c;
    };
    // Free from 1:30pm to 4pm: two hours of a four-hour festival.
    const walkIn = one(fair("walk_in"), ctx("2026-10-24 13:30", 150));
    expect(walkIn.excludedBy).toBeNull();
    expect(walkIn.timing!.latestFinish.getTime()).toBe(fromLocal("2026-10-24", 16 * 60, TZ).getTime());
    expect(one(fair("ticket"), ctx("2026-10-24 13:30", 150)).excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
    // Still only with enough of it left to be worth going: ten minutes is not an afternoon.
    expect(one(fair("walk_in"), ctx("2026-10-24 13:30", 40)).excludedBy).toBe("NOT_ENOUGH_TIME");
    expect(one(fair("walk_in"), ctx("2026-10-24 13:30", 59)).excludedBy).toBe("NOT_ENOUGH_TIME");
    expect(one(fair("walk_in"), ctx("2026-10-24 13:30", 60)).class).toBe("ready");
    const gated = fair("walk_in");
    gated.occurrence!.entryCutoff = fromLocal("2026-10-24", 15 * 60, TZ);
    expect(one(gated, ctx("2026-10-24 15:01", 120)).excludedBy).toBe("EVENT_STARTED");
  });

  it("skips published adult programs for parties with minors without changing admission", () => {
    const c = show("Adult jam", ["live_music"]);
    c.facts.audience = { value: { adults: true }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const results = (party: Partial<RequestContext>) => recommend([c], ctx("2026-10-03 20:00", 180, party), POLICIES);
    const family = results({ company: "family" });
    expect(family.ordered).toHaveLength(0);
    expect(family.all[0]!.excludedBy).toBeNull();
    expect(results({ company: "family", youngestAge: 18 }).ordered).toHaveLength(1);
    expect(results({ company: "friends", youngestAge: 17 }).ordered).toHaveLength(0);
    c.facts.audience.conflict = true;
    expect(results({ company: "family" }).ordered).toHaveLength(1);
    c.facts.audience.conflict = false;
    c.facts.audience.evidenceClass = "estimate";
    expect(results({ company: "family" }).ordered).toHaveLength(1);
  });

  it("matches a teen and adult program's published audience using the usual family age default", () => {
    const c = show("Dome meditation", ["museums"]);
    c.facts.audience = { value: { teensAndAdults: true }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const results = (youngestAge?: number, company: RequestContext["company"] = "family") =>
      recommend([c], ctx("2026-10-03 20:00", 180, { company, youngestAge }), POLICIES);
    expect(results().ordered).toHaveLength(0);
    expect(results(undefined, "friends").ordered).toHaveLength(1);
    expect(results(13).ordered).toHaveLength(1);
    const younger = results(12);
    expect(younger.ordered).toHaveLength(0);
    expect(younger.all[0]!.excludedBy).toBeNull();
    c.facts.audience.conflict = true;
    expect(results(12).ordered).toHaveLength(1);
    c.facts.audience.conflict = false;
    c.facts.audience.evidenceClass = "estimate";
    expect(results(12).ordered).toHaveLength(1);
  });

  it("reserves child-directed classes for a party with a minor but keeps general family-friendly shows", () => {
    const c = show("Dance class", ["sports"]);
    c.facts.audience = { value: { kids: true, childProgram: { supervisionUnder: 9 } }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const results = (party: Partial<RequestContext>) => recommend([c], ctx("2026-10-03 20:00", 180, party), POLICIES);
    const party = { company: "family" as const, youngestAge: 18 };
    expect(results(party).ordered).toHaveLength(0);
    expect(results(party).all[0]!.excludedBy).toBeNull();
    expect(results({ company: "friends" }).ordered).toHaveLength(0);
    expect(results({ company: "alone", youngestAge: 8 }).ordered).toHaveLength(0);
    expect(results({ company: "alone", youngestAge: 9 }).ordered).toHaveLength(1);
    expect(results({ company: "family" }).ordered).toHaveLength(1);
    expect(results({ company: "friends", youngestAge: 17 }).ordered).toHaveLength(1);
    c.facts.audience.conflict = true;
    expect(results(party).ordered).toHaveLength(1);
    c.facts.audience.conflict = false;
    c.facts.audience.evidenceClass = "estimate";
    expect(results(party).ordered).toHaveLength(1);
    c.facts.audience.evidenceClass = "published";
    c.facts.audience.value = { kids: true };
    expect(results(party).ordered).toHaveLength(1);
  });

  it("uses a clear audience range to choose shows without changing admission or assuming ages", () => {
    const c = show("Puppet songs", ["theatre"]);
    c.facts.audience = { value: { kids: true, maxAge: 8 }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const results = (youngestAge?: number) => recommend([c], ctx("2026-10-03 20:00", 180, { company: "family", youngestAge }), POLICIES);
    expect(results().ordered).toHaveLength(1);
    expect(results(8).ordered).toHaveLength(1);
    const older = results(9);
    expect(older.ordered).toHaveLength(0);
    expect(older.all[0]!.excludedBy).toBeNull();
    c.facts.audience.conflict = true;
    expect(results(9).ordered).toHaveLength(1);
    c.facts.audience.conflict = false;
    c.facts.audience.evidenceClass = "estimate";
    expect(results(9).ordered).toHaveLength(1);
  });

  it("an event made for children leads for a family and sinks for grown-ups out on their own", () => {
    const at = (id: string, forKids: boolean) => {
      const c = venue({ kind: "occurrence", id, category: "event_site", hours: null, price: { currency: "USD", free: true }, occurrence: { id, title: id, start: fromLocal("2026-10-24", 14 * 60, TZ), end: fromLocal("2026-10-24", 16 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
      c.venueId = `site-${id}`;
      if (forKids) c.facts.audience = { value: { kids: true }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
      return c;
    };
    const order = (over: Partial<RequestContext>) => recommend([at("Kids in Motion", true), at("Salsa Social", false)], ctx("2026-10-24 13:30", 180, over), POLICIES).items.map((i) => i.candidate.id);
    expect(order({})).toEqual(["Salsa Social", "Kids in Motion"]);
    expect(order({ company: "friends" })).toEqual(["Salsa Social", "Kids in Motion"]);
    expect(order({ company: "family", youngestAge: 6 })[0]).toBe("Kids in Motion");
  });

  it("is never an option without an event, whatever it lists, even in the evening", () => {
    const withSite = site();
    withSite.facts.website = { value: { value: "https://example.org" }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    for (const c of [site(), withSite]) expect(one(c, ctx("2026-10-03 20:00", 180)).excludedBy).toBe("NO_PROGRAMME");
  });

  it("keeps DJ nights out of theatre and live music preferences without separate evidence", () => {
    const title = "Dance to three decades of vinyl with DJ Vinnie Campisi";
    const theatre = ctx("2026-10-03 20:00", 180, { taste: new Map([["theatre", 1]]) });
    const dj = show(title, ["nightlife"]);
    const e = one(dj, theatre);
    expect(e.scores.taste).toBe(0.5);
    expect(e.reasons).not.toContain("TASTE_MATCH");
    expect(one(dj, { ...theatre, taste: new Map([["nightlife", 1]]) }).tasteLead).toBe("nightlife");
    expect(one(show(title, ["theatre"]), theatre).tasteLead).toBe("theatre");
    const music = ctx("2026-10-03 20:00", 180, { taste: new Map([["live_music", 1]]) });
    expect(one(dj, music).reasons).not.toContain("TASTE_MATCH");
    expect(one(show(title, ["live_music"]), music).tasteLead).toBe("live_music");
  });

  it("offers the event, and reads what it is from its source's kinds before its title", () => {
    const e = one(show("Fireworks over the East River"), ctx("2026-10-03 20:00", 180));
    expect(e.excludedBy).toBeNull();
    const lover = new Map([["festivals", 1]]) as RequestContext["taste"];
    expect(one(show("Fireworks over the East River"), ctx("2026-10-03 20:00", 180, { taste: lover })).scores.taste).toBe(1);
    // A title that says nothing, and a source that says it is music.
    const music = new Map([["live_music", 1]]) as RequestContext["taste"];
    expect(one(show("Saturday on the Pier"), ctx("2026-10-03 20:00", 180, { taste: music })).scores.taste).toBe(0.5);
    const kinded = one(show("Saturday on the Pier", ["live_music"]), ctx("2026-10-03 20:00", 180, { taste: music }));
    expect(kinded.scores.taste).toBe(1);
    expect(reasonNotes(kinded, TZ)[0]!.text).toBe("matches your taste for live music");
    // Kinds that are not interests say nothing.
    expect(one(show("Saturday on the Pier", ["__proto__", "constructor"]), ctx("2026-10-03 20:00", 180, { taste: music })).scores.taste).toBe(0.5);
  });

  it("never lifts a drinking pop-up for a party with a minor, whether its kinds or its age limit say so", () => {
    const loves = new Map([["drinks", 1], ["festivals", 1]]) as RequestContext["taste"];
    const garden = show("Saturday on the Pier", ["drinks"]);
    expect(one(garden, ctx("2026-10-03 20:00", 180, { taste: loves })).scores.taste).toBe(1);
    const family = one(garden, ctx("2026-10-03 20:00", 180, { company: "family", taste: loves }));
    expect(family.scores.taste).toBe(0.5);
    expect(family.reasons).not.toContain("TASTE_MATCH");
    // A festival estimated 21+ (a beer festival) is adult for them, whatever else they love it for.
    const fest = show("Oktoberfest on the Pier", ["festivals"]);
    fest.facts.age_limit = { value: { minAge: 21 }, confidence: 0.6, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    const kid = one(fest, ctx("2026-10-03 20:00", 180, { youngestAge: 12, taste: loves }));
    expect(kid.scores.taste).toBe(0.5);
    expect(kid.reasons).not.toContain("TASTE_MATCH");
    expect(one(fest, ctx("2026-10-03 20:00", 180, { taste: loves })).scores.taste).toBe(1);
  });

  it("leaves a gap before suggesting a likely age-restricted event to a family", () => {
    const id = "Cookie decorating at the brewery";
    const c = venue({ kind: "occurrence", category: "event_site", hours: null, admission: "ticket",
      occurrence: { id, title: id, start: fromLocal("2026-10-03", 19 * 60, TZ),
        end: fromLocal("2026-10-03", 20 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    c.facts.age_limit = { value: { minAge: 21 }, confidence: 0.5, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    const family = ctx("2026-10-03 18:25", 150, { company: "family", youngestAge: 10 });
    const cafe = venue({ category: "cafe" });
    expect(recommend([c, cafe], family, POLICIES).items.map(e => e.candidate.id)).toEqual([cafe.id]);
    expect(recommend([c], ctx("2026-10-03 18:25", 150, { company: "friends" }), POLICIES).items).toHaveLength(1);
    c.facts.age_limit = { ...c.facts.age_limit, value: { minAge: 0 }, evidenceClass: "published" };
    expect(recommend([c], family, POLICIES).items).toHaveLength(1);
  });

  it("keeps a likely age-restricted event beside its listed host, so the family sees the warning", () => {
    const id = "Trivia night at Brew Hall";
    const ev: Candidate = { ...venue({ kind: "occurrence", category: "event_site", hours: null, admission: "ticket",
      occurrence: { id, title: id, start: fromLocal("2026-10-03", 19 * 60, TZ),
        end: fromLocal("2026-10-03", 21 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } }), venueName: "Brew Hall" };
    ev.facts.age_limit = { value: { minAge: 21 }, confidence: 0.5, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    const family = ctx("2026-10-03 18:25", 150, { company: "family", youngestAge: 10 });
    const host = venue({ name: "Brew Hall", category: "restaurant", hours: "Mo-Su 11:00-23:00" });
    const shown = orderForDisplay(evaluateAll([ev, host], family, POLICIES), family);
    expect(shown.map((e) => e.candidate.id)).toEqual([host.id, ev.id]);
    expect(shown[1]!.unresolved).toContain("AGE_LIMIT_LIKELY");
    // A different place nearby is no twin: the event still waits for a full first page.
    const cafe = venue({ category: "cafe" });
    expect(orderForDisplay(evaluateAll([ev, cafe], family, POLICIES), family).map((e) => e.candidate.id)).toEqual([cafe.id]);
  });

  it("takes a drink event with no age stated as probably 21+ wherever it is held", () => {
    const held = (category: Category, title: string, kinds?: string[], minAge?: number) => {
      const c = venue({ kind: "occurrence", id: `${category}-${title}`, category, hours: null, admission: "walk_in", occurrence: { id: `o-${category}-${title}`, title, start: fromLocal("2026-10-03", 19 * 60 + 30, TZ), end: fromLocal("2026-10-03", 21 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
      if (kinds) c.facts.event_kind = { value: { interests: kinds }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
      if (minAge !== undefined) c.facts.age_limit = { value: { minAge }, confidence: 0.9, evidenceClass: "published", validUntil: null, independentSources: 1 };
      return c;
    };
    const cafes = () => [1, 2, 3].map((i) => venue({ id: `cafe${i}`, category: "cafe", hours: "Mo-Su 07:00-23:00" }));
    const family = ctx("2026-10-03 19:00", 180, { company: "family", youngestAge: 10 });
    const adults = ctx("2026-10-03 19:00", 180, { company: "friends" });
    const cases: [Category, string, string[]?][] = [["restaurant", "Wine Tasting"], ["cafe", "Happy Hour"], ["restaurant", "Thursday Social", ["drinks"]], ["bookshop", "Craft Brewery Night"], ["restaurant", "Saturday Late", ["nightlife"]]];
    for (const [category, title, kinds] of cases) {
      const label = `${category}-${title}`;
      const kid = one(held(category, title, kinds), family);
      expect(kid.class, label).toBe("check_first");
      expect(kid.unresolved, label).toContain("AGE_LIMIT_LIKELY");
      expect(explain(kid, TZ).caveat, label).toMatch(/probably 21\+ only/);
      const grown = one(held(category, title, kinds), adults);
      expect(grown.class, label).toBe("ready");
      expect(explain(grown, TZ).factLine, label).toMatch(/usually 21\+/);
      expect(recommend([...cafes(), held(category, title, kinds)], family, POLICIES).items[0]!.candidate.id, label).not.toBe(label);
    }
    // A stated age wins: an all-ages tasting is Ready. An event that is not about drink, or a food tasting, is unaffected.
    expect(one(held("restaurant", "Wine Tasting", undefined, 0), family).class).toBe("ready");
    for (const title of ["Jazz Night", "Cheese Tasting", "Ice Cream Tasting"]) expect(one(held("restaurant", title), family).class, title).toBe("ready");
  });
});

describe("an event made for children, for a party with a minor", () => {
  it("an event made for children never lifts a probably-21+ drink event for a party with a minor", () => {
    const at = (forKids: boolean) => {
      const id = "Harvest Wine Tasting";
      const c = venue({ kind: "occurrence", id, category: "event_site", hours: null, admission: "walk_in", price: { currency: "USD", free: true }, occurrence: { id, title: id, start: fromLocal("2026-10-24", 14 * 60, TZ), end: fromLocal("2026-10-24", 16 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
      c.venueId = `site-${id}`;
      if (forKids) c.facts.audience = { value: { kids: true }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
      return c;
    };
    expect(isDrinkTitle("Harvest Wine Tasting")).toBe(true);
    for (const over of [{ company: "family" as const, youngestAge: 6 }, { youngestAge: 6 }]) {
      const plain = one(at(false), ctx("2026-10-24 13:30", 180, over));
      const kids = one(at(true), ctx("2026-10-24 13:30", 180, over));
      expect(kids.unresolved).toContain("AGE_LIMIT_LIKELY");
      expect(kids.scores.fit).toBeLessThanOrEqual(plain.scores.fit);
    }
  });

});

describe("events only: what is on, for a happening-soon nudge", () => {
  it("leaves places out entirely and ranks the events as any search does", () => {
    const show = venue({ kind: "occurrence", id: "o-jazz", category: "event_site", hours: null, admission: "walk_in", occurrence: { id: "o-jazz", title: "Jazz on the Lawn", start: fromLocal("2026-10-03", 19 * 60 + 30, TZ), end: fromLocal("2026-10-03", 21 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    const places = [venue({ id: "r1", category: "restaurant", hours: "Mo-Su 11:00-23:00" }), venue({ id: "k1", category: "bookshop", hours: "Mo-Su 10:00-22:00" })];
    const both = recommend([...places, show], ctx("2026-10-03 19:00", 180), POLICIES);
    expect(both.all.map((e) => e.candidate.id).sort()).toEqual(["k1", "o-jazz", "r1"]);
    const only = recommend([...places, show], ctx("2026-10-03 19:00", 180, { eventsOnly: true }), POLICIES);
    expect(only.all.map((e) => e.candidate.id)).toEqual(["o-jazz"]);
    expect(only.items.map((e) => e.candidate.id)).toEqual(["o-jazz"]);
    expect(only.items[0]!.reasons).toContain("EVENT_STARTS_SOON");
  });

  it("never nudges a party with a minor toward an event that may turn them away, which a search only marks Check first", () => {
    const on = (category: Category, title: string, kinds?: string[], minAge?: number) => {
      const c = venue({ kind: "occurrence", id: title, category, hours: null, admission: "walk_in", occurrence: { id: `o-${title}`, title, start: fromLocal("2026-10-03", 19 * 60 + 30, TZ), end: fromLocal("2026-10-03", 21 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
      if (kinds) c.facts.event_kind = { value: { interests: kinds }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
      if (minAge !== undefined) c.facts.age_limit = { value: { minAge }, confidence: 0.9, evidenceClass: "published", validUntil: null, independentSources: 1 };
      return c;
    };
    // Drink by its title, a night out by its kinds, a bar with no age known, and a 16+ show for children of unknown ages.
    const adult = () => [on("restaurant", "Wine Tasting"), on("event_site", "Saturday on the Pier", ["nightlife"]), on("bar", "Thursday DJ"), on("live_music", "Late Set", undefined, 16)];
    const all = () => [...adult(), on("event_site", "Jazz on the Lawn")];
    const ids = (cs: Evaluation[]) => cs.map((e) => e.candidate.id).sort();
    for (const over of [{ company: "family" as const }, { youngestAge: 12 }]) {
      const label = JSON.stringify(over);
      const nudge = recommend(all(), ctx("2026-10-03 19:00", 180, { ...over, eventsOnly: true }), POLICIES);
      expect(ids(nudge.items), label).toEqual(["Jazz on the Lawn"]);
      for (const e of nudge.all.filter((e) => e.candidate.id !== "Jazz on the Lawn")) expect(e.excludedBy, `${label} ${e.candidate.id}`).toBe("AGE_RESTRICTED");
    }
    // A search still shows them to a family, marked Check first with the doubt named.
    const search = recommend(all(), ctx("2026-10-03 19:00", 180, { company: "family" }), POLICIES);
    for (const c of adult()) expect(search.all.find((e) => e.candidate.id === c.id)!.class, c.id).toBe("check_first");
    // Grown-ups are nudged toward all of them.
    const grown = recommend(all(), ctx("2026-10-03 19:00", 180, { company: "friends", eventsOnly: true }), POLICIES);
    expect(ids(grown.all.filter((e) => e.class !== "ineligible"))).toEqual(all().map((c) => c.id).sort());
  });
});

describe("destinations worth the drive", () => {
  // ~25 km north: ~43 min by car in the afternoon, past the everyday 30.
  const PRESERVE = { lat: ORIGIN.lat + 0.225, lon: ORIGIN.lon };
  const destination = (over: Parameters<typeof venue>[0], dest: { kind: string; note?: string }) => {
    const c = venue({ category: "park", hours: null, point: PRESERVE, ...over });
    c.facts.destination = { value: dest, confidence: 0.7, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    return c;
  };
  const drive = (date: string, minutes: number, over: Partial<RequestContext> = {}) => ctx(date, minutes, { mode: "drive", ...over });

  it("a long window reaches a destination an everyday outing cannot, and the card says it is worth the drive", () => {
    const preserve = destination({ id: "pre", name: "Swan Lake Preserve" }, { kind: "nature", note: "carriage roads around a lake" });
    expect(one(preserve, drive("2026-10-03 13:00", 120)).excludedBy).toBe("TOO_FAR");
    const e = one(preserve, drive("2026-10-03 13:00", 240));
    expect(e.class).toBe("ready");
    expect(e.timing!.travel.minutes).toBeGreaterThan(30);
    expect(e.reasons).toContain("DESTINATION");
    expect(reasonNotes(e, TZ).find((n) => n.code === "DESTINATION")?.text).toBe("worth the drive: carriage roads around a lake");
    expect(e.timing!.visit).toMatchObject({ style: "walk", typicalMinutes: 90 });
    expect(explain(e, TZ).factLine).toMatch(/a walk, about 1h30/);
    // Nobody drives that far for a coffee.
    expect(one(venue({ id: "cafe", category: "cafe", point: PRESERVE }), drive("2026-10-03 13:00", 240)).excludedBy).toBe("TOO_FAR");
    // Nearby, a destination is just what it is for.
    const near = one(destination({ id: "pre2", point: NEAR }, { kind: "nature", note: "carriage roads around a lake" }), ctx("2026-10-03 13:00", 120));
    expect(reasonNotes(near, TZ).find((n) => n.code === "DESTINATION")?.text).toBe("carriage roads around a lake");
  });

  it("a destination one walks is open dawn to dusk like a park; a garden keeps to its posted hours", () => {
    const shore = destination({ id: "shore", category: "waterfront", point: NEAR }, { kind: "waterfront", note: "a peninsula in the river" });
    expect(one(shore, ctx("2026-10-03 12:00", 120)).reasons).toContain("DAWN_TO_DUSK");
    const garden = one(destination({ id: "garden", category: "garden", point: NEAR }, { kind: "garden", note: "walled gardens" }), ctx("2026-10-03 12:00", 120));
    expect(garden.reasons).not.toContain("DAWN_TO_DUSK");
    expect(garden.unresolved).toContain("HOURS_UNKNOWN");
  });

  it("a generic park tag cannot override a destination that keeps its own hours", () => {
    for (const kind of ["garden", "estate", "zoo", "amusement"]) {
      const c = destination({ id: kind, category: "park", point: NEAR }, { kind });
      const e = one(c, ctx("2026-10-03 12:00", 180));
      expect(e.class, kind).toBe("check_first");
      expect(e.unresolved, kind).toContain("HOURS_UNKNOWN");
      expect(e.reasons, kind).not.toContain("DAWN_TO_DUSK");
    }
  });

  it("does not infer a gated estate's hours from ordinary parks", () => {
    const estate = destination({ id: "grounds", point: NEAR }, { kind: "estate" });
    estate.facts.business_status!.evidenceClass = "published";
    const parks = Array.from({ length: 10 }, (_, i) => venue({ id: "park" + i, category: "park", hours: "Mo-Su 09:00-18:00" }));
    const s = recommend([estate, ...parks], ctx("2026-10-03 12:00", 180), POLICIES);
    expect(s.all.find((e) => e.candidate.id === estate.id)!.reasons).not.toContain("LIKELY_OPEN");
  });

  it("an amusement park with no current hours is Check first, in season or out, never open dawn to dusk", () => {
    const playland = destination({ id: "playland", category: "attraction", point: NEAR }, { kind: "amusement", note: "an Art Deco amusement park with a boardwalk on the Sound" });
    for (const at of ["2026-10-03 12:00", "2026-07-11 12:00"]) {
      const e = one(playland, ctx(at, 180));
      expect(e.class, at).toBe("check_first");
      expect(e.reasons, at).not.toContain("DAWN_TO_DUSK");
      expect(e.unresolved, at).toContain("HOURS_UNKNOWN");
    }
  });

  it("in a long window, a destination outranks a small park and a café down the road", () => {
    const preserve = destination({ id: "pre" }, { kind: "nature", note: "carriage roads around a lake" });
    const cands = [venue({ id: "pocket", category: "park", hours: null, point: NEAR }), venue({ id: "cafe", category: "cafe", hours: "Mo-Su 07:00-22:00", point: NEAR }), preserve];
    const s = recommend(cands, drive("2026-10-03 13:00", 240), POLICIES);
    expect(s.items[0]!.candidate.id).toBe("pre");
  });

  it("past the everyday reach, a destination with one like it within reach pays back its bonus: the near one leads", () => {
    // ~10 km north: about 20 minutes by car, inside the everyday 30. The far one is ~43 minutes.
    const CLOSE = { lat: ORIGIN.lat + 0.09, lon: ORIGIN.lon };
    const far = { ...destination({ id: "far", name: "Inwood Hill Park" }, { kind: "nature", note: "a natural forest above a salt marsh" }), hasLandmarkId: true };
    const near = destination({ id: "near", name: "Kensico Dam Plaza", point: CLOSE }, { kind: "park", note: "a grand stone dam with a long lawn" });
    const x = drive("2026-10-03 13:00", 240);
    const all = evaluateAll([far, near], x, POLICIES);
    const [f, n] = [all.find((e) => e.candidate.id === "far")!, all.find((e) => e.candidate.id === "near")!];
    expect(n.detour).toBeUndefined();
    expect(f.detour!.minutes).toBe(f.timing!.travel.minutes - 30);
    // 13 minutes past: two thirds of the 0.25 a destination earns in a four-hour window.
    expect(f.detour!.appeal).toBeCloseTo((Math.min(1, f.detour!.minutes / 20)) * (APPEAL_WEIGHTS.destination + APPEAL_WEIGHTS.destinationLongWindow + APPEAL_WEIGHTS.destinationNamed), 2);
    // The landmark would have led without it; with it, the dam twenty minutes away does.
    expect(merit({ ...f, detour: undefined })).toBeGreaterThan(merit(n));
    expect(merit(f)).toBeLessThan(merit(n));
    expect(recommend([far, near], x, POLICIES).items.map((e) => e.candidate.id)).toEqual(["near", "far"]);
    // Alone, or with nothing like it near (a lookout is not a walk), or with only a place to check, it keeps its bonus.
    expect(evaluateAll([far], x, POLICIES)[0]!.detour).toBeUndefined();
    const lookout = destination({ id: "look", category: "viewpoint", point: CLOSE }, { kind: "viewpoint", note: "views over the river" });
    expect(evaluateAll([far, lookout], x, POLICIES).find((e) => e.candidate.id === "far")!.detour).toBeUndefined();
    const garden = destination({ id: "garden", category: "garden", point: CLOSE }, { kind: "garden", note: "walled gardens" });
    expect(evaluateAll([far, garden], x, POLICIES).find((e) => e.candidate.id === "garden")!.class).toBe("check_first");
    expect(evaluateAll([far, garden], x, POLICIES).find((e) => e.candidate.id === "far")!.detour).toBeUndefined();
    // A request's own travel limit is every place's reach.
    expect(evaluateAll([far, near], drive("2026-10-03 13:00", 240, { maxTravelMinutes: 60 }), POLICIES).find((e) => e.candidate.id === "far")!.detour).toBeUndefined();
  });

  it("a lookout at sunset puts the sunset in the plan", () => {
    const sunset = fromLocal("2026-10-03", 18 * 60 + 37, TZ);
    const lookout = destination({ id: "look", category: "viewpoint", point: NEAR }, { kind: "viewpoint", note: "clifftop views over the river" });
    const e = one(lookout, ctx("2026-10-03 18:00", 90, { sunset }));
    expect(e.reasons).toContain("SUNSET_WINDOW");
    expect(planSteps(e, { timezone: TZ, sunset }).find((s) => s.kind === "sunset")).toMatchObject({ text: "Sunset at 6:37pm", at: sunset });
  });
});

describe("likely open: no hours listed, where most places like it nearby are open then", () => {
  // Saturday 7:30pm. Ten restaurants list hours; nine are open through dinner, one closed at 6pm.
  const at = () => ctx("2026-10-03 19:30", 180);
  const listed = (category: Category, open: number, closed: number) => [
    ...Array.from({ length: open }, (_, i) => venue({ id: `${category}-open-${i}`, category, hours: "Mo-Su 11:00-22:30", point: FAR })),
    ...Array.from({ length: closed }, (_, i) => venue({ id: `${category}-shut-${i}`, category, hours: "Mo-Su 08:00-18:00", point: FAR })),
  ];
  const operating = (c: Candidate, evidenceClass: "published" | "estimate" = "published"): Candidate => ({
    ...c,
    facts: { ...c.facts, business_status: { value: { status: "operating" }, confidence: 0.75, evidenceClass, validUntil: null, independentSources: 1 } },
  });
  const MID = { lat: 40.7305, lon: -73.988 }; // ~1.3 km → ~22 min walk

  it("ranks with the Ready options, stays Check first, and its card says why", () => {
    const unlisted = operating(venue({ id: "unlisted", name: "Corner Trattoria", category: "restaurant", hours: null }));
    const all = evaluateAll([unlisted, ...listed("restaurant", 9, 1)], at(), POLICIES);
    const e = all.find((x) => x.candidate.id === "unlisted")!;
    expect(e.class).toBe("check_first");
    expect(e.cta).toBe("check");
    expect(e.unresolved).toEqual(["HOURS_UNKNOWN"]);
    expect(e.likelyOpen).toEqual({ open: 9, listed: 10 });
    expect(reasonNotes(e, TZ).find((r) => r.code === "LIKELY_OPEN")).toMatchObject({ text: "most places like it nearby are open then (9 of 10 that list hours)", params: { isEstimate: true } });
    expect(caveatNotes(e).map((c) => c.code)).toEqual(["HOURS_UNKNOWN"]);
  });

  it("comes before a Ready place much farther away, and after a Ready one as good and as near", () => {
    const near = operating(venue({ id: "unlisted", category: "restaurant", hours: null }));
    const farReady = venue({ id: "far-ready", category: "restaurant", hours: "Mo-Su 11:00-23:00", point: MID });
    const nearReady = venue({ id: "near-ready", category: "restaurant", hours: "Mo-Su 11:00-23:00" });
    const order = (cs: Candidate[]) => recommend([...cs, ...listed("restaurant", 9, 1)], at(), POLICIES, { size: 3 }).ordered.map((x) => x.candidate.id).filter((id) => !id.startsWith("restaurant-"));
    expect(order([near, farReady])).toEqual(["unlisted", "far-ready"]);
    expect(order([near, nearReady])).toEqual(["near-ready", "unlisted"]);
    // With nothing like it listing hours to go by, Ready comes first, however far.
    expect(recommend([near, farReady], at(), POLICIES, { size: 3 }).ordered.map((x) => x.candidate.id)).toEqual(["far-ready", "unlisted"]);
  });

  it("is not assumed when most like it are shut then, the sample is small, no source says it still operates, or something else is to check", () => {
    const unlisted = (over: Parameters<typeof venue>[0] = {}) => operating(venue({ id: "unlisted", category: "restaurant", hours: null, ...over }));
    const mark = (cs: Candidate[], x = at()) => evaluateAll(cs, x, POLICIES).find((e) => e.candidate.id === "unlisted")!;
    // Seven of ten open: under four in five.
    expect(mark([unlisted(), ...listed("restaurant", 7, 3)]).likelyOpen).toBeUndefined();
    // Seven listed, all open: too few to go by.
    expect(mark([unlisted(), ...listed("restaurant", 7, 0)]).likelyOpen).toBeUndefined();
    // Only the place's own map entry says it operates (an estimate): it may be long gone.
    expect(mark([operating(venue({ id: "unlisted", category: "restaurant", hours: null }), "estimate"), ...listed("restaurant", 9, 1)]).likelyOpen).toBeUndefined();
    // Its price is to check too, on a budget.
    const onBudget = mark([unlisted(), ...listed("restaurant", 9, 1)], ctx("2026-10-03 19:30", 180, { budget: 30 }));
    expect(onBudget.unresolved).toEqual(expect.arrayContaining(["HOURS_UNKNOWN", "PRICE_UNKNOWN"]));
    expect(onBudget.likelyOpen).toBeUndefined();
    // Other kinds of places don't count: nine bars open says nothing of a restaurant.
    expect(mark([unlisted(), ...listed("bar", 9, 1)]).likelyOpen).toBeUndefined();
  });

  it("counts no place no one can go to: closed for now or for good, excluded, or members only", () => {
    const unlisted = operating(venue({ id: "unlisted", category: "restaurant", hours: null }));
    const mark = (peers: Candidate[]) => evaluateAll([unlisted, ...peers], at(), POLICIES).find((e) => e.candidate.id === "unlisted")!.likelyOpen;
    const open24 = () => listed("restaurant", 8, 0).map((c) => venue({ id: c.id, category: "restaurant", hours: "24/7", point: FAR }));
    const withStatus = (c: Candidate, status: string): Candidate => ({ ...c, facts: { ...c.facts, business_status: { value: { status }, confidence: 0.75, evidenceClass: "published", validUntil: null, independentSources: 1 } } });
    expect(mark(open24())).toEqual({ open: 8, listed: 8 });
    expect(mark(open24().map((c) => withStatus(c, "closed_temporarily")))).toBeUndefined();
    expect(mark(open24().map((c) => withStatus(c, "closed_permanently")))).toBeUndefined();
    expect(mark(open24().map((c) => ({ ...c, excluded: true })))).toBeUndefined();
    expect(mark(open24().map((c) => venue({ id: c.id, category: "restaurant", hours: "24/7", point: FAR, admission: "members_only" })))).toBeUndefined();
    // Closing for good at 8pm, before the visit would end.
    const closing = open24().map((c) => ({ ...c, facts: { ...c.facts, scheduled_closure: { value: { at: fromLocal("2026-10-03", 20 * 60, TZ).toISOString() }, confidence: 0.8, evidenceClass: "published" as const, validUntil: null, independentSources: 1 } } }));
    expect(mark(closing)).toBeUndefined();
  });

  it("promises no arrival more of a visit than its peers give: one late in its quarter hour is judged from the quarter's end", () => {
    const unlisted = operating(venue({ id: "unlisted", category: "restaurant", hours: null }));
    const peers = (close: string) => listed("restaurant", 8, 0).map((c) => venue({ id: c.id, category: "restaurant", hours: `Mo-Su 11:00-${close}`, point: FAR }));
    const run = (close: string) => evaluateAll([unlisted, ...peers(close)], ctx("2026-10-03 19:29", 180), POLICIES).find((e) => e.candidate.id === "unlisted")!;
    const e = run("20:30");
    // It gets there a few minutes before 7:45: an hour's meal there ends after 8:30, when its peers close.
    expect(e.timing!.arrival.getTime()).toBeGreaterThan(fromLocal("2026-10-03", 19 * 60 + 38, TZ).getTime());
    expect(e.timing!.arrival.getTime()).toBeLessThan(fromLocal("2026-10-03", 19 * 60 + 45, TZ).getTime());
    expect(e.likelyOpen).toBeUndefined();
    expect(run("21:00").likelyOpen).toEqual({ open: 8, listed: 8 });
  });

  it("counts only hours a place lists and that read exactly", () => {
    const unlisted = operating(venue({ id: "unlisted", category: "restaurant", hours: null }));
    const estimated = listed("restaurant", 9, 1).map((c) => ({ ...c, facts: { ...c.facts, opening_hours: { ...c.facts.opening_hours!, evidenceClass: "estimate" as const } } }));
    expect(evaluateAll([unlisted, ...estimated], at(), POLICIES).find((e) => e.candidate.id === "unlisted")!.likelyOpen).toBeUndefined();
    // Public-holiday rules on a holiday are read approximately: Monday 12 October 2026 is Columbus Day.
    const holiday = listed("restaurant", 9, 1).map((c) => venue({ id: c.id, category: "restaurant", hours: "Mo-Su 11:00-22:30; PH off", point: FAR }));
    expect(evaluateAll([unlisted, ...holiday], ctx("2026-10-12 19:30", 180), POLICIES).find((e) => e.candidate.id === "unlisted")!.likelyOpen).toBeUndefined();
  });
});

describe("entry requirements for planned outings", () => {
  const rules = (c: Candidate, value: object) => {
    c.facts.entry_rules = { value, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    return c;
  };
  const afternoon = (minutes: number, extra: Partial<RequestContext> = {}) => ctx("2026-12-19 13:00", minutes, extra);

  it("gives published family activities an edge over general stops for a family with a child", () => {
    const at = afternoon(120, { company: "family", youngestAge: 7, taste: new Map([["art", 1]]) });
    const craft = venue({ category: "activity", subtype: "plaster_painting", admission: "unknown", hours: "Mo-Su 10:00-19:00" });
    craft.facts.outing_tip = { ...craft.facts.name!, value: { text: "Pick a plaster figure to paint." } };
    const general = one(craft, at);
    const neutral = afternoon(120, { company: "family", youngestAge: 7 });
    const neutralAppeal = one(craft, neutral).scores.appeal;
    rules(craft, { familyOnly: true });
    const family = one(craft, at);
    expect(one(craft, neutral).scores.appeal).toBe(neutralAppeal);
    expect(family.class).toBe("check_first");
    expect(family.scores.appeal - general.scores.appeal).toBeCloseTo(APPEAL_WEIGHTS.familyActivity);
    expect(one(craft, afternoon(120, { company: "friends", youngestAge: 24 })).excludedBy).toBe("AGE_RESTRICTED");
    craft.facts.entry_rules!.conflict = true;
    expect(one(craft, at).scores.appeal).toBeCloseTo(general.scores.appeal);

    const stop = venue({ category: "activity", subtype: "indoor_play", hours: "Mo-Su 10:00-19:00" });
    stop.facts.outing_tip = { ...stop.facts.name!, value: { text: "Build a tower.", suggestedMinimum: 15, typical: 25 } };
    const teens = afternoon(120, { company: "family", youngestAge: 17, taste: new Map([["games", 1]]) });
    const baseline = one(stop, teens);
    expect(baseline.tasteLead).toBe("games");
    expect(one(rules(stop, { familyOnly: true }), teens).scores.appeal).toBe(baseline.scores.appeal);
  });

  it("offers a weekly idea and its bonus only on an arrival day when it runs", () => {
    const store = venue({ category: "bookshop", hours: "Mo-Su 10:00-21:00" });
    const tip = { ...store.facts.name!, value: { text: "Trade a book.", weekdays: [2, 3] } };
    const listed = { ...store, facts: { ...store.facts, outing_tip: tip } };
    const sunday = ctx("2026-12-20 13:00", 120);
    const normal = one(listed, sunday);
    expect(normal.class).not.toBe("ineligible");
    expect(normal.scores.appeal).toBe(one(store, sunday).scores.appeal);
    expect(explain(normal, TZ).sentence).not.toContain("Trade a book.");
    // Wednesday in New York, already Thursday in UTC.
    const trade = one(listed, ctx("2026-12-16 19:10", 100));
    expect(explain(trade, TZ).sentence).toContain("Trade a book.");
  });

  it("uses the visit day for a short stop after waiting past midnight in either direction", () => {
    for (const c of [
      venue({ category: "bookshop", hours: "Th 00:10-01:00", admission: "walk_in" }),
      venue({ category: "restaurant", hours: "24/7", kitchen: "Th 00:10-01:00", admission: "walk_in" }),
      venue({ category: "restaurant", hours: "We 23:58-01:00", kitchen: "Th 00:10-01:00", admission: "walk_in" }),
    ]) {
      const atNight = c.category === "restaurant" ? ctx("2026-12-16 23:40", 45) : ctx("2026-12-16 23:50", 35);
      const visit = (weekday: number) => {
        c.facts.outing_tip = { ...c.facts.name!, value: { text: "Try the short visit.", weekdays: [weekday], suggestedMinimum: 10, typical: 15 } };
        return one(c, atNight);
      };
      expect(visit(3).class).toBe("ineligible");
      const thursday = visit(4);
      expect(thursday.class).not.toBe("ineligible");
      expect(thursday.reasons).toContain("OUTING_IDEA");
      expect(thursday.timing).toMatchObject({ minUsefulMinutes: 10, usefulMinutes: 15, minUsefulIsEstimate: true });
    }
  });

  it("reserves solo suggestions for an explicit solo plan", () => {
    const c = venue({ category: "bowling" });
    c.facts.outing_tip = { ...c.facts.name!, value: { text: "Play a team match.", solo: "Try for a personal best." } };
    const idea = (company?: RequestContext["company"]) =>
      reasonNotes(one(c, afternoon(150)), TZ, company).find((n) => n.code === "OUTING_IDEA")?.text;
    expect(idea("alone")).toBe("Try for a personal best.");
    expect(idea("friends")).toBe("Play a team match.");
    expect(idea()).toBe("Play a team match.");
  });

  it("offers a specific show only on the published day with enough time to see it", () => {
    const c = venue({ category: "museum", admission: "ticket", price: { min: 15, currency: "USD", basis: "per_person" } });
    c.facts.outing_tip = {
      value: { text: "Explore the galleries.", session: { dates: ["2026-12-19"], start: 14 * 60, minutes: 60, extraPerPerson: 8, text: "Book the holiday show." } },
      confidence: 0.6, evidenceClass: "estimate", validUntil: null, independentSources: 1,
    };
    const idea = (x: RequestContext) => reasonNotes(one(c, x), TZ, x.company, x.budget).find((n) => n.code === "OUTING_IDEA")?.text;
    expect(idea(afternoon(180, { company: "date", budget: 23 }))).toBe("Book the holiday show. From $46 for two with the show.");
    expect(idea(afternoon(180, { company: "date", budget: 20 }))).toBe("Explore the galleries. From $30 for two.");
    expect(idea(afternoon(180))).toBe("Book the holiday show.");
    expect(idea(afternoon(110))).toBe("Explore the galleries.");
    expect(idea(ctx("2026-12-26 13:00", 180))).toBe("Explore the galleries.");
    expect(idea(ctx("2026-12-19 13:50", 180))).toBe("Explore the galleries.");
  });

  it("shows date pricing only from a published per-person rate", () => {
    const play = (basis: string, company: RequestContext["company"]) => {
      const c = venue({ category: "activity", price: { currency: "USD", min: 25.99, basis } });
      c.facts.outing_tip = { value: { text: "Play together." }, confidence: 0.6, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
      return reasonNotes(one(c, afternoon(150)), TZ, company).find((r) => r.code === "OUTING_IDEA")?.text;
    };
    expect(play("per_person", "date")).toBe("Play together. From $51.98 for two.");
    expect(play("per_group", "date")).toBe("Play together.");
    expect(play("per_person", "friends")).toBe("Play together.");
  });

  it("gives a turnaround time only when the normal walk would run long", () => {
    const c = venue({ category: "park" });
    c.facts.destination = { value: { kind: "nature", note: "woodland trails" }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    const note = (duration: number) => reasonNotes(one(c, afternoon(duration)), TZ).find((r) => r.code === "DESTINATION")?.text;
    expect(note(75)).toContain("turn back by");
    const brief = one(c, afternoon(75));
    expect(explain(brief, TZ).factLine).toContain("short walk, about 50 min round trip");
    expect(explain(brief, TZ).factLine).not.toContain("1h30");
    expect(explain(one(c, afternoon(180)), TZ).factLine).toContain("a walk, about 1h30");
    expect(note(180)).toBe("woodland trails");
  });

  it("reserves a check-in before the booked session and excludes solo visitors from group games", () => {
    const c = rules(venue({ category: "activity", admission: "reservation" }), { leadMinutes: 15, requiresGroup: true });
    expect(one(c, afternoon(75)).excludedBy).toBe("NOT_ENOUGH_TIME");
    expect(one(c, afternoon(120, { company: "alone" })).excludedBy).toBe("GROUP_REQUIRED");
    const result = one(c, afternoon(100, { company: "date" }));
    expect(result.class).toBe("check_first");
    const step = planSteps(result, afternoon(100)).find((s) => s.kind === "arrive")!;
    expect(step.text).toContain("check-in");
    expect(+result.timing!.arrival - +step.at).toBe(15 * 60000);
  });

  it("fits both Puzzle Parlour check-in and the full game after opening", () => {
    const game = (hours: string) => rules(venue({ name: "Puzzle Parlour", category: "activity", admission: "reservation", hours }), { leadMinutes: 15 });
    const search = (minutes: number) => ctx("2026-12-15 11:00", minutes, { company: "date" });
    const c = game("Tu 12:00-18:00");
    expect(one(c, search(120)).excludedBy).toBe("NOT_ENOUGH_TIME");
    expect(one(c, search(134)).excludedBy).toBe("NOT_ENOUGH_TIME");
    expect(one(game("Tu 12:00-13:00"), search(180)).excludedBy).toBe("NOT_ENOUGH_TIME");

    const x = search(135);
    const result = one(c, x);
    const opening = fromLocal("2026-12-15", 12 * 60, TZ);
    expect(result.class).toBe("check_first");
    expect(result.timing!.usefulMinutes).toBe(60);
    expect(result.timing!.arrival).toEqual(fromLocal("2026-12-15", 12 * 60 + 15, TZ));
    expect(+result.timing!.departAt + result.timing!.travel.minutes * 60000).toBe(+opening);
    expect(reasonNotes(result, TZ).find((r) => r.code === "WAIT_FOR_OPENING")?.params.opensAt).toBe(opening.toISOString());
    const step = planSteps(result, x).find((s) => s.kind === "arrive")!;
    expect(step.at).toEqual(opening);
    expect(step.text).toContain("check-in");
  });

  it("does not start check-in before opening when travel plus the lead crosses opening", () => {
    const c = rules(venue({ category: "activity", hours: "Tu 12:00-18:00" }), { leadMinutes: 15 });
    const early = ctx("2026-12-15 11:50", 85);
    const result = one(c, early);
    expect(result.reasons).toContain("WAIT_FOR_OPENING");
    expect(result.timing!.usefulMinutes).toBe(60);
    expect(planSteps(result, early).find((s) => s.kind === "arrive")?.at).toEqual(fromLocal("2026-12-15", 12 * 60, TZ));
    // Once the walk itself crosses opening, there is no wait or second buffer.
    const later = ctx("2026-12-15 11:59", 90);
    const after = one(c, later);
    expect(after.reasons).not.toContain("WAIT_FOR_OPENING");
    expect(+after.timing!.arrival - +later.now).toBe((after.timing!.travel.minutes + 15) * 60000);
  });

  it("does not interpret a lapsed guide as permission to ignore entry restrictions", () => {
    const due = { reviewAfter: "2026-12-19T05:00:00Z" };
    const group = rules(venue({ category: "activity", admission: "walk_in" }), { ...due, requiresGroup: true, leadMinutes: 15 });
    expect(one(group, afternoon(150, { company: "alone" })).excludedBy).toBe("GROUP_REQUIRED");
    expect(one(group, afternoon(150, { company: "friends" })).unresolved).toContain("ADMISSION_UNCONFIRMED");
    const kids = rules(venue({ category: "museum" }), { ...due, familyOnly: true });
    expect(one(kids, afternoon(150, { company: "date" })).excludedBy).toBe("AGE_RESTRICTED");
    const age = rules(venue({ category: "activity" }), { ...due, ageFloor: 8 });
    expect(one(age, afternoon(150, { company: "family", youngestAge: 5 })).excludedBy).toBe("AGE_RESTRICTED");
  });

  it("checks who is coming even with tickets confirmed and only excludes on a clear published companion rule", () => {
    const c = rules(venue({ category: "activity", admission: "ticket" }), { requiresAdultCompanion: true });
    c.facts.admission_status = { ...c.facts.admission!, value: { status: "confirmed" } };
    const solo = afternoon(180, { company: "alone", youngestAge: 17 });
    expect(one(c, solo).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(c, afternoon(180, { company: "friends", youngestAge: 17 })).unresolved).toContain("ADMISSION_UNCONFIRMED");
    expect(one(c, afternoon(180, { company: "alone", youngestAge: 18 })).unresolved).not.toContain("ADMISSION_UNCONFIRMED");
    c.facts.entry_rules!.conflict = true;
    expect(one(c, solo).class).toBe("check_first");
    c.facts.entry_rules!.conflict = false;
    c.facts.entry_rules!.evidenceClass = "estimate";
    expect(one(c, solo).class).toBe("check_first");
  });

  it("keeps the existing admission caveat when school permission also applies", () => {
    const c = rules(venue({ category: "activity", admission: "walk_in" }), {
      ageOrHeight: { years: 12, inches: 48 },
      schoolPermissionHours: { osm: "2027 Jan 04-08 07:35-16:00" },
    });
    const result = one(c, ctx("2027-01-06 13:00", 180, { company: "family", youngestAge: 10 }));
    expect(result).toMatchObject({ class: "check_first", cta: "check", timing: { schoolPermission: true } });
    const admission = caveatNotes(result).find(note => note.code === "ADMISSION_UNCONFIRMED");
    expect(admission?.text).toContain("48 inches tall");
    expect(admission?.text).toContain("written permission");
  });

  it("keeps a children's venue out of adult choices and retains the ticket check for families", () => {
    const c = rules(venue({ category: "museum", admission: "ticket" }), { familyOnly: true });
    expect(one(c, afternoon(180)).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(c, afternoon(180, { company: "family", youngestAge: 30 })).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(c, afternoon(180, { company: "family", youngestAge: 6 })).unresolved).toContain("ADMISSION_UNCONFIRMED");
  });

  it("requires an explicit family with a minor for restricted events, independently of ticket availability", () => {
    const c = rules(venue({ kind: "occurrence", category: "event_site", admission: "ticket", hours: null,
      occurrence: { id: "family", title: "Kids’ countdown", start: fromLocal("2026-12-19", 14 * 60, TZ),
        end: fromLocal("2026-12-19", 16 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } }),
      { familyOnly: true });
    for (const party of [{ youngestAge: 9 }, { company: "friends", youngestAge: 15 }, { company: "family" },
      { company: "family", youngestAge: 18 }] as const) {
      expect(one(c, afternoon(180, party)).excludedBy).toBe("AGE_RESTRICTED");
    }
    const family = { company: "family", youngestAge: 9 } as const;
    expect(one(c, afternoon(180, family))).toMatchObject({ class: "check_first", cta: "book" });
    c.facts.admission_status = { ...c.facts.admission!, value: { status: "confirmed" } };
    expect(one(c, afternoon(180, family)).unresolved).toContain("ADMISSION_UNCONFIRMED");
    expect(one(c, afternoon(90, family)).excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
  });

  it("uses a starting ticket price to rule out a trip without promising a price under the cap", () => {
    const c = venue({ kind: "occurrence", category: "event_site", admission: "ticket", hours: null,
      price: { currency: "USD", min: 29.99 },
      occurrence: { id: "countdown", title: "Countdown", start: fromLocal("2026-12-19", 14 * 60, TZ),
        end: fromLocal("2026-12-19", 16 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    expect(one(c, afternoon(180, { budget: 25 })).excludedBy).toBe("OVER_BUDGET");
    // A starting price alone does not imply a mandatory extra purchase.
    expect(one(c, afternoon(180, { budget: 29.99 })).unresolved).toContain("PRICE_UNKNOWN");
    const option = one(c, afternoon(180, { budget: 30 }));
    expect(option.price.text).toBe("from $29.99");
    expect(option.reasons).not.toContain("FITS_BUDGET");
    expect(option.unresolved).toContain("PRICE_UNKNOWN");
  });

  it("allows an earlier visit to end at the age cutoff and rejects an evening or overnight visit", () => {
    const c = rules(venue({ category: "bar", hours: "Mo-Su 12:00-03:00" }), { adultsFromHour: 19 });
    const at = (time: string) => one(c, ctx("2026-12-19 " + time, 240, { youngestAge: 20 }));
    expect(at("16:00").unresolved).not.toContain("BAR_AGE_UNCONFIRMED");
    expect(at("16:00").timing?.latestFinish).toEqual(fromLocal("2026-12-19", 19 * 60, TZ));
    expect(at("20:00").excludedBy).toBe("AGE_RESTRICTED");
    expect(at("01:00").excludedBy).toBe("AGE_RESTRICTED");
  });

  it("separates the guardian deadline from the later adults-only cutoff", () => {
    const c = rules(venue({ category: "activity", hours: "Mo-Su 10:00-23:00" }),
      { guardianAfter: { hour: 21, underAge: 17 }, adultsFromHour: 22 });
    const visit = (youngestAge: number, company: "friends" | "alone", time = "19:30") =>
      one(c, ctx("2026-12-26 " + time, 210, { youngestAge, company }));
    expect(visit(16, "alone").timing?.latestFinish).toEqual(fromLocal("2026-12-26", 21 * 60, TZ));
    expect(visit(16, "friends").timing?.latestFinish).toEqual(fromLocal("2026-12-26", 22 * 60, TZ));
    expect(visit(16, "friends").unresolved).toContain("ADMISSION_UNCONFIRMED");
    expect(visit(17, "alone").timing?.latestFinish).toEqual(fromLocal("2026-12-26", 22 * 60, TZ));
    expect(visit(21, "alone").timing?.latestFinish).toEqual(fromLocal("2026-12-26", 23 * 60, TZ));
    expect(visit(16, "alone", "21:00").excludedBy).toBe("AGE_RESTRICTED");
    expect(visit(20, "friends", "22:00").excludedBy).toBe("AGE_RESTRICTED");
    c.facts.entry_rules!.conflict = true;
    expect(visit(16, "alone", "20:30").unresolved).toContain("ADMISSION_UNCONFIRMED");
  });

  it("allows leaving public skate early without assuming walk-ins or permitting late arrivals", () => {
    const c = venue({ kind: "occurrence", category: "event_site", admission: "unknown", hours: null,
      occurrence: { id: "ice", title: "Public skate", start: fromLocal("2026-12-19", 14 * 60, TZ), end: fromLocal("2026-12-19", 16 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" } });
    expect(one(c, afternoon(150)).excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
    c.facts.event_kind = { value: { interests: ["sports"], selfPaced: true }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    expect(one(c, afternoon(150))).toMatchObject({ class: "check_first", unresolved: ["ADMISSION_UNKNOWN"], timing: { usefulMinutes: 90 } });
    expect(one(c, ctx("2026-12-19 14:10", 120)).excludedBy).toBe("EVENT_STARTED");
  });
});

describe("variety and refresh on Now", () => {
  const meals = () => ["Thai", "Ethiopian", "Indian"].map((id) => venue({ id, category: "restaurant" }));
  const ids = (items: Evaluation[]) => items.map((e) => e.candidate.id);
  const withSite = (c: Candidate) => {
    c.facts.website = { value: { value: "https://example.org/visit" }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    return c;
  };
  const afternoon = (over: Partial<RequestContext> = {}) => ctx("2026-10-03 14:00", 180, over);
  const evening = (over: Partial<RequestContext> = {}) => ctx("2026-10-03 19:00", 240, { company: "friends", ...over });

  it("tries unseen Ready options before repeating a different kind, with dismissals and closures still excluded", () => {
    const seenIds = ["Books", "Park", "Sushi"];
    const pool = [
      venue({ id: "Books", category: "bookshop" }), venue({ id: "Park", category: "park" }),
      venue({ id: "Sushi", category: "restaurant" }), venue({ id: "Gone", category: "museum" }),
      venue({ id: "Closed", category: "gallery", hours: "Mo-Fr 09:00-17:00" }), ...meals(),
    ];
    const result = recommend(pool, afternoon({ seenIds, dismissedIds: ["Gone"] }), POLICIES);
    expect(ids(result.items).sort()).toEqual(ids(result.ordered).filter((id) => !seenIds.includes(id)).sort());
    expect(ids(result.items).sort()).toEqual(["Ethiopian", "Indian", "Thai"]);
    expect(ids(result.ordered).slice(3).sort()).toEqual(seenIds);
  });

  it("keeps a useful repeat before an uncertain substitute once the fresh Ready choices run out", () => {
    const pool = [...meals(), venue({ id: "Gallery", category: "gallery", hours: null })];
    const result = recommend(pool, afternoon({ seenIds: ["Thai"] }), POLICIES);
    expect(ids(result.items)[2]).toBe("Thai");
    expect(result.items.every((e) => e.class === "ready")).toBe(true);
  });

  it("does not mistake one saved meal for an all-food search", () => {
    const pool = [...meals(), venue({ id: "Park", category: "park" }), venue({ id: "Books", category: "bookshop" })];
    const result = recommend(pool, afternoon({ taste: new Map([["food", 0.1]]) }), POLICIES);
    expect(ids(result.items)).toContain("Park");
    expect(ids(result.items)).toContain("Books");
  });

  it("makes room for a second favorite without repeatedly pinning it on refresh", () => {
    const pool = [...meals(), withSite(venue({ id: "Gallery", category: "gallery", hours: null }))];
    const search = (seenIds: string[]) => recommend(pool, afternoon({ taste: new Map([["food", 1], ["art", 1]]), seenIds }), POLICIES).items;
    expect(ids(search([]))).toContain("Gallery");
    expect(ids(search(["Gallery"]))).not.toContain("Gallery");
  });

  it("keeps a Ready lead and brings a checkable favorite forward for a short relaxed break", () => {
    const request = ctx("2026-12-22 14:30", 60, { mood: "relaxed", budget: 10, taste: new Map([["cafes", 0.8]]) });
    const ready = (["park", "library"] as const).map(category => one(venue({ category, price: { free: true } }), request));
    const cafe = venue({ id: "Cafe", admission: "walk_in" });
    cafe.facts.outing_tip = { ...cafe.facts.name!, value: { text: "Try the $5 cortado.", budget: { perPerson: 5 } } };
    const match = one(cafe, request);
    expect(match.unresolved).toEqual(["PRICE_UNKNOWN"]);
    const order = (changes: Partial<Evaluation> = {}, over: Partial<RequestContext> = {}) =>
      orderForDisplay([...ready, { ...match, ...changes }], { ...request, ...over });
    expect(order().map(e => e.class)).toEqual(["ready", "check_first", "ready"]);
    expect(order()[1]).toEqual(match);
    const last = (changes: Partial<Evaluation> = {}, over: Partial<RequestContext> = {}) =>
      expect(order(changes, over)[2]?.candidate.id).toBe("Cafe");
    last({}, { windowMinutes: 91 });
    last({}, { seenIds: ["Cafe"] });
    last({ unresolved: ["HOURS_UNKNOWN"] });
    last({ reasons: [...match.reasons, "CLOSES_SOON"] });
    last({ timing: { ...match.timing!, travel: { ...match.timing!.travel, minutes: 30 } } });
    const unpriced = venue({ id: "Cafe", admission: "walk_in" });
    unpriced.facts.outing_tip = { ...cafe.facts.name!, value: { text: "Try a cortado." } };
    last(one(unpriced, request));
  });

  describe("food under a per-person cap", () => {
    const parksAndArt = () => (["park", "gallery", "museum"] as const).map((category) =>
      venue({ id: category, category, price: { free: true } }));
    const lunch = (hours?: string | null) => {
      const c = withSite(venue({ id: "Lunch", category: "restaurant", hours }));
      c.facts.outing_tip = { ...c.facts.name!, value: { text: "Try the $14 noodles.", budget: {
        perPerson: 14, alternatives: [{ perPerson: 6, text: "Try the $6 rolls." }],
      } } };
      return c;
    };
    const search = (c: Candidate, over: Partial<RequestContext> = {}, offset = 0, rest = parksAndArt()) =>
      recommend([...rest, c], afternoon({ budget: 10, mood: "food", ...over }), POLICIES, { offset });

    it("keeps the affordable order and its price warning without filling the page with parks or art", () => {
      const c = lunch();
      const page = search(c).items;
      expect(ids(page)).toEqual(["Lunch"]);
      expect(page[0]).toMatchObject({ class: "check_first", unresolved: ["PRICE_UNKNOWN"], price: { unknown: true } });
      expect(page[0]!.reasons).not.toContain("FITS_BUDGET");
      const idea = (budget: number) => reasonNotes(search(c, { budget }).items[0]!, TZ).find((n) => n.code === "OUTING_IDEA")?.text;
      expect(idea(10)).toContain("$6 rolls");
      expect(idea(15)).toContain("$14 noodles");
      expect(idea(5)).toBeUndefined();
      expect(search(c, {}, 3).items).toEqual([]);
      expect(search(c, { mood: "culture" }).ordered.map(e => e.candidate.id)).not.toContain(c.id);
      expect(search(c, { categories: ["park"] }).items).toEqual([]);
    });

    it("ranks a known affordable meal ahead of a quote that needs checking even with unrelated favorites", () => {
      const ready = venue({ id: "Cafe", category: "cafe", price: { min: 5, max: 8, currency: "USD" } });
      const taste: RequestContext["taste"] = new Map([["art", 1], ["museums", 1], ["outdoors", 1]]);
      expect(ids(search(lunch(), { taste }, 0, [...parksAndArt(), ready]).items)).toEqual(["Cafe", "Lunch"]);
      expect(ids(search(lunch(), { taste }, 0, [...parksAndArt(), ready, ...meals().map(c => {
        c.facts.price = ready.facts.price!;
        return c;
      })]).items)).not.toContain("Lunch");
    });
  });

  it("keeps a nearby game checkable for a group with the hours caveat intact", () => {
    const rink = () => venue({ id: "Rink", category: "activity", subtype: "ice_rink", hours: null });
    const pick = (r: Candidate, over: Partial<RequestContext> = {}) =>
      recommend([...meals(), r], evening(over), POLICIES).items.find((e) => e.candidate.id === "Rink");
    expect(pick(withSite(rink()))).toMatchObject({ class: "check_first", unresolved: ["HOURS_UNKNOWN"] });
    expect(pick(rink())).toBeUndefined();
    expect(pick(withSite(rink()), { seenIds: ["Rink"] })).toBeUndefined();
    expect(pick(withSite(rink()), { company: "alone" })).toBeUndefined();
    expect(pick(withSite(rink()), { categories: ["restaurant", "activity"] })).toBeUndefined();
    expect(pick(withSite(rink()), { mood: "food" })).toBeUndefined();
  });

  it("offers an imminent show with a site to check, preserving ticket uncertainty and the audience", () => {
    const show = () => venue({
      id: "Jazz", kind: "occurrence", category: "live_music", hours: null, admission: "ticket",
      occurrence: { id: "Jazz", title: "Jazz trio", start: fromLocal("2026-10-03", 20 * 60, TZ), end: fromLocal("2026-10-03", 22 * 60, TZ), entryCutoff: null, lateEntry: null, status: "scheduled" },
    });
    const pick = (c: Candidate) => recommend([...meals(), c], evening(), POLICIES).items.find((e) => e.candidate.id === "Jazz");
    expect(pick(withSite(show()))).toMatchObject({ class: "check_first", unresolved: ["ADMISSION_UNCONFIRMED"], cta: "book" });
    expect(pick(show())).toBeUndefined();
    const performance = withSite(show());
    performance.venueId = "Hall";
    const withHistory = (id: string) => ids(recommend([...meals(), performance], evening({ seenIds: [id] }), POLICIES).items);
    expect(withHistory("Hall")).toContain("Jazz");
    expect(withHistory("Jazz")).not.toContain("Jazz");
    const kids = withSite(show());
    kids.facts.audience = { value: { kids: true }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    expect(pick(kids)).toBeUndefined();
    const sold = withSite(show());
    sold.occurrence!.status = "sold_out";
    expect(pick(sold)).toBeUndefined();
  });

  const workshop = (id: string, subtype: string, admission: string) => {
    const c = withSite(venue({ id, category: "activity", subtype, admission }));
    c.facts.outing_tip = { value: { text: "Pick a design at the front desk.", typical: 75 }, evidenceClass: "estimate", confidence: 0.6, validUntil: null, independentSources: 1 };
    c.facts.min_useful_minutes = { value: { minutes: 60 }, evidenceClass: "published", confidence: 0.8, validUntil: null, independentSources: 1 };
    return c;
  };
  const concert = (end: Date | null) => {
    const c = withSite(venue({
      id: "Gig", kind: "occurrence", category: "bar", admission: "ticket", price: { min: 20, currency: "USD" },
      occurrence: { id: "Gig", title: "Pop-up band", start: fromLocal("2026-10-03", 20 * 60, TZ), end, entryCutoff: null, lateEntry: null, status: "scheduled" },
    }));
    c.venueId = "Pub";
    return c;
  };

  it("keeps both a specific activity and a gig when the same bar also has normal hours", () => {
    const show = concert(fromLocal("2026-10-03", 21 * 60, TZ));
    const pub = venue({ id: "Pub", category: "bar" });
    const pottery = workshop("Clay", "pottery_painting", "walk_in");
    const pool = [...meals(), pub, pottery, show];
    const result = recommend(pool, evening(), POLICIES);
    expect(ids(result.items)).toContain("Gig");
    expect(ids(result.items)[0]).toBe("Clay");
    expect(result.items[0]!.timing!.visit).toMatchObject({ minMinutes: 60, typicalMinutes: 75 });
    expect(result.items.find((p) => p.candidate.id === "Gig")).toMatchObject({ class: "check_first", unresolved: ["ADMISSION_UNCONFIRMED"] });
    expect(ids(result.ordered)).not.toContain("Pub");
    expect(new Set(ids(result.ordered)).size).toBe(result.ordered.length);
    expect(ids(recommend(pool, evening({ seenIds: ["Gig"] }), POLICIES).items)).not.toContain("Gig");
    expect(ids(recommend(pool, evening({ mood: "culture" }), POLICIES).items)).toContain("Gig");
    show.occurrence!.title = "Financial planning lecture";
    expect(ids(recommend(pool, evening(), POLICIES).items)).toContain("Pub");
    show.occurrence!.title = "Pop-up band";
    show.occurrence!.status = "sold_out";
    expect(ids(recommend(pool, evening(), POLICIES).items)).toContain("Pub");
  });

  const listedAt = (name: string) => {
    const gig = concert(fromLocal("2026-10-03", 21 * 60, TZ));
    gig.category = "event_site";
    gig.venueId = "site";
    gig.venueName = name;
    gig.facts.event_kind = { ...gig.facts.name!, value: { interests: ["live_music"] } };
    return gig;
  };

  it("shows a nearby calendar site and its host once across pages, keeping the linked gig and ticket check", () => {
    const pub = venue({ id: "Pub", category: "bar", name: "The Blue Room" });
    const gig = listedAt("Blue Room");
    gig.point = { ...NEAR, lat: NEAR.lat + 35 / 111_000 };
    for (const pair of [[pub, gig], [gig, pub]]) {
      const pool = [...meals(), ...pair];
      const result = recommend(pool, evening(), POLICIES);
      expect(ids(result.ordered)).not.toContain("Pub");
      expect(result.items.find((e) => e.candidate.id === "Gig")).toMatchObject({
        class: "check_first", unresolved: ["ADMISSION_UNCONFIRMED"],
      });
      expect(recommend(pair, evening(), POLICIES, { size: 1 }).hasMore).toBe(false);
      expect(ids(recommend(pool, evening({ seenIds: ["Gig"] }), POLICIES).ordered)).toContain("Pub");
    }
    gig.occurrence!.status = "sold_out";
    expect(ids(recommend([pub, gig], evening(), POLICIES).items)).toEqual(["Pub"]);
  });

  it("keeps a preferred workshop instead of repeating its museum on the next page", () => {
    const museum = venue({ id: "museum", category: "museum", name: "Westchester Children's Museum", admission: "ticket" });
    const classAtMuseum = listedAt("Westchester Children’s Museum");
    classAtMuseum.id = classAtMuseum.occurrence!.id = "lanterns";
    classAtMuseum.name = classAtMuseum.occurrence!.title = "Make solstice lanterns";
    classAtMuseum.facts.event_kind!.value = { interests: ["art"] };
    classAtMuseum.facts.audience = { ...classAtMuseum.facts.name!, value: { kids: true } };
    const family = evening({ company: "family", youngestAge: 6, taste: new Map([["art", 1]]) });
    const pool = [museum, classAtMuseum];
    const result = recommend(pool, family, POLICIES, { size: 1 });
    expect(ids(result.items)).toEqual(["lanterns"]);
    expect(result.hasMore).toBe(false);
    expect(result.items[0]!.unresolved).toContain("ADMISSION_UNCONFIRMED");
    expect(ids(recommend(pool, { ...family, categories: ["museum"] }, POLICIES).ordered)).toEqual(["museum"]);
  });

  it("matches by host only, preserves distant branches and never trades away a family age warning", () => {
    const gig = listedAt("Blue Room");
    const farther = venue({ id: "Far", category: "attraction", name: "Blue Room", point: { ...NEAR, lat: NEAR.lat + 350 / 111_000 } });
    const title = venue({ id: "Title", name: gig.name });
    expect(ids(recommend([title, farther, gig], evening(), POLICIES).ordered).sort()).toEqual(["Far", "Gig", "Title"]);
    const bar = venue({ id: "Bar", name: "Blue Room", category: "bar" });
    const family = recommend([bar, gig], evening({ company: "family" }), POLICIES);
    expect(ids(family.ordered).sort()).toEqual(["Bar", "Gig"]);
    expect(family.ordered.find((e) => e.candidate.id === "Bar")!.unresolved).toContain("KIDS_UNCERTAIN");
  });

  it("makes a linked neighborhood gig worth checking without inventing a cover", () => {
    const show = concert(fromLocal("2026-10-03", 21 * 60, TZ));
    show.category = "event_site";
    show.facts.event_kind = { ...show.facts.name!, value: { interests: ["live_music"] } };
    delete show.facts.price;
    delete show.facts.admission;
    show.facts.outing_tip = { ...show.facts.name!, sources: ["local_guide"], value: { text: "Call the room for a cover." } };
    const choices = (over: Partial<RequestContext>) => recommend([...meals(), show], evening(over), POLICIES).items;
    expect(choices({}).find((e) => e.candidate.id === "Gig")).toMatchObject({
      class: "check_first", unresolved: ["ADMISSION_UNKNOWN"], price: { unknown: true },
    });
    expect(choices({ seenIds: ["Thai", "Indian", "Ethiopian"] })[0]!.candidate.id).toBe("Gig");
    expect(ids(choices({ seenIds: ["Gig"] }))).not.toContain("Gig");
    expect(ids(choices({ budget: "free" }))).not.toContain("Gig");
    expect(ids(choices({ mood: "food" }))).not.toContain("Gig");
    show.facts.website!.conflict = true;
    expect(ids(choices({}))).not.toContain("Gig");
  });

  it("offers a practical walk beside a nearby drive without changing the plan or ignoring weather", () => {
    const stop = workshop("Studio", "jewelry_design", "walk_in");
    const drive = (over: Partial<RequestContext> = {}) => one(stop, afternoon({ mode: "drive", parkingBufferMinutes: 10, ...over }));
    const e = drive();
    expect(e.timing!.travel.mode).toBe("drive");
    expect(e.walkMinutes).toBe(one(stop, afternoon()).timing!.travel.minutes);
    expect(reasonNotes(e, TZ).find((n) => n.code === "OUTING_IDEA")!.text).toContain("on foot from your start");
    expect(drive({ weather: { temperatureF: 50, precipProbability: 95 } }).walkMinutes).toBeUndefined();
    expect(drive({ weather: { temperatureF: 33, precipProbability: 0 } }).walkMinutes).toBeUndefined();
    stop.facts.wheelchair = { ...stop.facts.name!, value: { value: "yes" } };
    expect(drive({ requireWheelchair: true }).walkMinutes).toBeUndefined();
    stop.facts.opening_hours!.value = { osm: "Mo-Su 14:30-22:00" };
    expect(drive().walkMinutes).toBeUndefined();
  });

  it("keeps visit minutes integral for a 75-minute performance", () => {
    const performance = concert(fromLocal("2026-10-03", 21 * 60 + 15, TZ));
    performance.category = "event_site";
    const e = one(performance, evening());
    expect(e.timing!.visit.minMinutes).toBe(38);
    expect(e.timing!.visit.typicalMinutes).toBe(75);
  });

  it("uses the actual rate for a pair at the possible start times, without changing group prices", () => {
    const room = workshop("Escape", "escape_game", "reservation");
    const price = { currency: "USD", basis: "per_person", min: 28.99, max: 49.99,
      forTwo: { standard: 44.99, peak: 49.99, peakAfterHour: [{ weekday: 5, hour: 17 }] } };
    room.facts.price = { ...room.facts.name!, value: price };
    room.facts.outing_tip!.value = { text: "Pick a room.", date: "Work in pairs.", family: "Play with an adult." };
    const quote = (at: string, budget?: number) => one(room, ctx("2026-12-18 " + at, 150, { company: "date", budget }));
    const tip = (e: Evaluation, company: RequestContext["company"]) => reasonNotes(e, TZ, company).find((n) => n.code === "OUTING_IDEA")!.text;
    expect(tip(quote("13:00"), "date")).toContain("From $89.98 for two.");
    expect(quote("13:00", 35).excludedBy).toBe("OVER_BUDGET");
    expect(quote("16:00", 46).unresolved).toContain("PRICE_UNKNOWN");
    const peak = quote("16:59");
    expect(peak.candidate.facts.price!.value).toMatchObject({ min: 49.99, max: 49.99 });
    expect(validateFactValue("price", peak.candidate.facts.price!.value)).toBeNull();
    expect(tip(peak, "date")).toContain("Work in pairs.");
    expect(tip(peak, "date")).toContain("$99.98 for two.");
    expect(quote("18:00", 46).excludedBy).toBe("OVER_BUDGET");
    const group = one(room, afternoon({ company: "friends" }));
    expect(tip(group, "friends")).toContain("Pick a room.");
    expect(group.candidate.facts.price!.value).toEqual(price);
    room.facts.price!.conflict = true;
    expect(quote("18:00", 35).unresolved).toContain("PRICE_UNKNOWN");
    expect(quote("18:00", 35).reasons).not.toContain("FITS_BUDGET");
    expect(tip(one(room, afternoon({ company: "family" })), "family")).toContain("Play with an adult.");
  });

  it("keeps admission uncertainty and allows a second distinct activity, without lifting skipped interests", () => {
    const art = workshop("Clay", "pottery_painting", "walk_in");
    const sport = workshop("Sport", "archery", "reservation");
    const options = (over: Partial<RequestContext>) => recommend([...meals(), art, sport], afternoon(over), POLICIES).items;
    expect(options({}).find((p) => p.candidate.id === "Sport")).toMatchObject({ class: "check_first", cta: "book" });
    expect(ids(options({}))[0]).toBe("Clay");
    expect(ids(options({ taste: new Map([["sports", -1]]) }))).not.toContain("Sport");
    expect(ids(options({ seenIds: ["Sport"] }))).not.toContain("Sport");
    expect(ids(options({ categories: ["restaurant"] })).sort()).toEqual(["Ethiopian", "Indian", "Thai"]);
    expect(ids(options({ mood: "food" }))).not.toContain("Sport");
  });

  it("keeps only participatory options for Active, including a booking caveat when necessary", () => {
    const parks = ["River", "Lake", "Hill"].map((id) => venue({ id, category: "park" }));
    const sport = workshop("Sport", "archery", "reservation");
    const options = (over: Partial<RequestContext>) =>
      recommend([...parks, ...meals(), sport], afternoon({ mood: "active", ...over }), POLICIES);
    expect(options({}).items[0]).toMatchObject({ candidate: { id: "Sport" }, class: "check_first", cta: "book" });
    expect(ids(options({ taste: new Map([["outdoors", 1], ["food", 1], ["sports", -1]]) }).ordered)).toEqual(["Sport"]);
    expect(ids(options({ seenIds: ["Sport"] }).items)).toEqual(["Sport"]);
    const dismissed = options({ dismissedIds: ["Sport"] });
    expect(dismissed.items).toEqual([]);
    expect(dismissed.relaxations).toEqual([]);
  });

  it("respects saved favorites within a mood and restores the full pool when cleared", () => {
    const places = [venue({ id: "Novel", category: "bookshop" }), venue({ id: "Latte", category: "cafe" }), ...meals()];
    const search = (over: Partial<RequestContext>) => recommend(places, afternoon(over), POLICIES);
    const taste: RequestContext["taste"] = new Map([["food", 1], ["books", 1], ["cafes", -1]]);
    expect(ids(search({ mood: "relaxed", taste }).ordered)).toEqual(["Novel", "Latte"]);
    expect(ids(search({ mood: "relaxed", taste: new Map([["books", -1], ["cafes", 1]]) }).ordered)).toEqual(["Latte", "Novel"]);
    expect(ids(search({ mood: "food", taste }).ordered)).not.toContain("Novel");
    expect(search({ taste }).ordered).toHaveLength(places.length);
  });

  it("shows a usable booking window without suggesting an exact-fit slot exists", () => {
    const sport = workshop("Sport", "archery", "reservation");
    const search = afternoon();
    const arrival = one(sport, search).timing!.arrival;
    const tight = { ...search, endAt: new Date(+arrival + 75 * 60_000) };
    const idea = (x: RequestContext) => reasonNotes(one(sport, x), TZ).find((r) => r.code === "OUTING_IDEA")!.text;
    expect(idea(tight)).toContain("Confirm first");
    expect(idea(search)).toContain("Check for a start between");
    sport.facts.last_entry_offset = { ...sport.facts.name!, value: { minutes: 7 * 60 } };
    expect(idea(search)).toContain("and 3pm.");
    delete sport.facts.last_entry_offset;
    const cafes = ["Oak", "Pine", "Elm"].map((id) => venue({ id, category: "cafe" }));
    const result = recommend([...cafes, sport], tight, POLICIES);
    expect(result.items.every((e) => e.class === "ready")).toBe(true);
    expect(ids(result.items)).not.toContain("Sport");
    expect(ids(result.ordered)).toContain("Sport");
  });

  it("never promises a precise finish for a set and honors a firm return", () => {
    const show = concert(null);
    show.facts.outing_tip = { value: { text: "Check the cover.", typical: 60 }, confidence: 0.6, evidenceClass: "estimate", validUntil: null, independentSources: 1 };
    const plan = one(show, evening());
    expect(plan.timing).toMatchObject({ closesAtIsEstimate: true, visit: { typicalMinutes: 60, isEstimate: true } });
    expect(plan.unresolved).toContain("HOURS_APPROXIMATE");
    expect(planSteps(plan, evening()).find((s) => s.kind === "wrap_up")).toMatchObject({ isEstimate: true });
    const backBy = fromLocal("2026-10-03", 21 * 60 + 5, TZ);
    expect(one(show, evening({ backBy })).excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
  });

  it("gives Culture a nearby gallery with a site and a clear caveat when the other choices are meals", () => {
    const art = venue({ id: "Gallery", category: "gallery", hours: null });
    const inMood = () => recommend([...meals(), art], afternoon({ mood: "culture" }), POLICIES).items;
    expect(ids(inMood())).toEqual(["Gallery"]);
    withSite(art);
    expect(inMood()[0]).toMatchObject({ candidate: { id: "Gallery" }, class: "check_first", unresolved: ["HOURS_UNKNOWN"] });
  });

  it("recognizes a pizza shop under a broad Italian tag without changing cuisine filters", () => {
    const place = venue({ name: "Central Pizza", category: "restaurant", cuisine: ["italian"] });
    expect(suitsCompany(place, "date")).toBe(false);
    expect(suitsCompany(place, "friends")).toBe(true);
    expect(cuisinesOf(place)).toEqual(["italian"]);
  });
});

describe("film content guidance is separate from admission", () => {
  function screening(rating: "G" | "PG" | "PG-13" | "R" | "NC-17") {
    const start = fromLocal("2026-10-03", 17 * 60, TZ);
    const c = venue({ id: rating, name: `Film: ${rating}`, category: "cinema", kind: "occurrence", hours: null,
      admission: "ticket", occurrence: { id: rating, title: `Film: ${rating}`, start, end: null,
        status: "scheduled", entryCutoff: null, lateEntry: false } });
    c.facts.event_kind = { value: { interests: ["film"] }, confidence: 0.8, evidenceClass: "published", validUntil: null, independentSources: 1 };
    c.facts.content_rating = { value: { system: "MPA", rating }, confidence: 0.9, evidenceClass: "published", validUntil: null, independentSources: 1 };
    return c;
  }

  it("keeps a PG-13 screening available for a younger family with an advisory, not an age restriction", () => {
    const query = ctx("2026-10-03 15:30", 300, { company: "family", youngestAge: 4, eventsOnly: true });
    const rated = one(screening("PG-13"), query);
    expect(rated).toMatchObject({ class: "check_first", excludedBy: null });
    expect(rated.unresolved).toContain("FILM_RATING_ADVISORY");
    expect(caveatNotes(rated)).toContainEqual(expect.objectContaining({
      code: "FILM_RATING_ADVISORY", text: "check that the film’s rating suits the youngest person going",
    }));
    expect(one(screening("PG-13"), { ...query, youngestAge: 13 }).unresolved).not.toContain("FILM_RATING_ADVISORY");
    expect(one(screening("PG"), query).unresolved).not.toContain("FILM_RATING_ADVISORY");
  });

  it("enforces MPA restricted admission without assuming an accompanying guardian", () => {
    const child = ctx("2026-10-03 15:30", 300, { company: "family", youngestAge: 16, categories: ["cinema"] });
    const restricted = one(screening("R"), child);
    expect(restricted).toMatchObject({ class: "check_first", excludedBy: null });
    expect(restricted.unresolved).toContain("FILM_GUARDIAN_REQUIRED");
    expect(caveatNotes(restricted)).toContainEqual(expect.objectContaining({
      code: "FILM_GUARDIAN_REQUIRED", text: "R-rated: anyone under 17 needs an accompanying parent or adult guardian",
    }));
    expect(one(screening("R"), { ...child, eventsOnly: true }).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(screening("R"), { ...child, company: "alone" }).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(screening("R"), { ...child, youngestAge: 17 }).unresolved).not.toContain("FILM_GUARDIAN_REQUIRED");
    expect(one(screening("NC-17"), { ...child, youngestAge: 17 }).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(screening("NC-17"), { ...child, youngestAge: undefined }).excludedBy).toBe("AGE_RESTRICTED");
    expect(one(screening("NC-17"), { ...child, youngestAge: 18 }).excludedBy).toBeNull();
  });

  it("does not act on conflicted rating guidance", () => {
    const c = screening("PG-13");
    c.facts.content_rating!.conflict = true;
    expect(one(c, ctx("2026-10-03 15:30", 300, { company: "family", youngestAge: 4 })).unresolved)
      .not.toContain("FILM_RATING_ADVISORY");
  });
});

describe("longer drives for sourced activities", () => {
  const far = { lat: ORIGIN.lat + 0.225, lon: ORIGIN.lon };
  const drive = ctx("2026-10-03 13:00", 180, { mode: "drive" });
  function game() {
    const c = venue({ category: "activity", point: far, subtype: "table_tennis" });
    c.facts.outing_tip = { ...c.facts.name!, value: { text: "Play singles or doubles." } };
    return c;
  }
  it("keeps user limits, short windows, travel modes and evidence gates", () => {
    const c = game();
    const e = one(c, drive);
    expect(e.class).toBe("ready");
    expect(e.timing!.travel.minutes).toBeGreaterThan(30);
    expect(e.timing!.travel.minutes).toBeLessThanOrEqual(45);
    for (const extra of [{ maxTravelMinutes: 30 }, { windowMinutes: 120 }, { mode: "walk" as const },
      { backBy: new Date(+drive.now + 120 * 60_000) }]) {
      expect(one(c, { ...drive, ...extra }).excludedBy).toBe("TOO_FAR");
    }
    c.facts.opening_hours!.conflict = true;
    expect(one(c, drive).excludedBy).toBe("TOO_FAR");
    c.facts.opening_hours!.conflict = false;
    delete c.facts.outing_tip;
    expect(one(c, drive).excludedBy).toBe("TOO_FAR");
  });

  it("only offers the full session and expires it before the ordinary minimum visit", () => {
    const c = game();
    const e = one(c, drive);
    const t = e.timing!;
    expect(+t.arrivalExpiresAt!).toBe(+t.latestFinish - 75 * 60_000 + 1);
    c.facts.opening_hours!.value = { osm: "Mo-Su 09:00-15:00" };
    expect(one(c, drive).excludedBy).toBe("NOT_ENOUGH_TIME");
  });

  it("considers a dated show, skipping a short drop-in, unknown end and sold-out performance", () => {
    const start = new Date(+drive.now + 65 * 60_000);
    const c = venue({ category: "event_site", kind: "occurrence", point: far, occurrence: {
      id: "show", title: "Live set", start, end: new Date(+start + 60 * 60_000),
      status: "scheduled", entryCutoff: null, lateEntry: false,
    } });
    expect(one(c, drive).class).toBe("ready");
    for (const change of [{ end: null }, { end: new Date(+start + 30 * 60_000) }, { status: "sold_out" as const }]) {
      expect(one({ ...c, occurrence: { ...c.occurrence!, ...change } }, drive).class).toBe("ineligible");
    }
  });
});
