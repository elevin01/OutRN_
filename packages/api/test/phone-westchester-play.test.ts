import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "PLAY at The Westchester";

function outings(time: string, family = true) {
  const now = new Date(`2026-12-${time}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.032, lon: -73.760 }, travelMode: "walk",
    company: family ? "family" : "alone", ...(family ? { youngestAge: 4 } : {}),
    windowMinutes: 60, backBy: new Date(+now + 3_600_000).toISOString(),
    categories: ["bowling", "arcade", "activity"], budget: { kind: "free" },
    taste: [{ interest: "games", weight: 1 }],
  }, now, [], policies, false)).items;
}

it("offers the short free play stop to a family after the public Sunday opening", () => {
  const first = outings("27T13:00")[0];
  expect(first).toMatchObject({ name, status: "ready", price: { kind: "free" } });
  expect(first?.copy.sentence).toContain("Savor Food Hall, level 4");
});

it("keeps public play out of Christmas, private Sunday hours and solo results", () => {
  for (const at of ["24T13:00", "25T13:00", "27T11:05", "31T13:00"]) {
    expect(outings(at).map((item) => item.name), at).not.toContain(name);
  }
  expect(outings("27T13:00", false).map((item) => item.name)).not.toContain(name);
});
