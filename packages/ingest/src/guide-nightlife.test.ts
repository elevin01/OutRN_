import { describe, expect, it } from "vitest";
import { fromLocal } from "@outrn/core";
import { evaluateHours } from "@outrn/facts";
import { GUIDE } from "./guide-data.js";
import { guideFacts } from "./guide.js";

const zone = "America/New_York";
const named = (key: string) => GUIDE.find((v) => v.key === key)!;
function open(key: string, date: string, minute: number) {
  const venue = named(key);
  return evaluateHours({ osm: venue.hours }, fromLocal(date, minute, zone), zone, venue).openNow;
}

describe("Yonkers evening guide", () => {
  it("keeps the karaoke suggestion within the advertised Saturday night session", () => {
    const key = "olibar_karaoke";
    expect(open(key, "2026-12-18", 22 * 60)).toBe(false);
    expect(open(key, "2026-12-19", 21 * 60 - 1)).toBe(false);
    expect(open(key, "2026-12-19", 21 * 60)).toBe(true);
    expect(open(key, "2026-12-20", 2 * 60 - 1)).toBe(true);
    expect(open(key, "2026-12-20", 2 * 60)).toBe(false);
    expect(open(key, "2026-12-26", 22 * 60)).toBeNull();
    expect(open(key, "2027-01-09", 22 * 60)).toBe(true);
  });

  it("keeps doors unconfirmed at karaoke and the arcade, and never treats a golf bay as a per-person rate", () => {
    const at = fromLocal("2026-12-19", 22 * 60 + 30, zone);
    for (const key of ["olibar_karaoke", "pelham_manor_arcade", "golfzon_scarsdale"]) {
      const v = named(key);
      const facts = guideFacts(v, key, "evening", at);
      expect(facts.find(f => f.attribute === "admission")?.value).toEqual({
        requirement: key === "golfzon_scarsdale" ? "reservation_available" : "unknown",
      });
      expect(facts.some(f => f.attribute === "admission_status")).toBe(false);
      const price = facts.find(f => f.attribute === "price")?.value;
      if (key === "golfzon_scarsdale") {
        expect(price).toEqual({ unknown: true, currency: "USD", basis: "per_person", roomHour: 65, roomCapacity: 6,
          roomHourIsMinimum: true, roomHourPeak: { amount: 79, fromHourByDay: [0, 16, 16, 16, 16, 16, 0] } });
      } else expect(price).toBeUndefined();
      expect(facts.find(f => f.attribute === "phone")?.value).toEqual({ value: v.phone });
    }
  });

  it("keeps unconfirmed holiday hours unknown, including spillover from the previous night", () => {
    for (const key of ["golfzon_scarsdale", "pelham_manor_arcade", "homefield_bowl"]) {
      expect(open(key, "2026-12-19", 22 * 60 + 30)).toBe(true);
      for (const day of ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"]) {
        expect(open(key, day, 22 * 60), key + " " + day).toBeNull();
      }
    }
    expect(open("homefield_bowl", "2026-12-26", 30)).toBeNull();
    expect(open("homefield_bowl", "2027-01-02", 30)).toBeNull();
    expect(open("homefield_bowl", "2027-01-03", 30)).toBe(true);
    for (const key of ["golfzon_scarsdale", "pelham_manor_arcade"]) {
      expect(open(key, "2026-12-20", 0)).toBe(false);
    }
  });
});
