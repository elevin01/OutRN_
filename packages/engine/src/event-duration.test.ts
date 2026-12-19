import { describe, expect, it } from "vitest";
import { fromLocal } from "@outrn/core";
import { evaluateAll, recommend } from "./recommend.js";
import type { Candidate, CategoryPolicy, FactView, RequestContext } from "./types.js";

const timezone = "America/New_York";
const at = (hour: number, minute = 0) => fromLocal("2026-12-18", hour * 60 + minute, timezone);
const point = { lat: 40.94, lon: -73.83 };
const published = (value: unknown): FactView => ({
  value, evidenceClass: "published", confidence: 0.9, validUntil: null, independentSources: 1,
});
const policies = new Map<string, CategoryPolicy>([
  ["museum", 80], ["restaurant", 60], ["activity", 60], ["live_music", 0], ["event_site", 0],
].map(([category, min]) => [category as string, {
  category: category as string, minUsefulMinutes: min as number, admissionBufferMinutes: 5,
  kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "culture",
}]));
const context: RequestContext = { origin: point, now: at(18), windowMinutes: 180, mode: "walk", timezone };

function session(category: Candidate["category"], duration: number | null): Candidate {
  return {
    kind: "occurrence", id: "session", venueId: "host", name: "Short session", category, timezone, point,
    boost: 0, excluded: false, hasLandmarkId: false,
    facts: { admission: published({ requirement: "walk_in" }), price: published({ currency: "USD", free: true }) },
    occurrence: {
      id: "session", title: "Short session", start: at(18, 30),
      end: duration === null ? null : at(18, 30 + duration),
      entryCutoff: null, lateEntry: null, status: "scheduled",
    },
  };
}
const evaluate = (c: Candidate, over: Partial<RequestContext> = {}) => evaluateAll([c], { ...context, ...over }, policies)[0]!;

describe("the useful duration of a published short event", () => {
  it.each([
    ["museum", 45], ["restaurant", 30], ["activity", 45], ["live_music", 15],
  ] as const)("offers a complete %s session lasting %i minutes without demanding a longer venue visit", (category, duration) => {
    const c = session(category, duration);
    const e = evaluate(c);
    expect(e).toMatchObject({ class: "ready", excludedBy: null, timing: {
      usefulMinutes: duration, minUsefulMinutes: duration,
      visit: { style: "event", typicalMinutes: duration, minMinutes: duration, isEstimate: false },
    } });
    expect(recommend([c], context, policies).items.map((item) => item.candidate.id)).toEqual([c.id]);
  });

  it("requires on-time arrival at a fixed walk-in skating session", () => {
    const c = session("event_site", 50);
    c.name = c.occurrence!.title = "Skate on Cross County’s pop-up synthetic rink";
    c.occurrence!.lateEntry = false;
    expect(evaluate(c).class).toBe("ready");
    expect(evaluate(c, { now: at(18, 35) }).excludedBy).toBe("EVENT_STARTED");
    // Walk-in fairs without a fixed entry policy retain their existing behavior.
    c.occurrence!.lateEntry = null;
    expect(evaluate(c, { now: at(18, 35) }).class).toBe("ready");
  });

  it("retains the normal minimum for a longer event and the estimates for an unpublished end", () => {
    expect(evaluate(session("museum", 120))).toMatchObject({ class: "ready", timing: { minUsefulMinutes: 80 } });
    expect(evaluate(session("live_music", 120))).toMatchObject({ class: "ready", timing: { minUsefulMinutes: 45 } });
    expect(evaluate(session("museum", null))).toMatchObject({
      class: "check_first", unresolved: ["HOURS_APPROXIMATE"], timing: { minUsefulMinutes: 80 },
    });
    const guessed = session("museum", null);
    guessed.facts.outing_tip = published({ text: "Try the workshop", typical: 45 });
    expect(evaluate(guessed).excludedBy).toBe("NOT_ENOUGH_TIME");
  });

  it.each([0, -15, 0.5, NaN])("does not make a %s-minute listing actionable by shrinking the minimum", (duration) => {
    const c = session("live_music", 15);
    c.occurrence!.end = new Date(+c.occurrence!.start + duration * 60_000);
    expect(evaluate(c)).toMatchObject({ class: "ineligible", excludedBy: "NOT_ENOUGH_TIME" });
  });

  it("does not round a published duration up beyond the time the event actually lasts", () => {
    const c = session("museum", 45);
    c.occurrence!.end = new Date(+c.occurrence!.end! + 30_000);
    c.occurrence!.lateEntry = true;
    const e = evaluate(c);
    expect(e).toMatchObject({ class: "ready", timing: { minUsefulMinutes: 45 } });
    const cutoff = e.timing!.departureExpiresAt!;
    expect(evaluate(c, { now: new Date(+cutoff - 1) }).class).toBe("ready");
    // Late entry alone cannot replace a missing portion of this short session.
    expect(evaluate(c, { now: cutoff }).excludedBy).toBe("NOT_ENOUGH_TIME");
  });

  it("keeps the ticket check, earlier entry cutoff and exact last departure", () => {
    const c = session("activity", 45);
    c.facts.admission = published({ requirement: "ticket" });
    c.occurrence!.entryCutoff = at(18, 20);
    const e = evaluate(c);
    expect(e).toMatchObject({ class: "check_first", cta: "book", unresolved: ["ADMISSION_UNCONFIRMED"] });
    const cutoff = e.timing!.departureExpiresAt!;
    expect(evaluate(c, { now: new Date(+cutoff - 1) }).class).toBe("check_first");
    expect(evaluate(c, { now: cutoff }).excludedBy).toBe("EVENT_STARTED");
  });

  it("requires time for the session and the trip back, and does not borrow the flexible grace period", () => {
    const c = session("activity", 45);
    const long = evaluate(c, { backBy: at(20) });
    const backMinutes = long.timing!.returnTravel!.minutes + 5;
    const exact = new Date(+c.occurrence!.end! + backMinutes * 60_000);
    expect(evaluate(c, { backBy: exact }).class).toBe("ready");
    expect(evaluate(c, { backBy: new Date(+exact - 1) }).excludedBy).toBe("EVENT_ENDS_AFTER_DEADLINE");
    expect(evaluate(c, { endAt: at(19) }).excludedBy).toBe("NOT_ENOUGH_TIME");
  });

  it("still rejects unavailable, closed and age-restricted sessions", () => {
    for (const status of ["cancelled", "sold_out"] as const) {
      const c = session("activity", 45);
      c.occurrence!.status = status;
      expect(evaluate(c).excludedBy).toBe(status === "cancelled" ? "EVENT_CANCELLED" : "EVENT_SOLD_OUT");
    }
    const closed = session("museum", 45);
    closed.facts.business_status = published({ status: "closed_temporarily" });
    expect(evaluate(closed).excludedBy).toBe("CLOSED_TEMPORARILY");
    const closing = session("museum", 45);
    closing.facts.scheduled_closure = published({ at: at(19).toISOString() });
    expect(evaluate(closing).excludedBy).toBe("CLOSED_PERMANENTLY");
    const adult = session("activity", 45);
    adult.facts.age_limit = published({ minAge: 18 });
    expect(evaluate(adult, { company: "family", youngestAge: 12 }).excludedBy).toBe("AGE_RESTRICTED");
  });
});
