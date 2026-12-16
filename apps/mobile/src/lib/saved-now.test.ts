import { describe, expect, it, vi } from "vitest";
import { places, scenarios } from "@outrn/contracts/fixtures";
import { createApi } from "./api";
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
describe("indexed Fits now requests", () => {
  const index = Array.from({ length: 100 }, (_, i) => ({
    offset: (i + 1) * 3,
    cursor: `opaque-${i + 1}`,
    placeIds: [`a-${i + 1}`, `b-${i + 1}`],
  }));
  const first = (readyVenuePages = index) => ({
    ...base,
    page: { ...base.page, nextCursor: index[0].cursor, readyVenuePages },
  });
  const hit = (i: number) => ({
    ...base,
    items: index[i].placeIds.map((placeId) => ({ ...venue, placeId })),
    page: { ...base.page, offset: index[i].offset, nextCursor: index[i + 1]?.cursor ?? null },
  });

  it("jumps to page 101 in one cursor request without sending the saved list", async () => {
    const transport = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(first())))
      .mockResolvedValueOnce(new Response(JSON.stringify(hit(99))));
    const client = createApi("https://api.example", transport);
    const result = await loadSavedMatches(query, ["not-on-file", "b-100", "a-100"], client.recommend, signal());
    expect(Object.keys(result.matches)).toEqual(["a-100", "b-100"]);
    expect(result.matches["a-100"].response.page.offset).toBe(300);
    expect(transport.mock.calls.map(([url, init]) => [url, JSON.parse(init.body)])).toEqual([
      ["https://api.example/v1/recommendations?include=readyVenuePages", {
        areaId: "les", windowMinutes: 120, travelMode: "walk",
      }],
      ["https://api.example/v1/recommendations", { cursor: "opaque-100" }],
    ]);
  });

  it("never follows unrelated cursors for an absent save or an empty index", async () => {
    for (const response of [first(), first([])]) {
      const recommend = vi.fn().mockResolvedValue(response);
      const result = await loadSavedMatches(query, ["not-on-file"], recommend, signal());
      expect(Object.keys(result.matches)).toEqual([]);
      expect(recommend).toHaveBeenCalledTimes(1);
    }
  });

  it("keeps Now requests unchanged and falls back to nextCursor on older servers", async () => {
    const transport = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(base)))
      .mockResolvedValueOnce(new Response(JSON.stringify(base)))
      .mockResolvedValueOnce(new Response(JSON.stringify(hit(0))));
    const client = createApi("https://api.example", transport);
    await client.recommend(query);
    const result = await loadSavedMatches(query, ["a-1"], client.recommend, signal());
    expect(Object.keys(result.matches)).toEqual(["a-1"]);
    expect(transport.mock.calls.map(([url]) => url)).toEqual([
      "https://api.example/v1/recommendations",
      "https://api.example/v1/recommendations?include=readyVenuePages",
      "https://api.example/v1/recommendations",
    ]);
    expect(JSON.parse(transport.mock.calls[2][1].body)).toEqual({ cursor: base.page.nextCursor });
  });

  it("resolves one page per hit in server order without replacing first-page matches", async () => {
    const start = { ...first(), items: [venue, ...base.items.slice(1)] };
    const recommend = vi.fn().mockResolvedValueOnce(start)
      .mockResolvedValueOnce(hit(1)).mockResolvedValueOnce(hit(99));
    const ids = ["b-100", "a-2", "b-2", venue.placeId];
    const result = await loadSavedMatches(query, ids, recommend, signal());
    expect(Object.keys(result.matches)).toEqual([venue.placeId, "a-2", "b-2", "b-100"]);
    expect(recommend.mock.calls.slice(1).map(([body]) => body)).toEqual([
      { cursor: "opaque-2" }, { cursor: "opaque-100" },
    ]);
    expect(result.response).toBe(start);
  });

  it("fails closed on unordered, misaligned or repeated cursor entries", async () => {
    for (const entries of [
      [index[1], index[0]],
      [{ ...index[0], offset: 4 }],
      [index[0], { ...index[1], cursor: index[0].cursor }],
    ]) {
      const recommend = vi.fn().mockResolvedValue(first(entries));
      await expect(loadSavedMatches(query, ["a-1"], recommend, signal())).rejects.toThrow("search changed");
      expect(recommend).toHaveBeenCalledTimes(1);
    }
  });

  it("does not treat a stale index, a different snapshot, an event or a check-first venue as a match", async () => {
    const expected = hit(1);
    for (const wrong of [
      hit(2),
      { ...expected, requestId: "different" },
      { ...expected, expiresAt: base.asOf },
      { ...expected, page: { ...expected.page, size: 5 } },
      { ...expected, items: expected.items.slice(1) },
      { ...expected, items: expected.items.map((item) => ({ ...item, kind: "event" })) },
      { ...expected, items: expected.items.map((item) => ({ ...item, status: "check_first" })) },
    ]) {
      const recommend = vi.fn().mockResolvedValueOnce(first()).mockResolvedValueOnce(wrong);
      await expect(loadSavedMatches(query, ["a-2"], recommend, signal())).rejects.toThrow("search changed");
    }
  });

  it("discards partial matches when cancelled between two hit pages", async () => {
    const controller = new AbortController();
    const recommend = vi.fn().mockResolvedValueOnce(first()).mockImplementationOnce(async () => {
      controller.abort();
      return hit(0);
    });
    await expect(loadSavedMatches(query, ["a-1", "a-2"], recommend, controller.signal))
      .rejects.toThrow("cancelled");
    expect(recommend).toHaveBeenCalledTimes(2);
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
