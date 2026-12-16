import { describe, expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { scenarios } from "@outrn/contracts/fixtures";
import { MAX_OFFSET } from "@outrn/engine";
import { PAGE_SIZE } from "../config.js";
import { decodeCursor, readyVenuePages } from "./recommendations.js";

const first = scenarios.find((s) => s.id === "les")!.pages[0]!;
const run = first.requestId;
const venue = { ...first.items[0]!, kind: "venue" as const, status: "ready" as const };
const id = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;

describe("optional index of ready venues on later pages", () => {
  it("skips events, check-first venues, the first page and empty pages", () => {
    const event = { ...venue, kind: "event" as const };
    const check = { ...venue, status: "check_first" as const };
    const later = { ...venue, placeId: id(42) };
    expect(readyVenuePages(run, [...first.items, event, check])).toEqual([]);
    const index = readyVenuePages(run, [...first.items, event, check, event, later, check]);
    expect(index).toHaveLength(1);
    expect(index[0]).toMatchObject({ offset: 6, placeIds: [later.placeId] });
    expect(decodeCursor(index[0]!.cursor)).toEqual({ run, offset: 6 });
  });

  it("covers every reachable page in order, up to the last legal cursor", () => {
    const items = Array.from({ length: MAX_OFFSET + PAGE_SIZE }, (_, n) => ({ ...venue, placeId: id(n) }));
    const index = readyVenuePages(run, items);
    expect(index).toHaveLength(100);
    expect(index.flatMap((p) => p.placeIds)).toEqual(items.slice(PAGE_SIZE).map((i) => i.placeId));
    expect(index[0]!.cursor).toBe(first.page.nextCursor);
    expect(decodeCursor(index.at(-1)!.cursor)).toEqual({ run, offset: MAX_OFFSET });
    expect(Buffer.byteLength(JSON.stringify({ readyVenuePages: index }))).toBeLessThan(24 * 1024);
    const withIndex = (entries: typeof index) =>
      RecommendationResponse.safeParse({ ...first, page: { ...first.page, readyVenuePages: entries } }).success;
    expect(withIndex(index)).toBe(true);
    expect(withIndex([...index, index[0]!])).toBe(false);
    expect(withIndex([{ ...index[0]!, cursor: "" }])).toBe(false);
    expect(withIndex([{ ...index[0]!, placeIds: [] }])).toBe(false);
  });
});
