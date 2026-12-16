import { describe, expect, it, vi } from "vitest";
import { places, scenarios } from "@outrn/contracts/fixtures";
import { byId, loadSavedMatches, savedTile } from "./saved-now";

const base = scenarios[0].pages[0];
const venue = {
  ...base.items[0],
  kind: "venue" as const,
  status: "ready" as const,
};
const query = {
  areaId: "les",
  windowMinutes: 120,
  travelMode: "walk" as const,
  at: "2026-10-03T22:00:00Z",
};
const signal = () => new AbortController().signal;

describe("Saved departure cues", () => {
  const response = scenarios.find((s) => s.id === "afternoon")!.pages[0];
  const item = response.items[0];
  const plan = { item, response };
  const place = { ...places[item.placeId], asOf: response.asOf };
  const now = Date.parse(response.asOf);

  it("waits for current details and respects newer closure information", () => {
    expect(savedTile(plan, place, false, now, false).status).toBe("Ready now");
    expect(savedTile(plan, undefined, false, now, false).status).toBeUndefined();
    expect(savedTile(plan, place, true, now, false).status).toBeUndefined();
    expect(savedTile(plan, place, false, now + 60_000, false).status).toBeUndefined();
    const closed = { ...place, hoursNow: { ...place.hoursNow, state: "closed" as const } };
    expect(savedTile(plan, closed, false, now, false).status).toBe("Closed now");
    const suspended = { ...place, status: "closed_temporarily" as const };
    expect(savedTile(plan, suspended, false, now, false)).toMatchObject({
      status: undefined, open: false, summary: "Temporarily closed",
    });
  });

  it("respects the closing instant and the response expiry independently", () => {
    const justClosed = { ...place, hoursNow: { ...place.hoursNow, closesAt: response.asOf } };
    expect(savedTile(plan, justClosed, false, now, false).status).toBeUndefined();
    const fresh = { ...place, asOf: response.expiresAt };
    expect(savedTile(plan, fresh, false, Date.parse(response.expiresAt), false).status).toBeUndefined();
  });

  it("retains booking and later departure labels without telling someone to go", () => {
    const book = { ...plan, item: { ...item, callToAction: "book" as const } };
    expect(savedTile(book, undefined, false, now, false).status).toBe("Book first");
    const timing = { ...item.timing, leaveAt: item.timing.arriveAt };
    const later = { ...plan, item: { ...item, timing } };
    expect(savedTile(later, place, false, now, false).status).toBe("Leave later");
  });
});

