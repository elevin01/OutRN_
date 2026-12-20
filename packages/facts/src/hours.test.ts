import SunCalc from "suncalc";
import { describe, expect, it } from "vitest";
import { fromLocal } from "@outrn/core";
import { evaluateHours } from "./hours.js";

const TZ = "America/New_York";
const at = (d: string, h: number, m = 0) => fromLocal(d, h * 60 + m, TZ);

describe("opening hours evaluation", () => {
  it("resolves the interval containing the instant in the venue's timezone", () => {
    const ev = evaluateHours({ osm: "Mo-Fr 09:00-17:00; Sa-Su 10:00-16:00" }, at("2026-10-03", 12), TZ); // Saturday
    expect(ev.openNow).toBe(true);
    expect(ev.interval!.open.getTime()).toBe(at("2026-10-03", 10).getTime());
    expect(ev.interval!.close.getTime()).toBe(at("2026-10-03", 16).getTime());
  });

  it("overnight rules cross midnight correctly", () => {
    const ev = evaluateHours({ osm: "Mo-Su 20:00-04:00" }, at("2026-10-04", 1), TZ);
    expect(ev.openNow).toBe(true);
    expect(ev.interval!.close.getTime()).toBe(at("2026-10-04", 4).getTime());
  });

  it("when closed, returns the next opening", () => {
    const ev = evaluateHours({ osm: "Mo-Su 17:00-23:00" }, at("2026-10-03", 15), TZ);
    expect(ev.openNow).toBe(false);
    expect(ev.interval!.open.getTime()).toBe(at("2026-10-03", 17).getTime());
  });

  it("skips unconfirmed intervals before and during them, preserving the next published opening", () => {
    const osm = "Mo-We 08:00-20:00; Th-Sa 08:00-21:00; Su 10:00-18:00; 2026 Dec 24 unknown; 2026 Dec 25 off";
    expect(evaluateHours({ osm }, at("2026-12-23", 22, 30), TZ)).toMatchObject({ openNow: false, interval: null });
    for (const when of [at("2026-12-24", 0), at("2026-12-24", 12)]) {
      expect(evaluateHours({ osm }, when, TZ)).toMatchObject({ openNow: null, interval: null, parseError: null });
    }
    expect(evaluateHours({ osm }, at("2026-12-24", 23), TZ)).toMatchObject({
      openNow: null, interval: { open: at("2026-12-26", 8) },
    });
  });

  it("marks a start at the end of an unknown period but preserves a real gap", () => {
    for (const hour of [8, 9]) {
      const when = at("2026-12-26", hour);
      const adjacent = evaluateHours({ osm: "Sa 09:00-17:00, Sa 09:00-10:00 unknown" }, when, TZ);
      expect(adjacent).toMatchObject({ openUnconfirmed: true, interval: { open: at("2026-12-26", 10) } });
      const gap = evaluateHours({ osm: "Sa 11:00-17:00, Sa 09:00-10:00 unknown" }, when, TZ);
      expect(gap.openUnconfirmed).toBeFalsy();
      expect(gap.interval?.open).toEqual(at("2026-12-26", 11));
    }
  });

  it("also skips unknown sun-relative openings without losing the next day", () => {
    const osm = "Mo-Su sunrise-sunset; 2026 Dec 24 unknown";
    const next = evaluateHours({ osm }, at("2026-12-24", 12), TZ);
    expect(next.openNow).toBeNull();
    expect(next.interval?.open.getTime()).toBeGreaterThan(at("2026-12-25", 7).getTime());
    expect(next.interval?.open.getTime()).toBeLessThan(at("2026-12-25", 8).getTime());
  });

  it("weekly interval shape (from JSON-LD) evaluates the same way, including endMin past midnight", () => {
    const weekly = [{ weekday: 6, startMin: 20 * 60, endMin: 26 * 60 }]; // Saturday 20:00–02:00
    const ev = evaluateHours({ weekly }, at("2026-10-04", 1), TZ); // Sunday 01:00, inside Saturday's overnight interval
    expect(ev.openNow).toBe(true);
    expect(ev.interval!.close.getTime()).toBe(at("2026-10-04", 2).getTime());
  });

  it("distinguishes a real close 36 hours away from the end of a search window", () => {
    const hours = { osm: "Fr 08:00-24:00; Sa 00:00-24:00; Su 00:00-23:00" };
    const clipped = evaluateHours(hours, at("2026-12-19", 10, 59), TZ);
    expect(clipped.closeUnconfirmed).toBe(true);
    const exact = evaluateHours(hours, at("2026-12-19", 11), TZ);
    expect(exact.interval?.close).toEqual(at("2026-12-20", 23));
    expect(exact.closeUnconfirmed).toBeFalsy();
  });

  it("24/7 and off are handled without the parser", () => {
    expect(evaluateHours({ osm: "24/7" }, at("2026-10-03", 3), TZ).always).toBe(true);
    expect(evaluateHours({ osm: "off" }, at("2026-10-03", 12), TZ).openNow).toBe(false);
  });

  it("seasonal rules are flagged approximate but still evaluate", () => {
    const ev = evaluateHours({ osm: "Apr-Oct Mo-Su 08:00-19:00; Nov-Mar Mo-Su 08:00-17:00" }, at("2026-10-03", 18), TZ);
    expect(ev.openNow).toBe(true);
    const nov = evaluateHours({ osm: "Apr-Oct Mo-Su 08:00-19:00; Nov-Mar Mo-Su 08:00-17:00" }, at("2026-11-07", 18), TZ);
    expect(nov.openNow).toBe(false);
  });

  it("public holidays resolve for New York, and a PH rule is exact on an ordinary day", () => {
    const rule = { osm: "Mo-Su 09:00-17:00; PH off" };
    for (const day of ["2026-07-04", "2026-11-26", "2026-12-25"]) {
      // Independence Day, Thanksgiving, Christmas: closed, flagged approximate (venues read PH differently).
      const ev = evaluateHours(rule, at(day, 12), TZ);
      expect([ev.openNow, ev.approximate], day).toEqual([false, true]);
    }
    const ordinary = evaluateHours(rule, at("2026-11-19", 12), TZ);
    expect([ordinary.openNow, ordinary.approximate]).toEqual([true, false]);
    // The evening before a holiday is approximate too: a window can run into it.
    expect(evaluateHours(rule, at("2026-11-25", 12), TZ).approximate).toBe(true);
    // School holidays are not defined for New York: such a rule is unreadable (hours unknown), never a guess.
    expect(evaluateHours({ osm: "Mo-Fr 08:00-15:00; SH off" }, at("2026-11-19", 12), TZ).openNow).toBeNull();
  });

  it("garbage yields a parse error, never a state", () => {
    const ev = evaluateHours({ osm: "ask inside" }, at("2026-10-03", 12), TZ);
    expect(ev.openNow).toBeNull();
    expect(ev.parseError).toBeTruthy();
  });

  it("DST spring-forward: 02:30 does not exist on Mar 8 2026; evaluation still returns a coherent interval", () => {
    const ev = evaluateHours({ osm: "Mo-Su 22:00-03:00" }, at("2026-03-08", 1, 30), TZ);
    expect(ev.openNow).toBe(true);
    expect(ev.interval!.close.getTime()).toBeGreaterThan(at("2026-03-08", 1, 30).getTime());
  });
});

