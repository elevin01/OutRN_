import { it, expect } from "vitest";
import { guideEvents } from "./seasonal.js";
import { winterPrograms } from "./winter-programs.js";
const now = new Date("2026-12-19T04:00Z");
it("uses only complete skating sessions and skips Christmas", () => {
  const rows = guideEvents(now, "yonkers").filter(e => e.id.startsWith("cross-rink:"));
  expect(rows).toHaveLength(69);
  expect(rows.every(r => r.lateEntry === false)).toBe(true);
  expect(rows[0]?.start).toBe("2026-12-19T18:00:00.000Z");
  expect(rows.at(-1)?.end).toBe("2027-01-03T22:50:00.000Z");
  expect(rows.some(r => r.id.includes("12-25"))).toBe(false);
  expect(rows.every(r => Date.parse(r.end!) - Date.parse(r.start) === 50 * 60000)).toBe(true);
});
it("distinguishes doors from sets, recorded from live, and unknown from free", () => {
  const shows = winterPrograms(now);
  const doors = shows.find(e => e.id.startsWith("winter:toy-drive"))!;
  expect(doors).toMatchObject({ end: null, price: { free: true }, atBar: true });
  expect(winterPrograms(new Date(doors.start)).some(e => e.id === doors.id)).toBe(false);
  expect(shows.find(e => e.id.startsWith("winter:conte"))!.price).toBeUndefined();
  const laser = shows.filter(e => e.url?.includes("planetarium-laser-"));
  expect(laser).toHaveLength(29);
  expect(laser.every(e => !e.kinds?.includes("live_music"))).toBe(true);
});
