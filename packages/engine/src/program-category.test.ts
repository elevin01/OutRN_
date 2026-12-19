import { expect, it } from "vitest";
import type { Category } from "@outrn/core";
import type { Candidate, CategoryPolicy } from "./types.js";
import { evaluateFeasibility } from "./feasibility.js";

const point = { lat: 40.936, lon: -73.878 };
const timezone = "America/New_York";
const policy: CategoryPolicy = { category:"event_site", minUsefulMinutes:0, admissionBufferMinutes:5,
  kitchenCloseOffsetMinutes:null, lastEntryDefaultMinutes:null, activityType:"entertainment" };

function check(title:string, interests:string[], category:Category, status:"scheduled"|"cancelled"|"sold_out"="scheduled") {
  const start = new Date("2026-12-22T23:30Z");
  const id = "performer";
  const show: Candidate = {
    id, name:title, kind:"occurrence", category:"event_site", point, timezone, venueId:"host",
    excluded:false, hasLandmarkId:false, boost:0,
    occurrence:{id,title,start,end:new Date(+start+3600000),lateEntry:false,entryCutoff:null,status},
    facts:{event_kind:{value:{interests},evidenceClass:"published",independentSources:1,validUntil:null,confidence:0.9}},
  };
  return evaluateFeasibility(show, {now:new Date(+start-1800000),windowMinutes:180,origin:point,mode:"walk",timezone,categories:[category]},policy);
}
it("matches the actual program at an event site and keeps cancellation and inventory gates",()=>{
  expect(check("Jazz trio",["live_music"],"live_music").class).not.toBe("ineligible");
  for(const status of ["cancelled","sold_out"] as const)
    expect(check("Jazz trio",["live_music"],"live_music",status).class).toBe("ineligible");
  expect(check("Recorded music laser show",["art"],"live_music").excludedBy).toBe("NOT_REQUESTED");
  expect(check("DJ set",["nightlife"],"live_music").excludedBy).toBe("NOT_REQUESTED");
});
it("distinguishes a participatory session from a spectator event",()=>{
  expect(check("Skate on Cross County’s pop-up synthetic rink",["sports"],"activity").class).not.toBe("ineligible");
  expect(check("Open studio workshop",["art"],"activity").class).not.toBe("ineligible");
  expect(check("Watch the skating exhibition",["sports"],"activity").excludedBy).toBe("NOT_REQUESTED");
  expect(check("Jazz trio",["live_music"],"activity").excludedBy).toBe("NOT_REQUESTED");
});
