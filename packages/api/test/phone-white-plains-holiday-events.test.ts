import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const nye = "Hear live New Year’s Eve music in downtown White Plains";
const arctic = "Spot Arctic animals on the library’s Igloo walls with the kids";

function walking(at: string, windowMinutes: number, request: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + "-05:00");
  return search({
    areaId: "white_plains", origin: { lat: 41.033, lon: -73.770 }, travelMode: "walk",
    company: "family", youngestAge: 5, windowMinutes, eventsOnly: true, budget: { kind: "free" },
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), ...request,
  }, now, [], policies, false).items;
}

it("shows a short free New Year’s Eve music visit through the listed pedestrian gate", () => {
  const request = { company: "date", youngestAge: 25, categories: ["live_music"] };
  const [pick] = walking("2026-12-31T22:10", 100, request);
  expect(pick).toMatchObject({
    name: nye, status: "check_first", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2027-01-01T03:00:00.000Z", endsAt: "2027-01-01T05:30:00.000Z", dropIn: true, lateEntry: true },
    timing: { arriveAt: "2027-01-01T03:21:00.000Z", finishBy: "2027-01-01T04:39:00.000Z", usefulMinutes: 78 },
    actions: { websiteUrl: "https://www.cityofwhiteplains.com/CivicAlerts.aspx?AID=2263" },
  });
  expect(pick?.copy.sentence).toContain("Enter at Main and Church.");
  expect(pick?.caveats.map(note => note.code)).toContain("ADMISSION_UNKNOWN");
  expect(walking("2026-12-31T22:10", 55, request).some(item => item.name === nye)).toBe(false);
  expect(walking("2027-01-01T22:10", 100, request).some(item => item.name === nye)).toBe(false);
});

it("surfaces the half-hour Arctic hunt for a nearby family without promising tickets", () => {
  const request = { origin: { lat: 41.032, lon: -73.771 } };
  const [pick] = walking("2027-01-02T10:30", 75, request);
  expect(pick).toMatchObject({
    name: arctic, placeName: "White Plains Public Library", status: "check_first", price: { kind: "free" },
    event: { startsAt: "2027-01-02T16:00:00.000Z", endsAt: "2027-01-02T16:30:00.000Z", lateEntry: false },
    timing: { usefulMinutes: 30 }, actions: { websiteUrl: "https://calendar.whiteplainslibrary.org/event/17211869" },
  });
  expect(pick?.copy.sentence).toContain("Pick up free tickets at the Trove desk from 10:30am.");
  expect(pick?.caveats.map(note => note.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(walking("2027-01-02T10:30", 75, { ...request, company: "date", youngestAge: 25 }).some(item => item.name === arctic)).toBe(false);
  expect(walking("2027-01-02T10:54", 60, request).some(item => item.name === arctic)).toBe(false);
  expect(walking("2027-01-03T10:30", 75, request).some(item => item.name === arctic)).toBe(false);
});
