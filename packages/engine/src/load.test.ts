import { describe, expect, it } from "vitest";
import { expiredGuideListing, type ListingFacts } from "./load.js";

describe("guide expiry before the next materialization", () => {
  const expiry = new Date("2026-12-24T05:00:00Z");
  const name = { sources: ["local_guide"], evidence_class: "published" as const, value: { value: "Escape Room" }, valid_until: expiry.toISOString() };
  const operating = { ...name, sources: ["founder"], value: { status: "operating" }, valid_until: null };

  it("ignores incidental evidence at the exact cutoff, leaving ordinary venues alone", () => {
    const incidental: ListingFacts = {
      queue: { ...name, sources: ["user_observation"], evidence_class: "observation", value: { value: "short" }, valid_until: null },
      opening_hours: { ...name, sources: ["firstparty_found"], value: { osm: "Mo-Fr 12:00-19:00" }, valid_until: null },
      business_status: { ...operating, sources: ["osm"], evidence_class: "estimate" },
      outing_tip: { ...name, evidence_class: "estimate", value: { text: "Try a puzzle" }, valid_until: null },
      entry_rules: { ...name, value: { requiresGroup: true }, valid_until: null },
    };
    expect(expiredGuideListing({}, expiry)).toBe(false);
    expect(expiredGuideListing({ opening_hours: incidental["opening_hours"]! }, expiry)).toBe(false);
    expect(expiredGuideListing({ name, ...incidental }, new Date(+expiry - 1))).toBe(false);
    expect(expiredGuideListing({ name, ...incidental }, expiry)).toBe(true);
    expect(expiredGuideListing({ name, business_status: { ...operating, evidence_class: "estimate" } }, expiry)).toBe(true);
  });

  it("keeps independent published identities and direct founder checks", () => {
    const category = { ...name, sources: ["osm"], value: { value: "activity" }, valid_until: null };
    expect(expiredGuideListing({ name, category }, expiry)).toBe(false);
    expect(expiredGuideListing({ name: { ...name, sources: ["overture"], valid_until: null }, category: { ...category, sources: ["local_guide"], valid_until: name.valid_until } }, expiry)).toBe(false);
    expect(expiredGuideListing({ name, business_status: operating }, expiry)).toBe(false);
    expect(expiredGuideListing({ name, business_status: { ...operating, valid_until: name.valid_until } }, expiry)).toBe(true);
  });
});
