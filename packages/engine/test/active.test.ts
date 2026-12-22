import { describe, expect, it } from "vitest";
import { isActive } from "../src/active.js";
import type { Candidate, FactView } from "../src/types.js";

const fact = (value: unknown): FactView => ({ value, confidence: 0.9, evidenceClass: "published", independentSources: 1, validUntil: null });

function venue(category: Candidate["category"], subtype?: string): Candidate {
  return {
    kind: "venue", name: "Place", category, id: "id", venueId: "id", point: { lat: 40.95, lon: -73.84 },
    timezone: "America/New_York", excluded: false, hasLandmarkId: false, boost: 0,
    facts: subtype ? { subtype: fact({ value: subtype }) } : {},
  };
}

describe("physical participation for the Active mood", () => {
  it("accepts sports and movement-based games", () => {
    for (const kind of ["archery", "climbing", "bouldering", "pickleball", "ice_rink", "miniature_golf", "table_tennis", "trampoline_park"]) {
      expect(isActive(venue("activity", kind)), kind).toBe(true);
    }
    expect(isActive(venue("bowling"))).toBe(true);
    expect(isActive(venue("bar", "bowling_bar"))).toBe(true);
  });

  it("excludes restaurants, passive entertainment and sightseeing even beside a rink", () => {
    const tree = venue("viewpoint", "holiday_lights");
    tree.facts.outing_tip = fact({ text: "Find the tree beside the rink. Walk inside and take a photo." });
    for (const place of [tree, venue("restaurant"), venue("arcade"), venue("bar", "sports_bar"), venue("activity", "photo_booth"),
      venue("activity", "board_games"), venue("activity", "pottery_painting"), venue("activity", "casino")]) {
      expect(isActive(place)).toBe(false);
    }
  });

  it("requires evidence of an outdoor route", () => {
    const park = venue("park");
    expect(isActive(park)).toBe(false);
    park.facts.outing_tip = fact({ text: "Read the signs and spot downtown from the hill." });
    expect(isActive(park)).toBe(false);
    park.facts.outing_tip = fact({ text: "Walk the Forest Sanctuary trails into the meadows." });
    expect(isActive(park)).toBe(true);
    const preserve = venue("park");
    preserve.facts.destination = fact({ kind: "nature", note: "Woodland trails and Hudson views" });
    expect(isActive(preserve)).toBe(true);
  });

  it("checks the event itself, independent of its host and broad sports label", () => {
    const event = (name: string, interests: string[] = []) => isActive({
      ...venue("activity", "ice_rink"), kind: "occurrence", name, facts: {
        subtype: fact({ value: "ice_rink" }), event_kind: fact({ interests }),
      },
    });
    for (const name of ["Skate on Cross County’s pop-up synthetic rink", "Join a public ice skating session", "New Year’s Day hike", "Drop-in pickleball", "Yoga in the park"]) {
      expect(event(name), name).toBe(true);
    }
    expect(event("Winter garden walk", ["outdoors"])).toBe(true);
    expect(event("Garden walk photography exhibition", ["outdoors"])).toBe(false);
    expect(event("Garden lights", ["outdoors", "festivals"])).toBe(false);
    expect(event("Adult beginner clinic", ["sports"])).toBe(true);
    for (const name of ["Watch the skating exhibition", "Basketball finals", "Tabletop night", "Hockey vs. the Rangers", "Holiday lights", "Film screening about hiking"]) {
      expect(event(name, ["sports"]), name).toBe(false);
    }
  });
});
