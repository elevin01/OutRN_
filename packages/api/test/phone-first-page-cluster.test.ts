import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const at = new Date("2026-12-20T10:00:00-05:00");
const request = {
  areaId: "yonkers",
  origin: { lat: 40.935, lon: -73.902 },
  travelMode: "walk",
  company: "family",
  youngestAge: 8,
  windowMinutes: 120,
  budget: { kind: "free" },
};

it("does not split one downtown riverfront walk into all three first-page suggestions", () => {
  const first = RecommendationResponse.parse(search(request, at, [], policies, false));
  const downtown = new Set([
    "Van der Donck Park",
    "Esplanade Park",
    "Yonkers Past & Present mural",
  ]);
  expect(first.items).toHaveLength(1);
  expect(first.items.filter((item) => downtown.has(item.name))).toHaveLength(1);
  expect(first.items.every((item) => item.price.kind === "free" && item.status === "ready")).toBe(true);
  expect(first.page.nextCursor).toBeNull();
  expect(first.insufficient).toMatchObject({ found: 1, wanted: 3 });

  const narrowed = RecommendationResponse.parse(search({
    ...request,
    categories: ["park", "viewpoint"],
  }, at, [], policies, false));
  expect(narrowed.items.map((item) => item.name).sort()).toEqual([...downtown].sort());
});
