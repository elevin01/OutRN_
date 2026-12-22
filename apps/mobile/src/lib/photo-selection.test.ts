import { describe, expect, it } from "vitest";
import { distinctLeads, photoSubject, preferIllustration } from "./photo-selection";

describe("representative activity imagery", () => {
  it("matches a dated program to the activity instead of its host building", () => {
    const event = (name: string, interest: string) => ({ name, kind: "event" as const, category: { id: "library" }, interests: [interest] });
    expect(photoSubject(event("Holiday screening", "film"))).toBe("cinema");
    expect(photoSubject(event("Jazz trio", "live_music"))).toBe("jazz");
    expect(photoSubject(event("Paint pottery", "art"))).toBe("pottery");
    expect(photoSubject(event("Zumba for Kids", "sports"))).toBe("kids_dance");
    expect(photoSubject(event("Clay jazz quartet", "live_music"))).toBe("jazz");
    expect(photoSubject(event("Stand-up showcase", "comedy"))).toBe("comedy");
    expect(photoSubject(event("Skate on Cross County’s pop-up synthetic rink", "sports"))).toBe("skating");
    expect(photoSubject(event("Pickleball open play", "sports"))).toBe("pickleball");
    expect(preferIllustration(event("Holiday screening", "film"))).toBe(true);
    expect(preferIllustration({ category: { id: "park" } })).toBe(false);
  });

  it("uses the specific activity or food when the category is broad", () => {
    for (const [subtype, key] of [
      ["pottery_painting", "pottery"], ["archery", "archery"], ["billiards", "billiards"],
      ["miniature_golf", "miniature_golf"], ["virtual_reality", "virtual_reality"],
    ]) expect(photoSubject({ category: { id: "activity" }, subtype: { id: subtype } })).toBe(key);
    expect(photoSubject({ category: { id: "dessert" }, name: "Lost Borough Ice Cream" })).toBe("ice_cream");
    expect(photoSubject({ category: { id: "activity" }, subtype: { id: "__proto__" } })).toBe("activity");
  });

  it("gives three films distinct photos and keeps choices stable across renders", () => {
    const cards = ["a", "b", "c"].map(id => ({ id, photos: ["cinema1", "cinema2", "cinema3"] }));
    const assign = () => distinctLeads(cards, p => p);
    expect([...assign().values()].map(p => p[0])).toEqual(["cinema1", "cinema2", "cinema3"]);
    expect(assign()).toEqual(assign());
  });

  it("moves a flexible card when necessary, keeps a card's own alternatives, and tolerates exhausted pools", () => {
    const assigned = distinctLeads([
      { id: "a", photos: ["shared", "a-only"] },
      { id: "b", photos: ["shared"] },
      { id: "c", photos: ["shared"] },
      { id: "d", photos: [] },
    ], p => p);
    expect(assigned.get("a")).toEqual(["a-only", "shared"]);
    expect(assigned.get("b")).toEqual(["shared"]);
    expect(assigned.get("c")).toEqual([]);
    expect(assigned.get("d")).toEqual([]);
  });
});