describe("a range that ends when it starts", () => {
  it("is approximate (a slip for an evening close), and nothing else is for it", () => {
    const at = fromLocal("2026-10-24", 20 * 60, "America/New_York");
    expect(evaluateHours({ osm: "Mo-Th 10:00-21:00; Fr,Sa 10:00-10:00" }, at, "America/New_York").approximate).toBe(true);
    for (const osm of ["Mo-Su 10:00-22:00", "24/7", "Mo-Su 00:00-24:00", "Mo-Fr 10:00-10:30", 'Mo-Su 09:00-17:00 "call 10:00-10:00"']) expect(evaluateHours({ osm }, at, "America/New_York").approximate, osm).toBe(false);
  });
});

describe("a dated exception that has passed", () => {
  it("leaves the remaining hours exact, whatever the machine's clock says", () => {
    const at = fromLocal("2026-10-24", 14 * 60, TZ);
    for (const osm of [
      "Mo-Su 10:00-18:00; 2020 Jan 01 off",
      "Mo-Su 10:00-18:00; 2020 Jan 01-2020 Jan 05 off",
      "Mo-Su 10:00-18:00; 2020 Mo-Fr 09:00-10:00",
      "Mo-Su 10:00-18:00, 2020 Dec 19 09:00-10:00 unknown",
    ]) {
      const ev = evaluateHours({ osm }, at, TZ);
      expect([ev.openNow, ev.approximate], osm).toEqual([true, false]);
    }
    // Any other warning still makes the hours approximate.
    expect(evaluateHours({ osm: "Mo-Su 10:00-18:00; 2020 Jan 01 off; Mo 10-12" }, at, TZ).approximate).toBe(true);
  });
});

