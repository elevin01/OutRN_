import { describe, expect, it } from "vitest";
import { RecommendationRequest } from "@outrn/contracts";
import { scenarios } from "@outrn/contracts/fixtures";
import { longerWindow, skipForSearch, allPicksSeen, createRecentPicks, deckSelection, twoHourAlternative, walkingAlternative } from "./recent-picks";

const plan = { areaId: "bronxville", windowMinutes: 120 };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("recent Now cards", () => {
  it("sends only viewed item IDs on refresh and keeps the editable plan and cursor clean", () => {
    const recent = createRecentPicks();
    expect(recent.prepare(plan).request).toEqual(plan);
    recent.record(id(1));
    const cursor = { cursor: "next-page" };
    expect(recent.prepare(cursor)).toEqual({ request: cursor, query: undefined });
    recent.record(id(4));
    const { request, query } = recent.prepare(plan);
    expect(request).toEqual({ ...plan, seenIds: [id(1), id(4)] });
    expect(query).toEqual(plan);
    expect(RecommendationRequest.safeParse(request).success).toBe(true);
  });

  it("refreshes the events deck independently of the mixed search", () => {
    const recent = createRecentPicks();
    recent.prepare(plan);
    recent.record(id(1));
    const events = { ...plan, eventsOnly: true };
    expect(recent.prepare({ ...events, seenIds: [id(1)] }).request).toEqual(events);
    recent.record(id(2));
    expect(recent.prepare(events)).toEqual({
      request: { ...events, seenIds: [id(2)] },
      query: events,
    });
    expect(recent.prepare(plan).request).toEqual(plan);
  });

  it("never restores stale seen IDs from a restart or treats a dismissal as a soft hint", () => {
    const recent = createRecentPicks();
    recent.prepare(plan);
    recent.record(id(1));
    recent.record(id(2));
    recent.record("opaque-id");
    recent.record("11111111-1111-1111-1111-111111111111");
    const restart = { ...plan, dismissedIds: [id(1)], seenIds: [id(3)] };
    const { request, query } = recent.prepare(restart);
    expect(query).toEqual({ ...plan, dismissedIds: [id(1)] });
    expect(request).toEqual({ ...query, seenIds: [id(2)] });
    expect(RecommendationRequest.safeParse(request).success).toBe(true);
  });

  it("remembers the most recent view once, with a per-card cutoff and no cross-session history", () => {
    const recent = createRecentPicks();
    recent.prepare(plan, 0);
    recent.record(id(1), 0);
    recent.record(id(2), 10);
    recent.record(id(1), 20);
    const later = 20 * 60_000;
    expect(recent.prepare(plan, later + 10).request).toEqual({ ...plan, seenIds: [id(1)] });
    expect(recent.prepare(plan, later + 20).request).toEqual(plan);
    recent.record(id(3), later + 30);
    expect(createRecentPicks().prepare(plan, later + 31).request).toEqual(plan);
  });

  it("bounds each refresh to the 12 most recently viewed distinct options", () => {
    const recent = createRecentPicks();
    recent.prepare(plan);
    for (let i = 1; i <= 12; i++) recent.record(id(i));
    recent.record(id(1));
    recent.record(id(13));
    expect(recent.prepare(plan).request).toEqual({
      ...plan,
      seenIds: [...Array.from({ length: 10 }, (_, i) => id(i + 3)), id(1), id(13)],
    });
  });

  it("ignores filter order and passive learning, but clears after explicit interest edits", () => {
    const recent = createRecentPicks();
    recent.prepare({ ...plan, categories: ["bar", "cafe"] });
    recent.record(id(1));
    const next = { ...plan, categories: ["cafe", "bar"], taste: [{ interest: "cafes", weight: 0.2 }] };
    expect(recent.prepare(next).request).toEqual({ ...next, seenIds: [id(1)] });
    recent.clear();
    expect(recent.prepare(next).request).toEqual(next);
  });

  it("starts fresh when the area, origin, timing, travel, company, budget or filters change", () => {
    for (const change of [
      { areaId: "les" }, { origin: { lat: 40.94, lon: -73.85 } }, { windowMinutes: 90 },
      { at: "2026-12-25T20:00:00Z" }, { backBy: "2026-12-25T22:00:00Z" },
      { travelMode: "walk" }, { company: "date" }, { youngestAge: 7 },
      { mood: "active" }, { budget: { kind: "free" } }, { visitStyle: "takeout" },
      { categories: ["bar"] }, { cuisines: ["thai"] }, { features: ["wifi"] }, { diets: ["vegan"] },
    ] satisfies Partial<RecommendationRequest>[]) {
      const recent = createRecentPicks();
      recent.prepare(plan);
      recent.record(id(1));
      const next = { ...plan, ...change };
      expect(recent.prepare(next).request).toEqual(next);
      expect(recent.prepare(plan).request).toEqual(plan);
    }
  });
});

