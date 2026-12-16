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
function boundary(c: Candidate, lastArrival: Date, endAt = at(180)) {
  function run(instant: Date) {
    const ctx: RequestContext = { now: instant, origin, timezone, endAt, mode: "walk", eventsOnly: true };
    const policy = { category: c.category, minUsefulMinutes: 0, admissionBufferMinutes: c.category === "event_site" ? 5 : 15,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" };
    const result = recommend([c], ctx, new Map([[c.category, policy]]));
    const item = result.items[0];
    return item && RecommendationItem.parse(toItem(item, ctx));
  }
  const card = run(now)!;
  const trip = Date.parse(card.timing.arriveAt) - +now;
  const lastDeparture = +lastArrival - trip;
  const expiry = new Date(lastDeparture + 1);
  expect(card.event!.departureExpiresAt).toBe(expiry.toISOString());
  expect(run(new Date(lastDeparture))?.event?.departureExpiresAt).toBe(expiry.toISOString());
  expect(run(expiry)).toBeUndefined();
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
  it("allows walk-in pop-ups until a full useful visit no longer fits", () => {
    boundary(event({}, true), at(130));
    boundary(event({}, true), at(60), at(90));
    boundary(event({ lateEntry: false }, true), at(40));
    boundary(event({ entryCutoff: at(50) }, true), at(50));
  });
  it("keeps source-permitted late entry and uses the estimated end if necessary", () => {
    boundary(event({ lateEntry: true }), at(115));
    boundary(event({ lateEntry: true, end: null }), at(115));
  });
});
