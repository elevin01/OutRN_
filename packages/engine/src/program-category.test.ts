import { expect, it } from "vitest";
import type { Category } from "@outrn/core";
import type { Candidate, CategoryPolicy } from "./types.js";
import { evaluateFeasibility } from "./feasibility.js";

const point = { lat: 40.936, lon: -73.878 };
const timezone = "America/New_York";
const policy: CategoryPolicy = { category:"event_site", minUsefulMinutes:0, admissionBufferMinutes:5,
  kitchenCloseOffsetMinutes:null, lastEntryDefaultMinutes:null, activityType:"entertainment" };

function check(
  title: string, interests: string[], category: Category,
  status: "scheduled" | "cancelled" | "sold_out" = "scheduled", programCategory?: "gallery",
) {
  const start = new Date("2026-12-22T23:30Z");
  const id = "performer";
  const show: Candidate = {
    id, name:title, kind:"occurrence", category:"event_site", point, timezone, venueId:"host",
    excluded:false, hasLandmarkId:false, boost:0,
    occurrence:{id,title,start,end:new Date(+start+3600000),lateEntry:false,entryCutoff:null,status},
    facts:{event_kind:{value:{interests, programCategory},evidenceClass:"published",independentSources:1,validUntil:null,confidence:0.9}},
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

it("uses documented gallery classification and keeps ordinary art programs and cancellations out", () => {
  expect(check("Explore color and form", ["art"], "gallery", "scheduled", "gallery").class).not.toBe("ineligible");
  expect(check("Explore color and form", ["art"], "gallery", "sold_out", "gallery").class).toBe("ineligible");
  expect(check("Open studio workshop", ["art"], "gallery").excludedBy).toBe("NOT_REQUESTED");
  expect(check("Landscape exhibition", ["art"], "gallery").excludedBy).toBe("NOT_REQUESTED");
});

it.each([
  "Team up on puzzles or pick a board game with the kids",
  "Build with the library’s LEGO bricks",
  "Join Timeless Trivia’s adult team tournament",
  "Sing along and play Radio Bingo on Christmas Eve",
  "Join a table at Long Island Tabletop",
])("matches participatory games under Activity: %s", (title) => {
  expect(check(title, ["games"], "activity").class).not.toBe("ineligible");
  expect(check(title, [], "activity").excludedBy).toBe("NOT_REQUESTED");
  expect(check(title, ["games"], "activity", "sold_out").class).toBe("ineligible");
});

it.each([
  "Watch chess players compete",
  "Watching the pros play chess",
  "Join the audience for the chess finals",
  "Join a chess lecture",
  "Join us for a film about trivia",
  "New Year’s Eve party with food, music and games",
  "Play the band’s new single",
])("does not infer a game to join: %s", (title) => {
  expect(check(title, ["games"], "activity").excludedBy).toBe("NOT_REQUESTED");
});
