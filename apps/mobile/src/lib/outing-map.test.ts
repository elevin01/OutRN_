import { describe, expect, it } from "vitest";
import { outingMapFrame, TILE_SIZE } from "./outing-map";

const start = { lat: 40.718124, lon: -73.990233 };
const place = { lat: 40.715553, lon: -73.989754 };

describe("outing map", () => {
  it("matches the Lower East Side tile and requests only the visible tiles", () => {
    const frame = outingMapFrame(390, 300, start, place)!;
    const tile = frame.tiles.find((t) => t.path === "15/9649/12319.png")!;
    expect(frame.origin.x - tile.left).toBeCloseTo(62.61, 2);
    expect(frame.origin.y - tile.top).toBeCloseTo(127.86, 2);
    for (const { left, top } of frame.tiles) {
      expect(left).toBeLessThan(390);
      expect(left + TILE_SIZE).toBeGreaterThan(0);
      expect(top).toBeLessThan(300);
      expect(top + TILE_SIZE).toBeGreaterThan(0);
    }
  });

  it("refits on expand and keeps pins clear of the safe area, controls and credit", () => {
    const compact = outingMapFrame(390, 300, start, place)!;
    const expanded = outingMapFrame(390, 680, start, place, 54)!;
    expect(expanded.destination.y - expanded.origin.y).toBeGreaterThan(
      compact.destination.y - compact.origin.y,
    );
    const inset = outingMapFrame(390, 354, start, place, 54)!;
    expect(inset.origin.y).toBeCloseTo(compact.origin.y + 54);
    expect(inset.origin.y).toBeGreaterThan(54 + 97);
    expect(inset.destination.y).toBeLessThan(354 - 49);
  });

  it("centers coincident pins and wraps across the date line", () => {
    const zero = { lat: 0, lon: 0 };
    const same = outingMapFrame(390, 300, zero, zero)!;
    expect(same.origin).toEqual({ x: 195, y: 174 });
    expect(same.destination).toEqual(same.origin);
    const wrapped = outingMapFrame(390, 300, { lat: 0, lon: 179.999 }, { lat: 0, lon: -179.999 })!;
    expect(wrapped.destination.x).toBeGreaterThan(wrapped.origin.x);
    expect(wrapped.tiles.some((t) => t.path.startsWith("17/131071/"))).toBe(true);
    expect(wrapped.tiles.some((t) => t.path.startsWith("17/0/"))).toBe(true);
  });

  it("skips invalid coordinates, missing layout and excessive tile loads", () => {
    expect(outingMapFrame(0, 0, start, place)).toBeNull();
    expect(outingMapFrame(390, 300, start, place, Infinity)).toBeNull();
    expect(outingMapFrame(390, 300, { lat: NaN, lon: 0 }, place)).toBeNull();
    expect(outingMapFrame(390, 300, start, { lat: 90, lon: 0 })).toBeNull();
    expect(outingMapFrame(3600, 2400, start, place)).toBeNull();
  });
});
