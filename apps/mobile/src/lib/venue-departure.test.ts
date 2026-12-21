import type { RecommendationItem } from "@outrn/contracts";
import { places, scenarios } from "@outrn/contracts/fixtures";
import { describe, expect, it, vi } from "vitest";
import { createApi } from "./api";
import { arrivalExpiresAt, departureExpiresAt, outingStatus } from "./outing";
import { savedMatchCurrent, savedTile } from "./saved-now";

const sample = scenarios.find((s) => s.id === "afternoon")!.pages[0]!;
const original = sample.items[0]!;
const start = Date.parse("2026-12-15T23:00:00Z");
const at = (minutes: number) => start + minutes * 60_000;
const iso = (minutes: number) => new Date(at(minutes)).toISOString();
const item: RecommendationItem = {
  ...original,
  kind: "venue", event: null, status: "ready", callToAction: "go", reasons: [],
  // A five-minute trip and a 15-minute visit barely fit before closing.
  departureExpiresAt: new Date(start + 1).toISOString(),
  arrivalExpiresAt: new Date(at(5) + 1).toISOString(),
  timing: {
    ...original.timing,
    leaveAt: iso(0), arriveAt: iso(5), finishBy: iso(20), closesAt: iso(20),
    travel: { ...original.timing.travel, minutes: 5 },
    visit: { ...original.timing.visit, minMinutes: 15 },
  },
};
const response = {
  ...sample, asOf: iso(0), generatedAt: iso(0), expiresAt: iso(20), items: [item],
  request: { ...sample.request, atIsExplicit: false },
};
const place = {
  ...places[item.placeId]!, asOf: iso(0),
  hoursNow: { state: "open" as const, closesAt: iso(20), opensAt: null, summary: "Open" },
};

describe("a venue that opens during the trip", () => {
  // The trip takes 26 minutes. The extra five minutes are an entry buffer.
  const drive = {
    ...item, departureExpiresAt: iso(18),
    timing: { ...item.timing, arriveAt: iso(31), closesAt: iso(90), finishBy: iso(75),
      travel: { ...item.timing.travel, minutes: 26 } },
  };
  const closed = {
    ...place, hoursNow: { state: "closed" as const, opensAt: iso(15), closesAt: null, summary: "Closed" },
  };

  it("allows travel up to the opening, preserving admission checks and explicit plans", () => {
    expect(outingStatus(drive, response, closed, at(0))).toBe("Ready now");
    expect(savedTile({ item: drive, response }, closed, false, at(0), false).status).toBe("Ready now");
    expect(outingStatus({ ...drive, callToAction: "check" }, response, closed)).toBe("Check first");
    expect(outingStatus({ ...drive, callToAction: "book" }, response, closed)).toBe("Book first");
    const pinned = { ...response, request: { ...response.request, atIsExplicit: true } };
    expect(outingStatus(drive, pinned, closed)).toBe("Planned");
    for (const [minutes, expected] of [[26, "Ready now"], [27, "Closed now"]] as const) {
      const hoursNow = { ...closed.hoursNow, opensAt: iso(minutes) };
      expect(outingStatus(drive, response, { ...closed, hoursNow })).toBe(expected);
    }
    const shortTrip = { ...drive, timing: { ...drive.timing, arriveAt: iso(14) } };
    expect(outingStatus(shortTrip, response, closed)).toBe("Closed now");
  });

  it("uses travel alone for a delayed opening, then needs a fresh check at the door", () => {
    const wait = { code: "WAIT_FOR_OPENING", required: false, text: "Opens later", params: {} };
    const booth = {
      ...drive, reasons: [wait],
      timing: { ...drive.timing, leaveAt: iso(1), arriveAt: iso(9),
        travel: { ...drive.timing.travel, minutes: 3 } },
    };
    const detail = { ...closed, asOf: iso(1), hoursNow: { ...closed.hoursNow, opensAt: iso(9) } };
    expect(outingStatus(booth, response, detail, at(1))).toBe("Closed now");
    expect(outingStatus(booth, response, detail, at(6))).toBe("Ready now");
    expect(outingStatus(booth, response, detail, at(9))).toBe("Closed now");
    const refreshed = { ...place, asOf: iso(9), hoursNow: { ...place.hoursNow, closesAt: iso(90) } };
    expect(outingStatus(booth, response, refreshed, at(9), at(9))).toBe("Ready now");
    const unknown = { ...refreshed, hoursNow: { ...refreshed.hoursNow, state: "unknown" as const } };
    expect(outingStatus(drive, response, unknown, at(15), at(15))).toBeUndefined();
  });

  it("does not rely on missing, estimated, stale or conflicting opening hours", () => {
    const hours = closed.facts.find((f) => f.attribute === "opening_hours")!;
    expect(outingStatus(drive, response, { ...closed, facts: [] })).toBe("Closed now");
    for (const change of [{ conflict: true }, { dueForRecheck: true }, { evidence: "estimate" as const }]) {
      const facts = [{ ...hours, provenance: { ...hours.provenance, ...change } }];
      expect(outingStatus(drive, response, { ...closed, facts })).toBe("Closed now");
    }
  });

  it("requires fresh, exact hours, a valid departure and room for the visit", () => {
    expect(outingStatus(drive, response, undefined)).toBeUndefined();
    expect(outingStatus(drive, response, { ...closed, asOf: iso(-1) })).toBe("Closed now");
    expect(outingStatus(drive, response, { ...closed, status: "closed_temporarily" })).toBe("Closed");
    expect(outingStatus(drive, response, { ...closed, hoursNow: { ...closed.hoursNow, opensAt: null } })).toBe("Closed now");
    expect(outingStatus(drive, response, closed, at(15))).toBe("Closed now");
    expect(outingStatus(drive, response, closed, at(18))).toBeUndefined();
    const { departureExpiresAt: _deadline, ...legacy } = drive;
    expect(outingStatus(legacy, response, closed)).toBe("Closed now");
    for (const closesAt of [null, iso(45)]) {
      const timing = { ...drive.timing, closesAt };
      expect(outingStatus({ ...drive, timing }, response, closed)).toBe("Closed now");
    }
    const later = { ...drive, timing: { ...drive.timing, leaveAt: iso(1) } };
    expect(outingStatus(later, response, closed)).toBe("Leave later");
    const wait = { code: "WAIT_FOR_OPENING", required: false, text: "Opens later", params: {} };
    expect(outingStatus({ ...drive, reasons: [wait] }, response, closed)).toBe("Leave later");
  });
});

