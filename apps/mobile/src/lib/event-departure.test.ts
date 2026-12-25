import type { RecommendationItem } from "@outrn/contracts";
import { places, scenarios } from "@outrn/contracts/fixtures";
import { describe, expect, it } from "vitest";
import { createApi } from "./api";
import { happeningSoon } from "./happening";
import { arrivalExpiresAt, departureExpiresAt, isDepartureDeferred, outingStatus } from "./outing";

const sample = scenarios.find((s) => s.id === "events")!.pages[0]!;
const show = sample.items.find((i) => i.kind === "event")!;
const start = Date.parse("2026-10-03T23:00:00Z"); // 7pm local
const at = (minutes: number) => start + minutes * 60_000;
const iso = (minutes: number) => new Date(at(minutes)).toISOString();
const venue = {
  ...places[show.placeId]!, asOf: iso(0),
  hoursNow: { state: "open" as const, closesAt: iso(210), opensAt: null, summary: "Open" },
};
const event = {
  startsAt: iso(10), entryCutoffAt: iso(10), endsAt: iso(100), lateEntry: false,
};
const item: RecommendationItem = {
  ...show,
  event,
  status: "ready",
  callToAction: "go",
  caveats: [],
  timing: {
    ...show.timing,
    leaveAt: iso(0), arriveAt: iso(8), finishBy: iso(100),
    travel: { ...show.timing.travel, minutes: 8 },
  },
};
const response = {
  ...sample, asOf: iso(0), generatedAt: iso(0), expiresAt: iso(20), items: [item],
};
const deadline = (i: RecommendationItem) => departureExpiresAt(response.expiresAt, i);

