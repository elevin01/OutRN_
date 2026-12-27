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
    ["new_rochelle", 40.838, -73.783], // Southern tip of City Island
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
    // The two public walking routes use a daylight window, independent of holiday business hours.
    if (venue.hours === "Mo-Su sunrise-sunset") continue;
    for (const date of ["2026-12-31T14:00", "2026-12-31T21:00", "2027-01-01T15:00", "2027-01-02T00:15"]) {
      const when = new Date(date + ":00-05:00");
      const result = evaluateHours({ osm: venue.hours }, when, "America/New_York", venue);
      expect(result.openNow, venue.name + " " + date).not.toBe(true);
    }
  }
});

it.each([["16:00", 3999], ["19:30", 4299]] as const)(
  "checks supervision and gear before offering the %s jump", (time, cents) => {
    const jump = (company: "alone" | "family", youngestAge: number, maxCents?: number) =>
      picks(time, {
        company, youngestAge, origin: { lat: 40.860, lon: -73.891 }, travelMode: "walk", mood: "active",
        ...(maxCents && { budget: { kind: "max", currency: "USD", maxCents } }),
      }).items.find(i => i.name.includes("Sky Zone"));
    expect(jump("alone", 12)).toBeUndefined();
    for (const offer of [jump("family", 12), jump("alone", 13), jump("alone", 17)]) {
      expect(offer?.status).toBe("check_first");
      expect(offer?.copy.sentence).toContain("parent or guardian signs the waiver for under-18s and stays for under-13s");
    }
    expect(jump("alone", 25, cents)).toBeUndefined();
    const check = jump("alone", 25, cents + 500)!;
    expect(check.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
    expect(check.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  },
);

it("keeps Throggs Neck in range for drivers and checks indoor archery appointments near Mamaroneck", () => {
  const origin = { lat: 40.805, lon: -73.796 };
  const drive = picks("14:45", { travelMode: "drive", origin });
  expect(drive.request.origin).toEqual(origin);
  expect(drive.items).toHaveLength(3);

  const lesson = (time: string) => picks(time, {
    areaId: "new_rochelle", origin: { lat: 40.953, lon: -73.724 }, travelMode: "walk", mood: "active",
  }).items.find(i => i.name === "Extreme Archery");
  expect(lesson("14:45")).toMatchObject({
    subtype: { id: "archery" }, status: "check_first", price: { minCents: 4500 },
    actions: { phone: "+1 914-777-7500" },
  });
  expect(lesson("16:55")).toBeUndefined();
});

it("plans from SUNY Maritime on default transit without a shortcut to City Island", () => {
  const origin = { lat: 40.805, lon: -73.796 };
  for (const time of ["10:00", "14:45", "17:30", "19:30", "21:30"]) {
    const page = picks(time, { origin });
    expect(page.request).toMatchObject({ origin, travelMode: "transit", travelModeIsDefault: true });
    expect(new Set(page.items.map(i => i.placeId)).size).toBe(3);
    expect(page.items.some(i => /Clipper Coffee|Seafood City|City Island Bridge/.test(i.name))).toBe(false);
  }
  const visit = (time: string) => picks(time, { origin, categories: ["museum"], windowMinutes: 60 }).items
    .find(i => i.name.includes("Fort Schuyler"));
  expect(visit("10:00")).toMatchObject({ price: { kind: "free" } });
  expect(visit("16:05")).toBeUndefined();
  const sunday = RecommendationResponse.parse(search({ areaId: "bronx", origin, windowMinutes: 60 },
    new Date("2026-12-27T10:00:00-05:00"), [], policies, false));
  expect(sunday.items.some(i => i.name.includes("Fort Schuyler"))).toBe(false);
  expect(sunday.items.some(i => i.name === "My Bakery Double Cafe")).toBe(true);
});

it("offers nearby stops in short Pelham Bay and City Island windows, with the bridge walk only in daylight", () => {
  const pelham = { origin: { lat: 40.852, lon: -73.827 }, windowMinutes: 60 };
  for (const time of ["19:30", "21:30"]) {
    const page = picks(time, pelham);
    expect(page.items).toHaveLength(3);
    expect(page.items.find(i => i.name === "Shamrock Inn")).toMatchObject({
      status: "check_first", actions: { phone: "+1 347-281-8165" },
    });
  }
  const island = { areaId: "new_rochelle", origin: { lat: 40.850, lon: -73.787 }, windowMinutes: 60 };
  const morning = picks("10:00", island);
  expect(morning.items.map(i => i.name)).toEqual(expect.arrayContaining(["Clipper Coffee", "City Island Bridge walk"]));
  for (const time of ["17:30", "19:30", "21:30"]) {
    const names = picks(time, island).items.map(i => i.name);
    expect(names).toContain("Seafood City");
    expect(names).not.toContain("City Island Bridge walk");
  }
});