describe("sun-relative hours: the real sun where the place is", () => {
  const park = { lat: 40.7185, lon: -73.988 };
  // NYC on Oct 3 2026: civil dawn 6:28, sunrise 6:55, sunset 6:36pm, civil dusk 7:04pm; on Dec 21 sunrise 7:17, sunset 4:32pm.
  const near = (got: Date, want: Date, minutes = 1) => expect(Math.abs(got.getTime() - want.getTime()), `${got.toISOString()} vs ${want.toISOString()}`).toBeLessThanOrEqual(minutes * 60_000);

  it("opens at sunrise and closes at sunset on the day, not at 6am and 6pm", () => {
    const evening = evaluateHours({ osm: "Mo-Su sunrise-sunset" }, at("2026-10-03", 18, 20), TZ, park);
    expect(evening.openNow).toBe(true);
    near(evening.interval!.open, at("2026-10-03", 6, 55));
    near(evening.interval!.close, at("2026-10-03", 18, 37));
    // The real sun is the rule, not an approximation of it.
    expect(evening.approximate).toBe(false);
    const early = evaluateHours({ osm: "Mo-Su sunrise-sunset" }, at("2026-10-03", 6, 30), TZ, park);
    expect(early.openNow).toBe(false);
    near(early.interval!.open, at("2026-10-03", 6, 55));
  });

  it("closes with the light in December, at about 4:30pm", () => {
    expect(evaluateHours({ osm: "sunrise-sunset" }, at("2026-12-21", 17), TZ, park).openNow).toBe(false);
    const noon = evaluateHours({ osm: "sunrise-sunset" }, at("2026-12-21", 12), TZ, park);
    near(noon.interval!.open, at("2026-12-21", 7, 18));
    near(noon.interval!.close, at("2026-12-21", 16, 33));
  });

  it("reads offsets, and dawn and dusk as civil twilight", () => {
    near(evaluateHours({ osm: "Mo-Su 08:00-(sunset-01:00)" }, at("2026-10-03", 12), TZ, park).interval!.close, at("2026-10-03", 17, 37));
    near(evaluateHours({ osm: "Mo-Su (sunrise+00:30)-20:00" }, at("2026-10-03", 12), TZ, park).interval!.open, at("2026-10-03", 7, 25));
    const civil = evaluateHours({ osm: "dawn-dusk" }, at("2026-10-03", 12), TZ, park).interval!;
    near(civil.open, at("2026-10-03", 6, 28));
    near(civil.close, at("2026-10-03", 19, 4));
  });

  it("reads each day with its own sun, across a DST change too", () => {
    const sunrise = (date: string) => SunCalc.getTimes(fromLocal(date, 12 * 60, TZ), park.lat, park.lon).sunrise;
    // The evening before each change: tomorrow's sunrise is an hour from today's on the clock.
    for (const [date, next] of [["2026-10-31", "2026-11-01"], ["2026-03-07", "2026-03-08"], ["2026-06-20", "2026-06-21"]] as const) {
      near(evaluateHours({ osm: "sunrise-sunset" }, at(date, 23), TZ, park).interval!.open, sunrise(next));
      // A rule running overnight closes at the next morning's sunrise, not this one's.
      const night = evaluateHours({ osm: "sunset-sunrise" }, at(date, 23), TZ, park);
      expect(night.openNow, date).toBe(true);
      near(night.interval!.close, sunrise(next));
      // And read from the morning side, the same interval.
      const early = evaluateHours({ osm: "sunset-sunrise" }, new Date(sunrise(next).getTime() - 30 * 60_000), TZ, park);
      expect(early.openNow, next).toBe(true);
      expect(early.interval, next).toEqual(night.interval);
    }
  });

  it("leaves a quoted comment alone: it is not a sun time", () => {
    const tromso = { lat: 69.6492, lon: 18.9553 };
    const noon = fromLocal("2026-06-21", 12 * 60, "Europe/Oslo");
    // The parser marks a commented range unknown unless explicitly marked open.
    expect(evaluateHours({ osm: 'Mo-Su 09:00-17:00 "after sunset"' }, noon, "Europe/Oslo", tromso))
      .toMatchObject({ openNow: null, interval: null, parseError: null });
    const ev = evaluateHours({ osm: 'Mo-Su 09:00-17:00 open "after sunset"' }, noon, "Europe/Oslo", tromso);
    expect(ev.parseError).toBeNull();
    expect(ev.interval!.open.getTime()).toBe(fromLocal("2026-06-21", 9 * 60, "Europe/Oslo").getTime());
  });

  it("uses the place's own position and timezone, whatever the server's", () => {
    const la = { lat: 34.0522, lon: -118.2437 };
    const LA = "America/Los_Angeles";
    const noon = fromLocal("2026-10-03", 12 * 60, LA);
    const sun = SunCalc.getTimes(noon, la.lat, la.lon);
    const ev = evaluateHours({ osm: "sunrise-sunset" }, noon, LA, la);
    near(ev.interval!.open, sun.sunrise);
    near(ev.interval!.close, sun.sunset);
  });
});
