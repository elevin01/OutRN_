import { describe, expect, it } from "vitest";
import { fromLocal, validateFactValue } from "@outrn/core";
import { evaluateHours } from "@outrn/facts";
import { GUIDE } from "./guide-data.js";
import { ownSiteUrl } from "./firstparty-job.js";
import { guideFacts } from "./guide.js";

const zone = "America/New_York";
const now = fromLocal("2026-12-15", 12 * 60, zone);

describe("time-limited venue guide", () => {
  it("keeps LES charm-making hours separate from unconfirmed holiday and Friday hours", () => {
    const charm = GUIDE.find((v) => v.key === "brooklyn_charm_orchard")!;
    const at = (date: string) => fromLocal(date, 13 * 60, zone);
    const open = (date: string) => evaluateHours({ osm: charm.hours }, at(date), zone, charm).openNow;
    expect(open("2026-12-27")).toBe(true);
    for (const date of ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"]) expect(open(date)).toBeNull();
    const facts = guideFacts(charm, "charm", "test", at("2026-12-27"));
    expect(facts.find((fact) => fact.attribute === "admission")?.value).toEqual({ requirement: "unknown" });
    expect(facts.find((fact) => fact.attribute === "price")).toBeUndefined();
    expect(guideFacts(charm, "charm", "test", at("2027-01-11"))).toEqual([]);
  });

  it("makes every recommendation traceable, parses its hours and expires without a new check", () => {
    expect(new Set(GUIDE.map((v) => v.key)).size).toBe(GUIDE.length);
    for (const v of GUIDE) {
      const checked = v.reviewed ? fromLocal(v.reviewed, 12 * 60, zone) : now;
      if (v.reviewed) expect(guideFacts(v, "test", "replay", new Date(+fromLocal(v.reviewed, 0, zone) - 1))).toEqual([]);
      const facts = guideFacts(v, "test", "replay", checked);
      expect(facts.length).toBeGreaterThan(5);
      if (v.hours) expect(evaluateHours({ osm: v.hours }, checked, zone, v).parseError, v.key).toBeFalsy();
      else {
        expect(v).toMatchObject({ category: "viewpoint", subtype: "public_art", price: { free: true } });
        expect(facts.some((f) => f.attribute === "opening_hours")).toBe(false);
        expect(facts.find((f) => f.attribute === "indoor_outdoor")?.value).toEqual({ value: "outdoor" });
      }
      for (const f of facts) {
        expect(validateFactValue(f.attribute, f.value), v.key + "/" + f.attribute).toBeNull();
        expect(f.evidence).toContain(v.url);
        expect(f.sourceId).toBe("local_guide");
        expect(f.sourceUpdatedAt).toBeUndefined();
        const expiry = fromLocal(v.through, 1440, zone);
        if (f.attribute === "entry_rules") {
          expect(f.validUntil).toBeNull();
          expect(f.value).toMatchObject({ reviewAfter: expiry.toISOString() });
        } else expect(f.validUntil).toEqual(expiry);
      }
      const expires = fromLocal(v.through, 1440, zone);
      if (!v.nextSeason || expires < fromLocal(v.nextSeason.starts, 0, zone)) {
        expect(guideFacts(v, "test", "replay", expires)).toEqual([]);
      }
      for (let season = v.nextSeason; season; season = season.nextSeason) {
        const later = guideFacts(v, "test", "replay", fromLocal(season.starts, 720, zone));
        expect(later.length).toBeGreaterThan(5);
        for (const f of later) expect(validateFactValue(f.attribute, f.value), v.key + "/next season/" + f.attribute).toBeNull();
        const end = fromLocal(season.through, 1440, zone);
        if (!season.nextSeason || end < fromLocal(season.nextSeason.starts, 0, zone)) {
          expect(guideFacts(v, "test", "replay", end)).toEqual([]);
        }
      }
    }
  });

  it("keeps Puzzle Parlour's paying-adult requirement across both reviewed seasons", () => {
    const puzzle = GUIDE.find(v => v.key === "puzzle_parlour_white_plains")!;
    for (const date of ["2026-12-27", "2027-01-02"]) {
      const facts = guideFacts(puzzle, "puzzle", "test", fromLocal(date, 13 * 60, zone));
      expect(facts.find(f => f.attribute === "entry_rules")?.value).toMatchObject({
        requiresGroup: true, requiresAdultCompanion: { underAge: 15 }, leadMinutes: 15,
      });
      // Recommended age 10+ is not an admission age floor.
      expect(facts.find(f => f.attribute === "age_limit")).toBeUndefined();
    }
  });

  it.each(["hudson_river_pier_26", "dobbs_ferry_waterfront"])("treats the public %s walk as outdoors for weather checks", key => {
    const venue = GUIDE.find(v => v.key === key)!;
    const facts = guideFacts(venue, key, "test", fromLocal("2026-12-29", 720, zone));
    expect(facts.find(f => f.attribute === "indoor_outdoor")?.value).toEqual({ value: "outdoor" });
  });

  it("keeps the Yonkers sidewalk mural separate from the riverside park's access rules", () => {
    const at = (hour: number) => fromLocal("2026-12-20", hour * 60, zone);
    const art = GUIDE.find((v) => v.key === "yonkers_past_present")!;
    const park = GUIDE.find((v) => v.key === "esplanade_yonkers")!;
    expect(art).toMatchObject({ subtype: "public_art", hours: null, family: expect.stringContaining("sidewalk") });
    expect(park).toMatchObject({ category: "park", family: expect.stringContaining("sculptures") });
    for (const v of [art, park]) {
      const facts = guideFacts(v, v.key, "test", at(10));
      expect(facts.find((f) => f.attribute === "price")?.value).toMatchObject({ free: true });
      expect(facts.find((f) => f.attribute === "outing_tip")?.value).toMatchObject({ family: v.family, solo: v.solo });
    }
    const hours = { osm: park.hours! };
    expect(evaluateHours(hours, at(7), zone, park).openNow).toBe(false);
    expect(evaluateHours(hours, at(10), zone, park).openNow).toBe(true);
    expect(evaluateHours(hours, at(18), zone, park).openNow).not.toBe(true);
  });

  it("keeps White Plains library's earlier opening into January and handles the New Year's exceptions", () => {
    const library = GUIDE.find((v) => v.key === "white_plains_library")!;
    const openOn = (day: string, hour: number) =>
      evaluateHours({ osm: library.hours }, fromLocal(day, hour * 60, zone), zone, library).openNow;
    const open = (day: string, hour: number) => openOn(`2026-12-${day}`, hour);
    expect(open("05", 9)).toBe(false);
    expect(open("05", 10)).toBe(true);
    for (const day of ["07", "21", "22", "23", "26", "30"]) expect(open(day, 9), day).toBe(true);
    const morning = fromLocal("2026-12-22", 9 * 60, zone);
    expect(evaluateHours({ osm: library.hours }, morning, zone, library).interval)
      .toEqual({ open: morning, close: fromLocal("2026-12-22", 20 * 60, zone) });
    expect(open("24", 9)).toBe(false);
    expect(open("24", 10)).toBe(true);
    expect(open("24", 13)).toBe(false);
    expect(open("25", 12)).toBe(false);
    expect(open("27", 12)).toBe(false);
    expect(open("27", 13)).toBe(true);
    expect(openOn("2026-12-31", 11)).toBeNull();
    expect(openOn("2027-01-01", 11)).toBe(false);
    expect(openOn("2027-01-02", 9)).toBe(true);
    expect(openOn("2027-01-04", 19)).toBe(true);
    expect(openOn("2027-01-10", 12)).toBe(false);
    expect(openOn("2027-01-10", 13)).toBe(true);
    const lastDay = guideFacts(library, "test", "run", fromLocal("2027-01-10", 720, zone));
    expect(lastDay.find((f) => f.attribute === "price")?.value).toMatchObject({ free: true });
    expect(guideFacts(library, "test", "run", fromLocal("2027-01-11", 0, zone))).toEqual([]);
  });

  it("uses the same source record and the published review date across the table tennis rate change", () => {
    const venue = GUIDE.find((v) => v.key === "westchester_table_tennis")!;
    const facts = (date: string) => guideFacts(venue, "table-tennis", "replay", fromLocal(date, 720, zone));
    expect(facts("2026-12-30").find((f) => f.attribute === "price")).toMatchObject({
      sourceRecord: venue.key, value: { min: 15, youthRate: { amount: 12 } },
      validUntil: fromLocal("2026-12-31", 0, zone),
    });
    expect(facts("2026-12-31").find((f) => f.attribute === "price")).toMatchObject({
      sourceRecord: venue.key, value: { min: 15, youthRate: { amount: 12 } },
      fetchedAt: fromLocal("2026-12-29", 0, zone), validUntil: fromLocal("2027-01-01", 0, zone),
    });
    expect(facts("2026-12-31").find((f) => f.attribute === "admission")?.value).toEqual({ requirement: "unknown" });
    expect(facts("2027-01-01")).toEqual([]);
    expect(facts("2027-01-02").find((f) => f.attribute === "price")).toMatchObject({
      sourceRecord: venue.key, value: { min: 20, youthRate: { amount: 15 } },
      fetchedAt: fromLocal("2026-12-27", 0, zone), validUntil: fromLocal("2027-01-11", 0, zone),
    });
    expect(facts("2027-01-11")).toEqual([]);
  });

  it("bounds Chocolate House's renewed pickup schedule, including the unverified holiday carryover", () => {
    const shop = GUIDE.find((v) => v.key === "chocolate_house_yonkers")!;
    const facts = (date: string, minutes = 720) => guideFacts(shop, "chocolate-house", "replay", fromLocal(date, minutes, zone));
    expect(facts("2026-12-30").find(f => f.attribute === "opening_hours")?.validUntil).toEqual(fromLocal("2026-12-31", 0, zone));
    for (const day of ["2026-12-31", "2027-01-01", "2027-01-11"]) expect(facts(day)).toEqual([]);
    const renewed = facts("2027-01-02");
    const opening = renewed.find(f => f.attribute === "opening_hours")!;
    expect(opening).toMatchObject({ sourceRecord: shop.key, fetchedAt: fromLocal("2026-12-27", 0, zone), validUntil: fromLocal("2027-01-11", 0, zone) });
    const hours = opening.value as { osm: string };
    const open = (day: string, minutes: number) => evaluateHours(hours, fromLocal(day, minutes, zone), zone, shop).openNow;
    expect(open("2027-01-02", 15)).toBeNull();
    expect(open("2027-01-02", 13 * 60)).toBe(true);
    expect(open("2027-01-05", 13 * 60 + 59)).toBe(false);
    expect(open("2027-01-05", 14 * 60)).toBe(true);
    expect(open("2027-01-05", 23 * 60 + 45)).toBe(false);
    expect(open("2027-01-09", 44)).toBe(true);
    expect(open("2027-01-09", 45)).toBe(false);
    expect(renewed.find(f => f.attribute === "admission")?.value).toEqual({ requirement: "unknown" });
    expect(renewed.find(f => f.attribute === "price")).toBeUndefined();
  });

  it("keeps a directory on the card without treating it as the bar's website", () => {
    const venue = GUIDE.find((v) => v.key === "corner_pocket_yonkers")!;
    expect(ownSiteUrl(venue.url)).toBeNull();
    expect(guideFacts(venue, "test", "run", now).find((f) => f.attribute === "website")?.value).toEqual({ value: venue.url });
  });

  it("offers the historic hilltop during holiday daylight, with no implied night access", () => {
    const park = GUIDE.find((v) => v.key === "battle_of_white_plains_park")!;
    expect(park).toMatchObject({ area: "white_plains", category: "park", admission: "walk_in" });
    for (const date of ["2026-12-26", "2026-12-27", "2026-12-30"]) {
      const at = (hour: number) => fromLocal(date, hour * 60, zone);
      const facts = guideFacts(park, "park", "run", at(13));
      const hours = facts.find((f) => f.attribute === "opening_hours")!.value as { osm: string };
      expect(evaluateHours(hours, at(6), zone, park).openNow).toBe(false);
      expect(evaluateHours(hours, at(13), zone, park).openNow).toBe(true);
      expect(evaluateHours(hours, at(18), zone, park).openNow).toBe(false);
      expect(facts.find((f) => f.attribute === "price")?.value).toMatchObject({ free: true });
      expect(facts.find((f) => f.attribute === "outing_tip")?.value).toMatchObject({ family: expect.stringContaining("climbing net") });
    }
  });

  it("uses the holiday workshop hours, Christmas closure and final admission cutoff at Ridge Hill", () => {
    const v = GUIDE.find((v) => v.key === "legoland_discovery_center_westchester")!;
    const open = (day: number, hour: number) =>
      evaluateHours({ osm: v.hours }, fromLocal(`2026-12-${day}`, hour * 60, zone), zone, v).openNow;
    expect(open(23, 10)).toBe(false);
    expect(open(23, 11)).toBe(true);
    expect(open(23, 17)).toBe(false);
    for (const day of [24, 26, 28, 30]) {
      expect(open(day, 10)).toBe(true);
      expect(open(day, 18)).toBe(true);
      expect(open(day, 19)).toBe(false);
    }
    expect(open(25, 12)).toBe(false);
    const facts = guideFacts(v, v.key, "test", fromLocal("2026-12-28", 720, zone));
    expect(facts.find((f) => f.attribute === "last_entry_offset")?.value).toEqual({ minutes: 90 });
    expect(guideFacts(v, v.key, "test", fromLocal("2026-12-31", 0, zone))).toEqual([]);
  });

  it("uses open lanes, including the Tuesday league break and the later Thursday start", () => {
    const bowl = GUIDE.find((v) => v.key === "homefield_bowl")!;
    const open = (date: string, at: number) => evaluateHours({ osm: bowl.hours }, fromLocal(date, at, zone), zone, bowl).openNow;
    expect(evaluateHours({ osm: bowl.hours }, now, zone, bowl).approximate).toBe(false);
    expect(open("2026-12-19", 30)).toBe(true);
    expect(open("2026-12-15", 17 * 60)).toBe(true);
    expect(open("2026-12-15", 20 * 60)).toBe(false);
    expect(open("2026-12-15", 21 * 60 + 30)).toBe(true);
    expect(open("2026-12-17", 21 * 60 + 30)).toBe(false);
    expect(open("2026-12-17", 22 * 60)).toBe(true);
  });

  it("honors published exceptions and keeps the age floor separate from slot availability", () => {
    const vr = GUIDE.find((v) => v.key === "5th_dimension_vr")!;
    const facts = guideFacts(vr, "test", "run", now);
    expect(facts.find((f) => f.attribute === "age_limit")?.value).toEqual({ minAge: 8 });
    expect(facts.find((f) => f.attribute === "admission_status")).toBeUndefined();
    const open = (day: string, hour: number) => evaluateHours({ osm: vr.hours }, fromLocal(day, hour * 60, zone), zone, vr).openNow;
    expect(open("2026-12-18", 21)).toBe(true);
    expect(open("2026-12-24", 19)).toBe(false);
    expect(open("2026-12-25", 15)).toBe(false);
  });

  it("uses ICP's last ticket cutoff on ordinary and early closing days and retires the show", () => {
    const icp = GUIDE.find((v) => v.key === "icp_ludlow")!;
    const open = (date: string, at: number) => evaluateHours({ osm: icp.hours }, fromLocal(date, at, zone), zone, icp).openNow;
    const facts = guideFacts(icp, "test", "run", fromLocal("2027-01-11", 720, zone));
    expect(facts.find((f) => f.attribute === "last_entry_offset")).toMatchObject({ value: { minutes: 30 }, evidenceClass: "published" });
    expect(facts.find((f) => f.attribute === "price")?.value).toMatchObject({ min: 18 });
    expect(open("2026-12-17", 19 * 60)).toBe(true);
    for (const date of ["2026-12-24", "2026-12-31"]) {
      expect(open(date, 14 * 60 + 30)).toBe(true);
      expect(open(date, 15 * 60)).toBe(false);
      expect(open(date, 19 * 60)).toBe(false);
    }
    for (const date of ["2026-12-25", "2027-01-01"]) expect(open(date, 720)).toBe(false);
    expect(guideFacts(icp, "test", "run", fromLocal("2027-01-12", 0, zone))).toEqual([]);
  });

  it("keeps Katz’s unconfirmed holiday hours out of its verified regular schedule", () => {
    const deli = GUIDE.find((v) => v.key === "katzs_delicatessen")!;
    const open = (day: string, minute: number) =>
      evaluateHours({ osm: deli.hours }, fromLocal(day, minute, zone), zone, deli).openNow;
    expect(open("2026-12-19", 60)).toBe(true);
    expect(open("2026-12-24", 22 * 60 + 29)).toBe(true);
    expect(open("2026-12-24", 22 * 60 + 30)).toBe(false);
    expect(open("2026-12-25", 12 * 60)).toBeNull();
    expect(open("2026-12-26", 8 * 60 - 1)).toBeNull();
    expect(open("2026-12-26", 8 * 60)).toBe(true);
    expect(open("2026-12-30", 23 * 60)).toBe(false);
    expect(open("2026-12-31", 19 * 60)).toBeNull();
    expect(open("2027-01-01", 19 * 60)).toBeNull();
    expect(open("2027-01-02", 8 * 60 - 1)).toBeNull();
    expect(open("2027-01-02", 8 * 60)).toBe(true);
    expect(open("2027-01-02", 19 * 60 + 30)).toBe(true);
    expect(open("2027-01-03", 30)).toBe(true);
    expect(guideFacts(deli, "test", "run", fromLocal("2027-01-11", 0, zone))).toEqual([]);
  });

  it("separates Essex hall hours from Dia’s afternoon break and holiday closures", () => {
    const dia = GUIDE.find((v) => v.key === "broken_kilometer")!;
    const hall = GUIDE.find((v) => v.key === "essex_market")!;
    const open = (v: typeof dia, date: string, minute: number) =>
      evaluateHours({ osm: v.hours }, fromLocal(date, minute, zone), zone, v).openNow;
    for (const v of [dia, hall]) {
      expect(open(v, "2026-12-27", 13 * 60)).toBe(true);
      for (const date of ["2026-12-25", "2027-01-01"]) {
        expect(open(v, date, 13 * 60), v.name + " " + date).toBe(false);
      }
      expect(guideFacts(v, "test", "run", now).find((f) => f.attribute === "price")?.value).toMatchObject({ free: true });
    }
    for (const eve of ["2026-12-24", "2026-12-31"]) {
      expect(open(dia, eve, 13 * 60)).toBe(false);
      expect(open(hall, eve, 13 * 60)).toBeNull();
    }
    expect(open(dia, "2026-12-27", 15 * 60)).toBe(false);
    expect(open(dia, "2026-12-27", 15 * 60 + 30)).toBe(true);
    expect(open(hall, "2026-12-27", 15 * 60)).toBe(true);
    expect(open(hall, "2026-12-27", 18 * 60)).toBe(false);
    expect(guideFacts(dia, "test", "run", now).find((f) => f.attribute === "wheelchair")?.value).toEqual({ value: "no" });
  });

  it("keeps Ridge Hill climbs ticketed with regular pass prices and no inferred holiday hours", () => {
    const gym = GUIDE.find((v) => v.key === "hapik_yonkers")!;
    const open = (day: string, hour: number) =>
      evaluateHours({ osm: gym.hours }, fromLocal(day, hour * 60, zone), zone, gym).openNow;
    for (const date of ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"]) expect(open(date, 15)).toBeNull();
    expect(open("2026-12-26", 11)).toBe(true);
    expect(open("2027-01-06", 13)).toBe(false);
    expect(open("2027-01-06", 14)).toBe(true);
    const facts = guideFacts(gym, "test", "run", fromLocal("2027-01-06", 900, zone));
    expect(facts.find((f) => f.attribute === "price")?.value).toMatchObject({ min: 23.90, max: 29.90 });
    expect(facts.find((f) => f.attribute === "admission")?.value).toMatchObject({ requirement: "ticket" });
    expect(facts.find((f) => f.attribute === "min_useful_minutes")?.value).toEqual({ minutes: 110 });
  });

  it("uses Krause’s posted public hours and keeps holiday gallery visits unconfirmed", () => {
    const krause = GUIDE.find((v) => v.key === "krause_orchard")!;
    const smith = GUIDE.find((v) => v.key === "ki_smith_forsyth")!;
    const open = (v: typeof krause, day: number, hour: number) =>
      evaluateHours({ osm: v.hours }, fromLocal(`2026-12-${day}`, hour * 60, zone), zone, v).openNow;
    expect(open(krause, 18, 16)).toBe(true);
    expect(open(krause, 18, 17)).toBe(false);
    expect(open(krause, 19, 17)).toBe(true);
    for (const day of [20, 21, 22]) expect(open(krause, day, 13)).toBeNull();
    expect(open(smith, 20, 13)).toBe(true);
    for (const gallery of [krause, smith]) {
      for (const day of [24, 25, 26, 27, 30, 31]) expect(open(gallery, day, 13)).toBeNull();
    }
    expect(guideFacts(smith, "test", "run", fromLocal("2027-01-04", 0, zone))).toEqual([]);
    const address = guideFacts(krause, "test", "run", now).find((f) => f.attribute === "address");
    expect(address).toMatchObject({ value: { value: "149 Orchard Street, New York, NY 10002" }, evidenceClass: "published" });
    expect(address?.evidence).toContain("krausegallery.com/about");
  });

  it("publishes free bitforms admission without assuming the gallery opens over the holidays", () => {
    const gallery = GUIDE.find((v) => v.key === "bitforms")!;
    const facts = guideFacts(gallery, "test", "run", fromLocal("2026-12-23", 720, zone));
    expect(facts.find((f) => f.attribute === "price")?.value).toMatchObject({ free: true });
    expect(facts.find((f) => f.attribute === "outing_tip")?.evidence).toContain("exhibition/to-see-for-oneself");
    const open = (date: string) => evaluateHours({ osm: gallery.hours }, fromLocal(date, 780, zone), zone, gallery).openNow;
    for (const date of ["2026-12-24", "2026-12-27", "2026-12-31", "2027-01-01"]) expect(open(date)).toBeNull();
    expect(open("2027-01-03")).toBe(false);
    expect(open("2027-01-09")).toBe(true);
    expect(guideFacts(gallery, "test", "run", fromLocal("2027-01-10", 0, zone))).toEqual([]);
  });

  it("keeps the children's museum's dated holiday exceptions alongside regular January hours", () => {
    const museum = GUIDE.find((v) => v.key === "westchester_childrens_museum")!;
    const at = (day: number, minute: number) => fromLocal(`2026-12-${day}`, minute, zone);
    const open = (day: number, minute = 720) => evaluateHours({ osm: museum.hours }, at(day, minute), zone, museum).openNow;
    for (const day of [22, 24, 25, 31]) expect(open(day), String(day)).toBe(false);
    expect(open(29, 569)).toBe(false);
    expect(open(29, 570)).toBe(true);
    expect(open(29, 1049)).toBe(true);
    expect(open(29, 1050)).toBe(false);
    expect(guideFacts(museum, "test", "run", at(30, 720))).toContainEqual(
      expect.objectContaining({ attribute: "price", value: expect.objectContaining({ min: 16 }) }),
    );
    const january = (day: number) => fromLocal(`2027-01-${String(day).padStart(2, "0")}`, 720, zone);
    expect(evaluateHours({ osm: museum.hours }, january(1), zone, museum).openNow).toBeNull();
    expect(evaluateHours({ osm: museum.hours }, january(2), zone, museum).openNow).toBe(true);
    expect(evaluateHours({ osm: museum.hours }, january(5), zone, museum).openNow).toBe(false);
    expect(guideFacts(museum, "test", "run", january(11))).toEqual([]);
  });

  it("does not carry the Main Street pub’s overnight hours across unconfirmed holidays", () => {
    const pub = GUIDE.find((v) => v.key === "francey_bradys")!;
    const at = (day: number, hour: number) => fromLocal(`2026-12-${day}`, hour * 60, zone);
    const hours = (day: number, hour: number) => evaluateHours({ osm: pub.hours }, at(day, hour), zone, pub);
    expect(hours(23, 23)).toMatchObject({ openNow: true, closeUnconfirmed: true, interval: { close: at(24, 0) } });
    expect(hours(26, 3).openNow).toBeNull();
    expect(hours(26, 10).openNow).toBe(false);
    expect(hours(26, 11)).toMatchObject({ openNow: true, approximate: false, interval: { close: at(27, 4) } });
    expect(hours(27, 4).openNow).toBe(false);
    expect(guideFacts(pub, "test", "run", at(31, 0))).toEqual([]);
  });
});

describe("restaurant details near Bronxville", () => {
  it("uses Loreley's all-ages restaurant hours instead of its private lounge rule", () => {
    const v = GUIDE.find((row) => row.key === "loreley_beer_garden")!;
    const lateFriday = fromLocal("2026-12-19", 60, zone);
    const sundayDinner = fromLocal("2026-12-20", 22 * 60 + 30, zone);
    const facts = guideFacts(v, v.key, "test", lateFriday);
    const open = (key: string) =>
      evaluateHours(facts.find((f) => f.attribute === key)!.value as { osm: string }, lateFriday, zone, v).openNow;
    expect(open("opening_hours")).toBe(true);
    expect(open("kitchen_hours")).toBe(false);
    expect(evaluateHours({ osm: v.kitchenHours! }, sundayDinner, zone, v).openNow).toBe(true);
    expect(v.minAge).toBe(0);
    expect(v.tip).not.toMatch(/21\+|photo ID|lounge/i);
    expect(v.sources).toEqual(expect.arrayContaining([
      "https://www.loreleynyc.com/heated-winter-wonderland",
      "https://www.loreleynyc.com/where-to-find-shareable-bites-lower-east-side",
    ]));
  });

  it("rules out dinner at the three closed venues at 11:25 pm Friday and stops Whitebird at the kitchen cutoff", () => {
    const at = (minutes: number) => fromLocal("2026-12-18", minutes, zone);
    for (const key of ["east_harbor_yonkers", "rosies_bistro", "tuckd_away", "whitebird_tavern"]) {
      const v = GUIDE.find((row) => row.key === key)!;
      const facts = guideFacts(v, key, "test", at(1200));
      const hours = facts.find((f) => f.attribute === "opening_hours")!.value as { osm: string };
      expect(evaluateHours(hours, at(1200), zone, v).openNow, key).toBe(true);
      expect(evaluateHours(hours, at(1405), zone, v).openNow, key).toBe(key === "whitebird_tavern");
      expect(evaluateHours(hours, at(1415), zone, v).openNow, key).toBe(false);
      if (key === "rosies_bistro") {
        expect(facts.some(f => f.attribute === "menu_preview" || f.attribute === "links")).toBe(false);
      } else {
        expect(facts.find((f) => f.attribute === "menu_preview")?.value).toMatchObject({ items: v.menu!.items });
        expect(facts.find((f) => f.attribute === "links")?.value).toEqual({ menu: v.menu!.url });
      }
      expect(facts.some((f) => f.attribute === "price")).toBe(false);
    }
  });
});