describe("a venue's last usable departure", () => {
  const delayed = {
    ...item, departureExpiresAt: iso(20), arrivalExpiresAt: iso(20),
    timing: { ...item.timing, leaveAt: iso(1), arriveAt: iso(9), finishBy: iso(60), closesAt: iso(60),
      travel: { ...item.timing.travel, minutes: 8 } },
  };
  const open = { ...place, asOf: iso(1), hoursNow: { ...place.hoursNow, closesAt: iso(60) } };

  it("requires hours checked at departure or later and time for the trip and visit", () => {
    const prior = { ...open, asOf: iso(0.5) };
    const short = { ...open, hoursNow: { ...open.hoursNow, closesAt: iso(3) } };
    const exact = { ...open, hoursNow: { ...open.hoursNow, closesAt: iso(24) } };
    const match = { item: delayed, response };
    for (const detail of [short, prior]) {
      expect(outingStatus(delayed, response, detail, at(1))).toBeUndefined();
      expect(savedTile(match, detail, false, at(1), false).status).toBeUndefined();
    }
    // Leave at +1, arrive at +9, stay 15 minutes. One millisecond later no longer fits.
    expect(outingStatus(delayed, response, exact, at(1))).toBe("Ready now");
    expect(savedTile(match, exact, false, at(1), false).status).toBe("Ready now");
    expect(outingStatus(delayed, response, exact, at(1) + 1)).toBeUndefined();
    expect(savedTile(match, exact, false, at(1) + 1, false).status).toBeUndefined();
  });

  it("rechecks a scheduled departure against live hours until the plan expires", () => {
    const wait = { code: "WAIT_FOR_OPENING", required: false, text: "Opens later", params: {} };
    const closed = { ...open, hoursNow: { ...open.hoursNow, state: "closed" as const } };
    const unknown = { ...open, hoursNow: { ...open.hoursNow, state: "unknown" as const } };
    const pinned = { ...response, request: { ...response.request, atIsExplicit: true } };
    for (const venue of [delayed, { ...delayed, reasons: [wait] }]) {
      expect(outingStatus(venue, response, open, at(1) - 1)).toBe("Leave later");
      expect(outingStatus(venue, response, open, at(1))).toBe("Ready now");
      expect(outingStatus(venue, response, undefined, at(1))).toBeUndefined();
      expect(outingStatus(venue, response, unknown, at(1))).toBeUndefined();
      const stale = { ...open, hoursNow: { ...open.hoursNow, closesAt: iso(1) } };
      expect(outingStatus(venue, response, stale, at(1))).toBeUndefined();
      expect(outingStatus(venue, response, closed, at(1))).toBe("Closed now");
      expect(outingStatus(venue, response, open, at(20))).toBeUndefined();
      expect(outingStatus(venue, pinned, open, at(1))).toBe("Planned");
      expect(outingStatus({ ...venue, callToAction: "book" }, response, open, at(1))).toBe("Book first");
      expect(savedTile({ item: venue, response }, open, false, at(1), false).status).toBe("Ready now");
    }
    // A warning without a distinct departure does not tell us when to leave.
    const ambiguous = { ...delayed, timing: { ...delayed.timing, leaveAt: iso(0) }, reasons: [wait] };
    expect(outingStatus(ambiguous, response, open, at(1))).toBe("Leave later");
  });

  it("keeps server limits through HTTP and removes Go Now after the last feasible departure", async () => {
    const client = createApi("https://api.example", async () =>
      new Response(JSON.stringify(response)),
    );
    const page = await client.recommend({ areaId: "les", windowMinutes: 60 });
    const venue = page.items[0]!;
    expect(venue.departureExpiresAt).toBe(item.departureExpiresAt);
    expect(outingStatus(venue, page, place, at(0))).toBe("Ready now");
    expect(outingStatus(venue, page, place, at(0) + 1)).toBeUndefined();
    // The snapshot is still valid at 6:15, but leaving then reaches closing time.
    expect(outingStatus(venue, page, place, at(15))).toBeUndefined();
  });

  it("lets an outing already underway mark arrival without authorizing another journey", () => {
    expect(departureExpiresAt(response.expiresAt, item)).toBe(at(0) + 1);
    expect(arrivalExpiresAt(response.expiresAt, item)).toBe(at(5) + 1);
    expect(at(5)).toBeLessThan(arrivalExpiresAt(response.expiresAt, item));
    expect(at(5) + 1).toBe(arrivalExpiresAt(response.expiresAt, item));
  });

  it("removes expired venue matches from Fits now even with freshly fetched open hours", () => {
    const match = { item, response };
    expect(savedMatchCurrent(match, at(0))).toBe(true);
    expect(savedTile(match, place, false, at(0), false).status).toBe("Ready now");
    const fresh = { ...place, asOf: iso(15) };
    expect(savedMatchCurrent(match, at(15))).toBe(false);
    expect(savedTile(match, fresh, false, at(15), false).status).toBeUndefined();
    expect(savedMatchCurrent(match, at(15), true)).toBe(true);
    expect(savedMatchCurrent(undefined, at(0))).toBe(false);
    const clock = vi.spyOn(Date, "now").mockReturnValue(at(15));
    try {
      // A tap must check the actual time even if the rendered tile is older.
      expect(savedMatchCurrent(match)).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  it("caps every issued deadline by the search expiry and honors the stricter event alias", () => {
    const later = { ...item, departureExpiresAt: iso(30), arrivalExpiresAt: iso(40) };
    expect(departureExpiresAt(response.expiresAt, later)).toBe(at(20));
    expect(arrivalExpiresAt(response.expiresAt, later)).toBe(at(20));
    const event = {
      ...later, kind: "event" as const,
      event: {
        startsAt: iso(10), endsAt: iso(90), entryCutoffAt: null, lateEntry: false,
        departureExpiresAt: iso(2), arrivalExpiresAt: iso(7),
      },
    };
    expect(departureExpiresAt(response.expiresAt, event)).toBe(at(2));
    expect(arrivalExpiresAt(response.expiresAt, event)).toBe(at(7));
    expect(departureExpiresAt(response.expiresAt, { ...event, departureExpiresAt: iso(1) })).toBe(at(1));
  });

  it("keeps legacy venues usable and explicit plans visible without enabling Go Now", () => {
    const { departureExpiresAt: _departure, arrivalExpiresAt: _arrival, ...legacy } = item;
    expect(departureExpiresAt(response.expiresAt, legacy)).toBe(at(20));
    expect(arrivalExpiresAt(response.expiresAt, legacy)).toBe(at(20));
    const pinned = { ...response, request: { ...response.request, atIsExplicit: true } };
    expect(outingStatus(item, pinned, place, at(15))).toBe("Planned");
    expect(outingStatus(item, pinned, place, at(20))).toBeUndefined();
  });

  it("fails closed for malformed issued limits", () => {
    expect(departureExpiresAt(response.expiresAt, { ...item, departureExpiresAt: "invalid" })).toBe(0);
    expect(arrivalExpiresAt(response.expiresAt, { ...item, arrivalExpiresAt: "invalid" })).toBe(0);
  });
});
