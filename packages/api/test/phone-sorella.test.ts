import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

it("withholds Sorella when its Wednesday ordering schedule contradicts regular hours", () => {
  const dessert = (day: number) => RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, company: "date", travelMode: "walk",
    windowMinutes: 60, categories: ["dessert"], budget: { kind: "max", maxCents: 550, currency: "USD" },
  }, new Date(`2026-12-${day}T14:30:00-05:00`), [], policies, false)).items.find(i => i.name === "Gelateria Sorella");

  expect(dessert(22)).toMatchObject({
    status: "check_first", price: { kind: "unknown" }, copy: { sentence: expect.stringContaining("chocolate chip cookie") },
  });
  expect(dessert(23)).toBeUndefined();
});
