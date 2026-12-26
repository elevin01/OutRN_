import { expect, it } from "vitest";
import { AreasResponse, RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { evaluateHours } from "@outrn/facts";
import { GUIDE } from "../../ingest/src/guide-data.js";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const at = (time: string) => new Date("2026-12-26T" + time + ":00-05:00");
const run = handler(policies, async () => [], () => at("14:45"));
const picks = (time: string, options: Partial<RecommendationRequest> = {}) =>
  RecommendationResponse.parse(search({ areaId: "bronx", windowMinutes: 180, ...options }, at(time), [], policies, false));

it("offers the Bronx separately from Bronxville and returns three reachable options at nearby centers without feeds", async () => {
  const response = await run(new Request("https://example.org/v1/areas"));
  const { areas, defaultAreaId } = AreasResponse.parse(await response.json());
  expect(defaultAreaId).toBe("yonkers");
  for (const areaId of ["yonkers", "bronx", "bronxville", "mount_vernon", "new_rochelle", "scarsdale"]) {
    const area = areas.find(a => a.id === areaId)!;
    expect(area.defaultTravelMode).toBe(areaId === "bronx" ? "transit" : "drive");
    for (const time of ["10:00", "14:45", "19:30"]) {
      const page = picks(time, { areaId });
      expect(page.request).toMatchObject({ origin: area.center, originIsDefault: true, travelMode: area.defaultTravelMode });
      expect(new Set(page.items.map(item => item.placeId)).size, areaId + " " + time).toBe(3);
    }
  }
});

it("keeps device fixes near a boundary instead of resetting to town centers", () => {
  for (const [areaId, lat, lon] of [
    ["mount_vernon", 40.876, -73.830], // Wakefield
    ["new_rochelle", 40.850, -73.787], // City Island
    ["scarsdale", 40.963, -73.810], // Eastchester
    ["yonkers", 40.898, -73.912], // Riverdale
    ["bronx", 40.808, -73.927], // Mott Haven
    ["bronxville", 40.950, -73.826], // Tuckahoe
  ] as const) {
    const origin = { lat, lon };
    const page = picks("14:45", { areaId, origin });
    expect(page.request).toMatchObject({ areaId, origin, originIsDefault: false });
    expect(page.items, areaId).toHaveLength(3);
  }
  expect(() => picks("14:45", { origin: { lat: 40.72, lon: -73.99 } })).toThrow(/outside/);
});

it("gives Active a daylight route and indoor play without substituting saved food or implying a booking", () => {
  const active: Partial<RecommendationRequest> = { mood: "active", travelMode: "walk", company: "friends", taste: [{ interest: "food", weight: 1 }] };
  function nearby(time: string, lat: number, lon: number) {
    return picks(time, { ...active, origin: { lat, lon } }).items;
  }
  expect(nearby("13:00", 40.890, -73.898)[0]).toMatchObject({
    name: expect.stringContaining("Putnam Greenway"), price: { kind: "free" },
  });
  expect(nearby("19:30", 40.890, -73.898).some(item => item.name.includes("Greenway"))).toBe(false);
  expect(nearby("18:05", 40.840, -73.895)[0]).toMatchObject({
    name: expect.stringContaining("Cary Leeds"), status: "check_first", interests: ["sports"],
  });
  expect(nearby("19:45", 40.823, -73.932)[0]).toMatchObject({
    subtype: { id: "pickleball" }, status: "check_first", price: { kind: "unknown" },
  });
  expect(nearby("16:00", 40.860, -73.890)[0]).toMatchObject({
    name: "Sky Zone Bronx", status: "check_first", price: { minCents: 3999 },
  });
  const glow = nearby("19:30", 40.860, -73.890);
  expect(glow).toHaveLength(1);
  expect(glow[0]).toMatchObject({
    name: expect.stringContaining("GLOW"), status: "check_first", price: { minCents: 4299, maxCents: null },
    event: { lateEntry: false, startsAt: "2026-12-27T01:00:00.000Z" },
  });
  expect(nearby("20:10", 40.860, -73.890).some(item => item.name.includes("GLOW"))).toBe(false);
});

it("blocks holiday closures and the unconfirmed overnight periods after them", () => {
  for (const venue of GUIDE.filter(v => v.area === "bronx" || v.key === "corner_pocket_yonkers")) {
    if (venue.category === "park") continue;
    for (const date of ["2026-12-31T14:00", "2026-12-31T21:00", "2027-01-01T15:00", "2027-01-02T00:15"]) {
      const when = new Date(date + ":00-05:00");
      const result = evaluateHours({ osm: venue.hours }, when, "America/New_York", venue);
      expect(result.openNow, venue.name + " " + date).not.toBe(true);
    }
  }
});
