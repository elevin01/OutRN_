import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function walks(areaId: string, start: string, company = "alone") {
  const origin = areaId === "yonkers" ? { lat: 40.9347, lon: -73.8999 } : { lat: 41.034, lon: -73.764 };
  return RecommendationResponse.parse(search({
    areaId, origin, windowMinutes: 120, mood: "active", company,
    youngestAge: company === "family" ? 8 : 23, budget: { kind: "free" },
  }, new Date(start + ":00-05:00"), [], policies, false)).items;
}

it("offers a free waterfront walk and a woodland route without counting generic scenic stops as Active", () => {
  const picks = walks("yonkers", "2026-12-20T10:30").slice(0, 3);
  expect(picks.map(i => i.name)).toEqual(expect.arrayContaining(["Esplanade Park", "Lenoir Preserve"]));
  expect(picks.map(i => i.name)).not.toContain("Van der Donck Park");
  expect(picks.find(i => i.name === "Esplanade Park")?.copy.sentence).toContain("1,000-foot");
  expect(picks.find(i => i.name === "Lenoir Preserve")?.copy.sentence).toContain("19 Dudley St");
});

it("gives families a rough-ground warning and a seasonal reading idea in White Plains", () => {
  const park = walks("white_plains", "2026-12-27T14:20", "family").slice(0, 3).find(i => i.name === "Bryant-Mamaroneck Park");
  expect(park).toMatchObject({ status: "ready", price: { kind: "free" } });
  expect(park?.copy.sentence).toContain("rugged half-mile loop");
  expect(park?.copy.sentence).toContain("if a StoryWalk is up");
});

it.each(["yonkers", "white_plains"])("keeps the routes out of late and expired searches from %s", area => {
  for (const start of ["2026-12-20T16:25", "2026-12-22T18:00", "2027-01-11T12:00"]) {
    const picks = walks(area, start);
    expect(picks.filter(i => ["Esplanade Park", "Lenoir Preserve", "Bryant-Mamaroneck Park"].includes(i.name))).toEqual([]);
  }
});
