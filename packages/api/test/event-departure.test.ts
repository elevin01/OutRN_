import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { recommend, type Candidate, type FactView, type OccurrenceView, type RequestContext } from "@outrn/engine";
import { toItem } from "../src/map/item.js";

const now = new Date("2026-12-18T19:00:00-05:00");
const at = (minutes: number) => new Date(+now + minutes * 60_000);
const origin = { lat: 40.936, lon: -73.878 };
const timezone = "America/New_York";
const published = (value: unknown): FactView => ({ value, confidence: 0.9, evidenceClass: "published", independentSources: 1, validUntil: null });

function event(overrides: Partial<OccurrenceView> = {}, popUp = false): Candidate {
  return {
    kind: "occurrence", id: "gig", venueId: "hall", name: "Friday jazz", category: popUp ? "event_site" : "live_music",
    point: { lat: 40.939, lon: -73.878 }, timezone, boost: 0, excluded: false, hasLandmarkId: false,
    facts: { admission: published({ requirement: popUp ? "walk_in" : "ticket" }) },
    occurrence: { id: "gig", title: "Friday jazz", start: at(40), end: at(160), status: "scheduled", entryCutoff: null, lateEntry: null, ...overrides },
  };
}

// Re-run the same outing on both sides of the advertised boundary. Fix the end of
// the original window so a new search does not grant the party extra free time.
function boundary(c: Candidate, lastArrival: Date, endAt = at(180), from = now) {
  function run(instant: Date) {
    const ctx: RequestContext = { now: instant, origin, timezone, endAt, mode: "walk", eventsOnly: true };
    const policy = { category: c.category, minUsefulMinutes: 0, admissionBufferMinutes: c.category === "event_site" ? 5 : 15,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" };
    const result = recommend([c], ctx, new Map([[c.category, policy]]));
    const item = result.items[0];
    return item && RecommendationItem.parse(toItem(item, ctx));
  }
  const card = run(from)!;
  const trip = Date.parse(card.timing.arriveAt) - Date.parse(card.timing.leaveAt);
  const lastDeparture = +lastArrival - trip;
  const expiry = new Date(lastDeparture + 1);
  expect(card.event!.departureExpiresAt).toBe(expiry.toISOString());
  expect(card.event!.arrivalExpiresAt).toBe(new Date(+lastArrival + 1).toISOString());
  expect(card.departureExpiresAt).toBe(card.event!.departureExpiresAt);
  expect(card.arrivalExpiresAt).toBe(card.event!.arrivalExpiresAt);
  expect(Date.parse(card.event!.arrivalExpiresAt!)).toBeGreaterThan(+expiry);
  expect(run(new Date(lastDeparture))?.event?.departureExpiresAt).toBe(expiry.toISOString());
  if (c.occurrence?.lateEntry && lastArrival <= (c.occurrence.entryCutoff ?? c.occurrence.start)) {
    const refreshed = run(expiry)!;
    expect(refreshed.status).toBe("check_first");
    expect(refreshed.caveats.some((note) => note.code === "LATE_ENTRY_UNCERTAIN")).toBe(true);
  } else {
    expect(run(expiry)).toBeUndefined();
  }
  return card;
}

describe("the last reachable departure for a live event", () => {
  it("subtracts the travel and entry allowance and accepts arrival exactly at the door", () => {
    const show = event({ entryCutoff: at(32) });
    show.facts.entry_rules = published({ leadMinutes: 20 });
    const card = boundary(show, at(32));
    expect(Date.parse(card.timing.arriveAt) - +now).toBe((card.timing.travel.minutes + 20) * 60_000);
    boundary(event(), at(40));
  });
  it("moves a long wait home and keeps both the original trip buffers and the exact expiry", () => {
    for (const entryCutoff of [null, at(135), at(200)]) {
      const show = event({ start: at(180), end: at(300), entryCutoff });
      show.facts.entry_rules = published({ leadMinutes: 20 });
      const card = boundary(show, entryCutoff ?? at(180), at(320));
      const target = at(entryCutoff === null || entryCutoff > at(180) ? 150 : 105);
      expect(card.timing.arriveAt).toBe(target.toISOString());
      expect(Date.parse(card.timing.leaveAt)).toBe(+target - (card.timing.travel.minutes + 20) * 60_000);
      expect(card.plan[0]).toMatchObject({ kind: "leave", at: card.timing.leaveAt });
      expect(card.status).toBe("check_first");
      expect(card.reasons.some(r => r.code === "EVENT_STARTS_SOON")).toBe(false);
    }
  });
  it("allows walk-in pop-ups until a full useful visit no longer fits", () => {
    boundary(event({}, true), at(130));
    boundary(event({}, true), at(60), at(90));
    boundary(event({ lateEntry: false }, true), at(40));
    boundary(event({ entryCutoff: at(50) }, true), at(50));
  });
  it("does not send a walk-in visitor to a meeting point after a group has left", () => {
    const hike = "Hiking Club Series: John Muir Trail";
    for (const title of [hike, "Ranger-led Hike", "Bird Walk", "Guided Nature Walk", "History Walking Tour"]) {
      boundary(event({ title }, true), at(40));
    }
    boundary(event({ title: hike, entryCutoff: at(35) }, true), at(35));
    boundary(event({ title: hike, lateEntry: true }, true), at(130));
    for (const title of ["Self-guided Walking Tour", "Hiking Gear Swap", "Walk-in Clinic"]) {
      boundary(event({ title }, true), at(130));
    }
    const trail = event({ title: "Bird Walk" }, true);
    trail.facts.event_kind = published({ interests: ["outdoors"], selfPaced: true });
    boundary(trail, at(130));
  });
  it("keeps source-permitted late entry and uses the estimated end if necessary", () => {
    const show = event({ lateEntry: true });
    show.facts.admission = published({ requirement: "walk_in" });
    show.facts.price = published({ currency: "USD", free: true });
    const card = boundary(show, at(40));
    expect(card.status).toBe("ready");
    expect(card.event?.dropIn).toBeUndefined();
    boundary(event({ lateEntry: true, entryCutoff: at(32) }), at(32));
    boundary(show, at(115), at(180), at(41));
    boundary(event({ lateEntry: true, end: null }), at(115), at(180), at(41));
  });
});