describe("a refresh that returns the same options", () => {
  const seen = { ...plan, seenIds: [id(1), id(2), id(3), id(4)] };

  it("recognizes an entirely familiar page even when reordered or short", () => {
    expect(allPicksSeen(seen, [{ id: id(3) }, { id: id(1) }, { id: id(2) }])).toBe(true);
    expect(allPicksSeen(seen, [{ id: id(2) }])).toBe(true);
  });

  it("leaves new, partly fresh, empty, and frozen pages alone", () => {
    expect(allPicksSeen(plan, [{ id: id(1) }])).toBe(false);
    expect(allPicksSeen(seen, [{ id: id(2) }, { id: id(5) }])).toBe(false);
    expect(allPicksSeen(seen, [])).toBe(false);
    expect(allPicksSeen({ cursor: "page" }, [{ id: id(2) }])).toBe(false);
  });
});

describe("explicit dismissals on previously fetched pages", () => {
  const page = [1, 2, 3].map((n) => ({ id: id(n) }));
  const dismissed = new Set([id(2)]);

  it("keeps the successor selected and skips a dismissed card on Previous", () => {
    const { items, index, item } = deckSelection(page, dismissed, id(3));
    expect(item?.id).toBe(id(3));
    expect(items[index - 1]?.id).toBe(id(1));
    expect(page).toHaveLength(3);
  });

  it("does not reopen a dismissed event from a stale link, empty page or previous cursor", () => {
    expect(deckSelection(page, dismissed, id(2)).item?.id).toBe(id(1));
    expect(deckSelection(page, new Set([id(3)]), undefined, true).item?.id).toBe(id(2));
    expect(deckSelection(page, new Set(page.map((i) => i.id))).item).toBeUndefined();
    expect(deckSelection(page, dismissed, null).item).toBeUndefined();
  });
});

describe("walking alternatives on Now", () => {
  const { request } = scenarios.find((s) => s.id === "bronxville")!.pages[0]!;
  const walk = { code: "walk_instead", text: "walk instead", admits: 1 };
  const insufficient = { wanted: 3, found: 0, relaxations: [walk] };
  const query: RecommendationRequest = {
    ...plan, travelMode: "drive", windowMinutes: 60, company: "family", youngestAge: 7,
    origin: { lat: 40.94003, lon: -73.8359 }, features: ["wheelchair"], diets: ["vegan"],
    at: "2026-12-18T20:00:00Z", backBy: "2026-12-18T21:00:00Z", budget: { kind: "free" },
    dismissedIds: [id(7)],
  };

  it("offers the verified alternative without editing the original plan", () => {
    const offer = walkingAlternative(query, { request, insufficient });
    expect(offer?.label).toBe("Try walking · 1 option");
    expect(offer?.request).toEqual({ ...query, travelMode: "walk" });
    expect(query.travelMode).toBe("drive");
    expect(RecommendationRequest.safeParse(offer?.request).success).toBe(true);
    const thin = { ...insufficient, found: 1, relaxations: [{ ...walk, admits: 2 }] };
    expect(walkingAlternative(plan, { request, insufficient: thin })?.label).toBe("Try walking · 2 options");
  });

  it("never infers a walking route from an empty result or a different plan", () => {
    const result = { request, insufficient };
    expect(walkingAlternative(query, { request, insufficient: null })).toBeUndefined();
    const generic = { ...insufficient, relaxations: [{ ...walk, code: "more_time" }] };
    expect(walkingAlternative(query, { request, insufficient: generic })).toBeUndefined();
    expect(walkingAlternative(undefined, result)).toBeUndefined();
    expect(walkingAlternative({ ...query, areaId: "les" }, result)).toBeUndefined();
    expect(walkingAlternative({ ...query, travelMode: "transit" }, result)).toBeUndefined();
    expect(walkingAlternative(query, { ...result, request: { ...request, eventsOnly: true } })).toBeUndefined();
    expect(walkingAlternative(query, { ...result, request: { ...request, travelMode: "walk" } })).toBeUndefined();
  });
});

