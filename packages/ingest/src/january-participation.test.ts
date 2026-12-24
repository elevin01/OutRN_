import {it, expect} from "vitest";
import {fromLocal} from "@outrn/core";
import {evaluateHours} from "@outrn/facts";
import {GUIDE} from "./guide-data.js";
import {guideFacts} from "./guide.js";

const tz = "America/New_York";
const at = (date:string, minutes:number) => fromLocal(date,minutes,tz);
const venue = (id:string) => GUIDE.find(v=>v.key===id)!;
const open = (id:string, day:string, minute:number) =>
  evaluateHours({osm:venue(id).hours!}, at(day,minute),tz,venue(id)).openNow;

it("resumes regular activity hours without carrying them through the holiday gap",()=>{
  for (const key of ["gather_paper_clay","gotham_archery_manhattan"]) {
    expect(open(key,"2026-12-22",17*60)).toBe(true);
    for (const day of ["2026-12-24","2026-12-26","2026-12-31","2027-01-01"])
      expect(open(key,day,17*60)).toBeNull();
    expect(open(key,"2027-01-09",17*60)).toBe(true);
    expect(guideFacts(venue(key),"a","b",at("2027-01-18",0))).toEqual([]);
  }
  expect(open("gather_paper_clay","2027-01-09",15*60)).toBe(false);
  expect(open("gather_paper_clay","2027-01-11",19*60+15)).toBe(true);
  const lesson=venue("gotham_archery_manhattan");
  expect(lesson).toMatchObject({admission:"reservation",minAge:10,leadMinutes:15,price:{min:45}});
});

it("uses the Rock Club's dated exceptions alongside its regular hours", () => {
  const key = "rock_club_new_rochelle";
  expect(open(key, "2026-12-24", 14 * 60)).toBe(false);
  expect(open(key, "2026-12-25", 14 * 60)).toBe(false);
  expect(open(key, "2026-12-26", 17 * 60)).toBe(true);
  expect(open(key, "2026-12-31", 16 * 60 + 59)).toBe(true);
  expect(open(key, "2026-12-31", 17 * 60)).toBe(false);
  expect(open(key, "2027-01-01", 13 * 60 + 59)).toBe(false);
  expect(open(key, "2027-01-01", 14 * 60)).toBe(true);
  expect(open(key, "2027-01-09", 17 * 60)).toBe(true);
  expect(guideFacts(venue(key), "a", "b", at("2027-01-18", 0))).toEqual([]);
});
