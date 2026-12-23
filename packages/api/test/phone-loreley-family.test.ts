import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function familyDinner(at: string, youngestAge = 8) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
    windowMinutes: 180, company: "family", youngestAge,
    budget: { kind: "max", maxCents: 2000, currency: "USD" },
  }, new Date(at + ":00-05:00"), [], policies, false)).items;
}

it("describes Loreley's all-ages winter garden without applying its private lounge rule", () => {
  const item = familyDinner("2026-12-23T21:00").slice(0, 3)
    .find(i => i.placeName === "Loreley Beer Garden")!;
  expect(item).toBeDefined();
  expect(item.ageLimit).toBeNull();
  expect(item.copy.sentence).toContain("heated Winter Wonderland");
  expect(item.copy.sentence).toContain("$16 giant pretzel");
  expect(item.copy.sentence).not.toMatch(/21\+|photo ID|lounge/i);
});

it("keeps the general restaurant available to younger families and uses its published Sunday dinner hours", () => {
  expect(familyDinner("2026-12-27T20:30", 5)
    .some(i => i.placeName === "Loreley Beer Garden")).toBe(true);
  expect(familyDinner("2026-12-27T23:00", 5)
    .some(i => i.placeName === "Loreley Beer Garden")).toBe(false);
});
