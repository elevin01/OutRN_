import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const now = new Date("2026-12-23T17:30:00-05:00");

function nearEssex(company: "alone" | "date", maxCents: number, category: "dessert" | "activity") {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, company, youngestAge: 23, windowMinutes: 120,
    categories: [category], ...(category === "dessert" && { mood: "food", taste: [{ interest: "food", weight: 1 }] }),
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, now, [], policies, false)).items;
}

it.each(["alone", "date"] as const)("keeps Essex purchases unpriced and checkable for %s", (company) => {
  for (const cap of [500, 699, 700]) {
    const rolls = nearEssex(company, cap, "dessert").find(i => i.name === "Minus Celsius Ice Cream")!;
    const jewelry = nearEssex(company, cap, "activity").find(i => i.name === "Brooklyn Charm")!;
    expect(rolls.actions.phone).toBe("+1 407-797-7174");
    expect(jewelry.actions.phone).toBe("+1 917-230-0643");
    expect(rolls.copy.sentence).toContain(company === "alone" ? "Matcha Madness" : "toppings");
    expect(jewelry.copy.sentence).toContain("pickup");
    expect(jewelry.caveats.map(note => note.code)).toContain("ADMISSION_UNKNOWN");
    for (const item of [rolls, jewelry]) {
      expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
      expect(item.caveats.some(note => note.code === "PRICE_UNKNOWN")).toBe(true);
      expect(item.reasons.some(note => note.code === "FITS_BUDGET")).toBe(false);
      expect(item.copy.sentence).toMatch(/call.*price/i);
      expect(item.copy.sentence).not.toMatch(/\$|unlimited/i);
    }
  }
  expect(nearEssex(company, 0, "dessert").some(i => i.name === "Minus Celsius Ice Cream")).toBe(false);
  expect(nearEssex(company, 0, "activity").some(i => i.name === "Brooklyn Charm")).toBe(false);
});
