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

it("lists only the dated Emelin ballet performances and keeps the Tarrytown concert separate", () => {
  const events = guideEvents(now, "white_plains");
  const ballet = events.filter(e => e.id.startsWith("winter:nutcracker-dream:"));
  expect(ballet.map(e => [e.start, e.url?.split("/").at(-2)])).toEqual([
    ["2026-12-19T18:30:00.000Z", "nutcracker-dream-dec-19-2026-130pm"],
    ["2026-12-19T22:00:00.000Z", "nutcracker-dream-dec-19-2026-5pm"],
    ["2026-12-20T18:30:00.000Z", "nutcracker-dream-dec-20-2026-130pm"],
    ["2026-12-20T22:00:00.000Z", "nutcracker-dream-dec-20-2026-5pm"],
    ["2026-12-23T18:30:00.000Z", "nutcracker-dream-dec-23-2026-130pm"],
  ]);
  for (const e of ballet) {
    expect(e).toMatchObject({ place: { name: "Emelin Theatre" }, admission: "ticket", kinds: ["theatre"],
      price: { min: 30, max: 59, currency: "USD" } });
    expect(Date.parse(e.end!) - Date.parse(e.start)).toBe(90 * 60_000);
    expect(e.selfPaced).toBeUndefined();
  }
  expect(events.find(e => e.id.startsWith("winter:darlene-love:"))).toMatchObject({
    start: "2026-12-20T01:00:00.000Z", end: "2026-12-20T03:00:00.000Z",
    admission: "ticket", kinds: ["live_music"], price: { min: 76, max: 116, currency: "USD" },
  });
});
