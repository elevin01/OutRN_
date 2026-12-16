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

describe("a venue's last usable departure", () => {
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
