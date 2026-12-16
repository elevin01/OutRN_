import { describe, expect, it } from "vitest";
import { RecommendationRequest } from "@outrn/contracts";
import { areas } from "@outrn/contracts/fixtures";
import { startingPointQuery } from "./starting-point";

const plan: RecommendationRequest = {
  areaId: "les",
  windowMinutes: 60,
  travelMode: "transit",
  budget: { kind: "free" },
  categories: ["park"],
  youngestAge: 12,
  features: ["wheelchair"],
};

describe("changing the starting point", () => {
  it("returns from an area center to the nearest device area without resetting the plan", () => {
    const origin = { lat: 40.941, lon: -73.835 };
    const next = startingPointQuery(areas, plan, origin);
    expect(RecommendationRequest.parse(next)).toEqual({
      ...plan,
      areaId: "bronxville",
      origin,
    });
  });

  it("refreshes a stale device fix after moving between areas", () => {
    const previous = { ...plan, origin: { lat: 40.719, lon: -73.988 } };
    const next = startingPointQuery(areas, previous, {
      lat: 40.94,
      lon: -73.836,
    });
    expect(next?.areaId).toBe("bronxville");
    expect(next?.origin).toEqual({ lat: 40.94, lon: -73.836 });
    expect(previous.origin.lat).toBe(40.719);
  });

  it.each(["les", "bronxville"])(
    "removes device coordinates for a manual start in %s and keeps the chosen mode",
    (areaId) => {
      const previous = { ...plan, origin: { lat: 40.719, lon: -73.988 } };
      const next = startingPointQuery(areas, previous, areaId);
      expect(next).not.toHaveProperty("origin");
      expect(next).toEqual({ ...plan, areaId });
    },
  );

  it("uses advertised defaults without a plan and does not invent a missing area", () => {
    const area = areas.areas[0]!;
    expect(startingPointQuery(areas, undefined, area.id)).toEqual({
      areaId: area.id,
      windowMinutes: areas.filters.defaultWindowMinutes,
      travelMode: area.defaultTravelMode,
    });
    expect(startingPointQuery(areas, plan, "removed")).toBeUndefined();
    expect(
      startingPointQuery({ ...areas, areas: [] }, plan, area.center),
    ).toBeUndefined();
  });

  it("keeps an out-of-range fix for server validation instead of silently using a center", () => {
    const origin = { lat: 34.052, lon: -118.244 };
    expect(startingPointQuery(areas, plan, origin)?.origin).toEqual(origin);
  });
});