describe("Saved Fits now API presentation", () => {
  it("checks saved venues without changing an events-only Now deck or dropping other filters", async () => {
    const filters = {
      areaId: "les", windowMinutes: 90, travelMode: "transit" as const,
      origin: { lat: 40.72, lon: -73.99 }, budget: { kind: "free" as const },
      company: "family", youngestAge: 10, features: ["wheelchair"],
      categories: [venue.category.id], taste: [{ interest: "live_music", weight: 0.8 }],
      dismissedIds: ["00000000-0000-4000-8000-000000000001"],
    };
    const deck = { ...filters, eventsOnly: true, at: query.at };
    const recommend = vi.fn().mockResolvedValue({
      ...base, items: [venue], page: { ...base.page, nextCursor: null },
    });
    const result = await loadSavedMatches(deck, [venue.placeId], recommend, signal());
    expect(recommend.mock.calls[0][0]).toEqual(filters);
    expect(result.matches[venue.placeId]?.item).toEqual(venue);
    expect(deck).toEqual({ ...filters, eventsOnly: true, at: query.at });
  });

  it("stops once every venue has an answer, even when one needs checking", async () => {
    const recommend = vi.fn().mockResolvedValueOnce({
      ...base,
      items: [venue, { ...venue, placeId: "uncertain", status: "check_first" }],
      page: { ...base.page, nextCursor: "no-need-to-fetch-this" },
    });
    const result = await loadSavedMatches(query, ["uncertain", venue.placeId], recommend, signal());
    expect(Object.keys(result.matches)).toEqual([venue.placeId]);
    expect(recommend).toHaveBeenCalledTimes(1);
  });

  it("still checks the actual venue on a later page after seeing its event", async () => {
    const recommend = vi.fn().mockResolvedValueOnce({
      ...base,
      items: [{ ...venue, kind: "event" }],
      page: { ...base.page, nextCursor: "next" },
    }).mockResolvedValueOnce({
      ...base,
      items: [venue],
      page: { ...base.page, offset: 3, nextCursor: null },
    });
    const result = await loadSavedMatches(query, [venue.placeId], recommend, signal());
    expect(result.matches[venue.placeId]?.item).toEqual(venue);
    expect(recommend).toHaveBeenCalledTimes(2);
  });

  it("follows frozen cursor pages and retains the backend's caveats, booking and age information", async () => {
    const later = {
      ...venue,
      id: "later",
      placeId: "saved",
      callToAction: "book" as const,
      ageLimit: { minAge: 18, evidence: "published" as const },
      caveats: [
        {
          code: "future-note",
          text: "Check admission with the venue",
          required: true,
        },
      ],
    };
    const first = {
      ...base,
      items: [],
      page: { ...base.page, offset: 0, nextCursor: "next" },
    };
    const second = {
      ...base,
      items: [later],
      page: { ...base.page, offset: 3, nextCursor: null },
    };
    const recommend = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    const result = await loadSavedMatches(
      query,
      ["saved"],
      recommend,
      signal(),
    );
    expect(recommend.mock.calls[0][0]).toEqual({
      areaId: "les",
      windowMinutes: 120,
      travelMode: "walk",
    });
    expect(recommend.mock.calls[1][0]).toEqual({ cursor: "next" });
    expect(result.matches.saved).toEqual({ item: later, response: second });
    expect(query.at).toBe("2026-10-03T22:00:00Z");
  });
  it("never upgrades check-first or treats an event as a ready venue", async () => {
    const recommend = vi.fn().mockResolvedValue({
      ...base,
      items: [
        { ...venue, placeId: "uncertain", status: "check_first" },
        { ...venue, placeId: "event-only", kind: "event" },
        { ...venue, placeId: "ready" },
      ],
      page: { ...base.page, nextCursor: null },
    });
    const result = await loadSavedMatches(
      query,
      ["uncertain", "event-only", "ready", "not-returned"],
      recommend,
      signal(),
    );
    expect(Object.keys(result.matches)).toEqual(["ready"]);
  });
  it("reports a paging failure instead of presenting a partial search as complete", async () => {
    const recommend = vi
      .fn()
      .mockResolvedValueOnce({
        ...base,
        items: [],
        page: { ...base.page, nextCursor: "next" },
      })
      .mockRejectedValueOnce(new Error("Offline"));
    await expect(
      loadSavedMatches(query, ["saved"], recommend, signal()),
    ).rejects.toThrow("Offline");
  });
  it("rejects a changed snapshot or a non-advancing cursor", async () => {
    const page = {
      ...base,
      items: [],
      page: { ...base.page, offset: 0, nextCursor: "loop" },
    };
    await expect(
      loadSavedMatches(
        query,
        ["saved"],
        vi.fn().mockResolvedValue(page),
        signal(),
      ),
    ).rejects.toThrow("search changed");
  });
  it("discards aborted results", async () => {
    const controller = new AbortController();
    const recommend = vi.fn().mockImplementation(async () => {
      controller.abort();
      return base;
    });
    await expect(
      loadSavedMatches(query, ["saved"], recommend, controller.signal),
    ).rejects.toThrow("cancelled");
  });
});
describe("saved ids as keys", () => {
  it("reads own keys only, so a stored id cannot read a prototype", () => {
    const values: Record<string, number> = { a: 1 };
    for (const id of [
      "constructor",
      "__proto__",
      "toString",
      "hasOwnProperty",
      "valueOf",
    ])
      expect(byId(values, id)).toBeUndefined();
    expect(byId(values, "a")).toBe(1);
    expect(byId(undefined, "a")).toBeUndefined();
  });
});
