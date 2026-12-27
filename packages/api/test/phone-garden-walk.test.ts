import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { combine } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { seasonalEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
function walk(start: string, company = "alone", windowMinutes = 120, feeds: Parameters<typeof search>[2] = []) {
  const now = new Date(start + ":00-05:00");
  const result = search({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, windowMinutes, travelMode: "drive",
    company, youngestAge: company === "family" ? 8 : 23, mood: "active", budget: { kind: "free" },
    backBy: new Date(+now + windowMinutes * 60000).toISOString(),
  }, now, feeds, policies, false);
  return RecommendationResponse.parse(result).items.find(i => i.name.includes("Walled Garden"));
}

it("offers a free self-guided evening walk after opening with time to get home", () => {
  const pick = walk("2026-12-22T18:00")!;
  expect(pick).toMatchObject({
    placeName: "Untermyer Gardens", status: "check_first", price: { kind: "free" },
    event: { startsAt: "2026-12-22T21:30:00.000Z", endsAt: "2026-12-23T01:00:00.000Z",
      dropIn: true, entryCutoffAt: "2026-12-23T00:30:00.000Z" },
  });
  expect(pick.copy.sentence).toContain("lit paths");
  expect(pick.caveats.find(caveat => caveat.code === "HOURS_APPROXIMATE")?.text)
    .toBe("check with the organizer for weather-related schedule changes");
  expect(pick.copy.sentence).toContain("7:30");
  expect(pick.copy.summary).toContain("drop in 4:30pm–8pm");
  expect(pick.plan.find(step => step.kind === "arrive")?.text).not.toContain("joining late");
  expect(walk("2026-12-26T18:05", "family")?.status).toBe("check_first");
  expect(walk("2027-01-03T17:00", "date")).toBeDefined();
});

it("does not send walkers to a closed, expired or unreachable illumination", () => {
  // From downtown, the drive and entry buffers put arrival exactly at 7:30pm.
  const last = walk("2026-12-22T19:03");
  expect(last?.timing.arriveAt).toBe("2026-12-23T00:30:00.000Z");
  expect(last?.event?.arrivalExpiresAt).toBe("2026-12-23T00:30:00.001Z");
  expect(last?.plan.find(step => step.kind === "entry_by")?.text).toBe("Get in by 7:30pm");
  expect(walk("2026-12-22T19:04")).toBeUndefined();
  for (const time of ["2026-12-22T19:20", "2026-12-24T18:00", "2026-12-25T18:00", "2027-01-04T18:00"]) {
    expect(walk(time), time).toBeUndefined();
  }
  expect(walk("2026-12-22T18:00", "family", 60)).toBeUndefined();
});

it("keeps the confirmed Christmas cancellation from resurfacing through a stale calendar", () => {
  const now = new Date("2026-12-25T18:00:00-05:00");
  const nextNight = seasonalEvents(now).find(row => row.id === "untermyer-lights:2026-12-26")!;
  const stale = { ...nextNight, id: "calendar-illumination-dec25", status: "scheduled",
    start: "2026-12-25T21:30:00.000Z", end: "2026-12-26T01:00:00.000Z", entryCutoff: "2026-12-26T00:30:00.000Z" };
  const feeds = [{ source: "calendars", time: +now, events: [stale] }];
  expect(combine([], feeds, now)).toHaveLength(1);
  expect(walk("2026-12-25T18:00", "family", 120, feeds)).toBeUndefined();
});

it("includes both participatory events when a Tuckahoe Road afternoon extends past opening", () => {
  const result = search({
    areaId: "bronxville", origin: { lat: 40.953, lon: -73.844 }, travelMode: "drive", windowMinutes: 180,
    taste: [{ interest: "food", weight: 0.8 }], mood: "active", eventsOnly: true,
  }, new Date("2026-12-19T15:10:00-05:00"), [], policies, false);
  expect(RecommendationResponse.parse(result).items.map(i => i.name).sort()).toEqual([
    "Skate on Cross County’s pop-up synthetic rink", "Take a Walled Garden walk under 150,000 holiday lights",
  ]);
});

function crafts(at: string, windowMinutes: number, company = "family") {
  const now = new Date(at + ":00-05:00");
  return search({
    areaId: "yonkers", origin: { lat: 40.970, lon: -73.882 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company, youngestAge: company === "family" ? 8 : 25, mood: "culture",
    eventsOnly: true, taste: [{ interest: "art", weight: 1 }], budget: { kind: "free" },
  }, now, [], policies, false).items;
}

it.each([["2026-12-27", "16:05", 70, 42], ["2027-01-03", "16:20", 75, 47]] as const)(
  "fits the published free indoor shaker craft on %s on a short family walk",
  (day, time, window, usefulMinutes) => {
    const pick = crafts(day + "T" + time, window)[0];
    expect(pick).toMatchObject({
      name: "Make a glow-in-the-dark musical shaker at Untermyer",
      placeName: "Charles Cola Community Center", status: "ready", price: { kind: "free" },
      event: { startsAt: day + "T21:00:00.000Z", endsAt: day + "T23:00:00.000Z", dropIn: true },
      timing: { usefulMinutes },
    });
    expect(pick?.copy.sentence).toContain("Free, no reservation");
    expect(pick?.copy.sentence).not.toContain("parade");
  },
);

it("keeps the craft out of short, late, adult-only and unlisted searches", () => {
  const includesCraft = (items: ReturnType<typeof crafts>) => items.some(item => item.name.includes("musical shaker"));
  expect(includesCraft(crafts("2026-12-27T16:05", 50))).toBe(false);
  expect(includesCraft(crafts("2026-12-27T17:32", 85))).toBe(false);
  expect(includesCraft(crafts("2026-12-27T16:30", 85, "friends"))).toBe(false);
  expect(includesCraft(crafts("2027-01-10T16:20", 75))).toBe(false);
});
