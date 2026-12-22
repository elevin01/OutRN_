import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function nearEssex(day: number, maxCents: number, company = "alone", time = "13:00") {
  const at = new Date(`2026-12-${day}T${time}:00-05:00`);
  const { items } = RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, company, youngestAge: 23, windowMinutes: 120,
    categories: ["restaurant"], cuisines: ["chinese"], mood: "food", taste: [{ interest: "food", weight: 1 }],
    budget: { kind: "max", maxCents, currency: "USD" },
  }, at, [], policies, false));
  return items.find(i => i.name === "Fan Szechuan");
}

it("offers a checkable pickup snack near Delancey and Essex without promising stock or a meal price", () => {
  const snack = nearEssex(22, 595);
  expect(snack).toMatchObject({ status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 212-252-8999" } });
  expect(snack?.copy.sentence).toContain("mushroom hot and sour soup, listed from $5 for pickup");
  expect(snack?.reasons.some(note => note.code === "FITS_BUDGET")).toBe(false);
  expect(nearEssex(30, 1000, "friends", "18:30")?.copy.sentence).toContain("scallion pancake");
});

it("withholds Fan on unverified holidays, after the district closing time and after expiry", () => {
  for (const day of [24, 25, 31]) expect(nearEssex(day, 1000)).toBeUndefined();
  expect(nearEssex(26, 1095, "date", "21:30")).toBeUndefined();
});