describe("two-hour alternatives on Now", () => {
  const base = scenarios.find((s) => s.id === "bronxville")!.pages[0]!;
  const query: RecommendationRequest = {
    ...plan, windowMinutes: 60, travelMode: "drive", budget: { kind: "free" },
    origin: { lat: 40.94003, lon: -73.8359 }, company: "family", youngestAge: 8,
    categories: ["park"], features: ["wheelchair"], dismissedIds: [id(2)],
    taste: [{ interest: "outdoors", weight: 1 }],
  };
  const offer = { code: "try_two_hours", text: "try 2 hours", admits: 1 };
  const request = {
    ...base.request, travelMode: "drive" as const, windowMinutes: 60, budget: { kind: "free" as const },
    atIsExplicit: false, backBy: null, eventsOnly: false,
  };
  const page = { offset: 0, size: 3, nextCursor: null, prevCursor: null };
  const insufficient = { found: 0, wanted: 3, relaxations: [offer] };
  const result = { ...base, request, page, items: [], insufficient };

  it("changes only the duration and offers no count", () => {
    const retry = twoHourAlternative(query, result);
    expect(retry?.label).toBe("Try 2 hours");
    expect(retry?.request).toEqual({ ...query, windowMinutes: 120 });
    expect(RecommendationRequest.safeParse(retry?.request).success).toBe(true);
    expect(query.windowMinutes).toBe(60);
  });

  it("requires explicit server confirmation on a genuinely empty first page", () => {
    for (const other of [
      { items: base.items }, { page: { ...page, offset: 3 } },
      { page: { ...page, nextCursor: "more" } }, { insufficient: null },
      { insufficient: { ...insufficient, found: 1 } },
      { insufficient: { ...insufficient, relaxations: [{ ...offer, admits: 0 }] } },
      { insufficient: { ...insufficient, relaxations: [{ ...offer, code: "more_time" }] } },
    ]) expect(twoHourAlternative(query, { ...result, ...other })).toBeUndefined();
  });

  it("respects deadlines, events, budget and duration on both the editable and resolved plan", () => {
    expect(twoHourAlternative(undefined, result)).toBeUndefined();
    expect(twoHourAlternative({ ...query, at: request.at }, result)).toBeUndefined();
    expect(twoHourAlternative(query, { ...result, request: { ...request, atIsExplicit: true } })).toBeUndefined();
    for (const change of [
      { backBy: request.at }, { eventsOnly: true }, { windowMinutes: 120 },
      { budget: { kind: "any" as const } }, { areaId: "other" }, { travelMode: "walk" as const },
    ]) {
      expect(twoHourAlternative({ ...query, ...change }, result)).toBeUndefined();
      expect(twoHourAlternative(query, { ...result, request: { ...request, ...change } })).toBeUndefined();
    }
  });
});

describe("another direction after the last pick", () => {
  const { request } = scenarios.find((s) => s.id === "bronxville")!.pages[0]!;
  const current = { ...request, ...plan, atIsExplicit: false, backBy: null };
  const windows = [{ minutes: 240, label: "4 hours" }, { minutes: 180, label: "3 hours" }];

  it("keeps constraints and skips events for this search only", () => {
    const query = { ...plan, features: ["wheelchair"], budget: { kind: "free" as const }, dismissedIds: [id(1)] };
    const recent = createRecentPicks();
    const body = recent.prepare(query).request;
    const next = skipForSearch(body, [id(1), "opaque", id(2)]);
    expect(next).toEqual({ ...query, dismissedIds: [id(1), id(2)] });
    expect(recent.prepare(query).request).toEqual(query);
    expect(query.dismissedIds).toEqual([id(1)]);
    expect(skipForSearch({ cursor: "next" }, [id(2)])).toEqual({ cursor: "next" });
  });

  it("prioritizes actual dismissals within the API limit", () => {
    const full = { ...plan, dismissedIds: Array.from({ length: 200 }, (_, n) => id(n)) };
    expect(skipForSearch(full, [id(250)])).toEqual(full);
  });

  it("offers only the next supported window, preserving the rest of the plan", () => {
    const query = { ...plan, company: "family", youngestAge: 7, budget: { kind: "free" as const } };
    expect(longerWindow(query, current, windows)).toEqual({
      label: "Try 3 hours", request: { ...query, windowMinutes: 180 },
    });
    expect(longerWindow(query, current, [])).toBeUndefined();
    expect(longerWindow({ ...query, at: request.at }, current, windows)).toBeUndefined();
    expect(longerWindow(query, { ...current, backBy: request.at }, windows)).toBeUndefined();
    expect(longerWindow(query, { ...current, areaId: "another" }, windows)).toBeUndefined();
  });
});