describe("the event's last reachable departure", () => {
  it("keeps a future event off Go Now even when an older plan says to leave immediately", () => {
    const gallery = { ...item, event: { ...event, startsAt: iso(99), entryCutoffAt: null, endsAt: iso(399) },
      timing: { ...item.timing, arriveAt: iso(17), finishBy: iso(180) } };
    const status = outingStatus(gallery, response, venue);
    expect(status).toBe("Leave later");
    expect(isDepartureDeferred(status)).toBe(true);
    const later = { ...gallery, timing: { ...gallery.timing, leaveAt: iso(60), arriveAt: iso(77) } };
    expect(isDepartureDeferred(outingStatus(later, response, venue))).toBe(true);
    expect(outingStatus({ ...gallery, callToAction: "book" }, response, venue)).toBe("Book first");
    expect(outingStatus({ ...gallery, event: { ...gallery.event, entryCutoffAt: iso(20) } }, response, venue)).toBe("Ready now");
  });
  it("uses the exact server cutoff through the mobile HTTP client", async () => {
    const issued = {
      ...item, event: { ...event, departureExpiresAt: iso(1), arrivalExpiresAt: iso(9) },
    };
    const api = createApi("https://api.example", async () =>
      new Response(JSON.stringify({ ...response, items: [issued] })),
    );
    const page = await api.recommend({ areaId: "les", windowMinutes: 120 });
    const card = page.items[0]!;
    expect(deadline(card)).toBe(at(1));
    expect(arrivalExpiresAt(page.expiresAt, card)).toBe(at(9));
    expect(outingStatus(card, page, venue, at(1) - 1)).toBe("Ready now");
    expect(outingStatus(card, page, venue, at(1))).toBeUndefined();
    expect(happeningSoon(page, at(1))).toBeNull();
    expect(happeningSoon(page, at(1) - 1)).toBe(card);
  });

  it("allows a traveler who already left at 7 to check in at 7:08 until last entry", () => {
    const started = {
      ...item,
      event: {
        ...event,
        departureExpiresAt: new Date(at(2) + 1).toISOString(),
        arrivalExpiresAt: new Date(at(10) + 1).toISOString(),
      },
    };
    // New and old responses agree. The eight-minute journey has already been made.
    for (const card of [started, item]) {
      expect(outingStatus(card, response, venue, at(8))).toBeUndefined();
      expect(deadline(card)).toBe(at(2) + 1);
      expect(arrivalExpiresAt(response.expiresAt, card)).toBe(at(10) + 1);
      expect(arrivalExpiresAt(iso(9), card)).toBe(at(9));
    }
    expect(arrivalExpiresAt(iso(20), { ...item, kind: "venue", event: null })).toBe(at(20));
  });

  it("keeps an explicit past plan visible without authorizing a new departure", () => {
    const pinned = {
      ...response, generatedAt: iso(12), expiresAt: iso(32),
      request: { ...response.request, atIsExplicit: true },
    };
    expect(outingStatus(item, pinned, venue, at(12))).toBe("Planned");
    expect(departureExpiresAt(pinned.expiresAt, item)).toBeLessThan(at(12));
    expect(outingStatus(item, pinned, venue, at(32))).toBeUndefined();
    expect(happeningSoon(pinned, at(12))).toBeNull();
  });

  it("follows an approved late arrival across categories and retains admission checks", () => {
    const flexible = {
      ...item,
      status: "check_first" as const,
      callToAction: "book" as const,
      event: {
        ...event, entryCutoffAt: null, lateEntry: null, departureExpiresAt: iso(17),
      },
    };
    expect(outingStatus(flexible, response, venue, at(12))).toBe("Book first");
    expect(happeningSoon({ ...response, items: [flexible] }, at(12))).toBe(flexible);
    expect(outingStatus(flexible, response, venue, at(17))).toBeUndefined();
    expect(deadline({
      ...flexible, event: { ...flexible.event, departureExpiresAt: iso(45) },
    })).toBe(at(20));
  });

  it("retires the nudge and ready label during an otherwise valid search", () => {
    expect(happeningSoon(response, at(2))).toBe(item);
    expect(outingStatus(item, response, venue, at(2))).toBe("Ready now");
    for (const now of [at(2) + 1, at(12)]) {
      expect(happeningSoon(response, now)).toBeNull();
      expect(outingStatus(item, response, venue, now)).toBeUndefined();
    }
    const later = { ...item, id: "later", event: { ...event, startsAt: iso(60), entryCutoffAt: null } };
    expect(happeningSoon({ ...response, items: [item, later] }, at(12))).toBe(later);
  });

  it("keeps the admission buffer even when the travel chip is shorter", () => {
    const timing = { ...item.timing, travel: { ...item.timing.travel, minutes: 3 } };
    expect(deadline({ ...item, timing })).toBe(at(2) + 1);
    expect(deadline({ ...item, event: { ...event, entryCutoffAt: iso(15) } })).toBe(at(7) + 1);
  });

  it("honors the original on-time arrival in older responses without a late-entry rule", () => {
    const unlisted = { ...event, entryCutoffAt: null, lateEntry: null };
    expect(deadline({ ...item, event: unlisted })).toBe(at(2) + 1);
    expect(deadline({ ...item, event: unlisted, callToAction: "book" })).toBe(at(2) + 1);
    expect(deadline({ ...item, event: { ...unlisted, lateEntry: false } })).toBe(at(2) + 1);
  });

  it("honors server-approved late arrivals until the end, finish or snapshot deadline", () => {
    const late = { ...event, lateEntry: true };
    expect(deadline({ ...item, event: late })).toBe(at(20));
    const minimum = item.timing.visit.minMinutes;
    expect(deadline({ ...item, event: { ...late, endsAt: iso(22 + minimum) } })).toBe(at(14) + 1);
    expect(deadline({
      ...item, event: late, timing: { ...item.timing, finishBy: iso(25 + minimum) },
    })).toBe(at(17) + 1);
    const check = { ...item, event: late, callToAction: "check" as const };
    expect(outingStatus(check, response, venue, at(12))).toBe("Check first");
  });

  it("honors the posted drop-in cutoff even without exact server expiry timestamps", () => {
    const dropIn = { ...item, event: { ...event, dropIn: true, lateEntry: true, entryCutoffAt: iso(15) } };
    expect(deadline(dropIn)).toBe(at(7) + 1);
    expect(arrivalExpiresAt(response.expiresAt, dropIn)).toBe(at(15) + 1);
  });

  it("retires a walk-in when the minimum visit no longer fits after travel", () => {
    const popup: RecommendationItem = {
      ...item,
      category: { id: "event_site", label: "Happening" },
      event: { startsAt: iso(-90), endsAt: iso(35), entryCutoffAt: null, lateEntry: null },
      timing: {
        ...item.timing,
        arriveAt: iso(5),
        travel: { ...item.timing.travel, minutes: 5 },
        visit: { ...item.timing.visit, minMinutes: 30 },
      },
    };
    expect(deadline(popup)).toBe(start + 1);
    expect(arrivalExpiresAt(response.expiresAt, popup)).toBe(at(5) + 1);
    expect(happeningSoon({ ...response, items: [popup] }, start)).toBe(popup);
    expect(happeningSoon({ ...response, items: [popup] }, at(1))).toBeNull();
  });

  it("leaves planned searches, venue cards and the frozen demo clock intact", () => {
    const future = {
      ...item,
      event: {
        ...event, startsAt: iso(70), entryCutoffAt: iso(70),
        endsAt: iso(160), departureExpiresAt: iso(62),
      },
      timing: { ...item.timing, leaveAt: iso(60), arriveAt: iso(68), finishBy: iso(160) },
    };
    const planned = { ...response, asOf: iso(60), request: { ...response.request, atIsExplicit: true } };
    expect(outingStatus(future, planned, venue, at(1))).toBe("Planned");
    expect(outingStatus(future, planned, venue)).toBe("Planned");
    expect(outingStatus(future, planned, venue, at(20))).toBeUndefined();
    expect(deadline(future)).toBe(at(20));
    expect(deadline({ ...item, kind: "venue", event: null })).toBe(at(20));
    const demo = { ...item, event: { ...event, departureExpiresAt: iso(1) } };
    expect(outingStatus(demo, response, venue)).toBe("Ready now");
    expect(happeningSoon({ ...response, items: [demo] }, Date.parse(response.asOf))).toBe(demo);
  });
});
