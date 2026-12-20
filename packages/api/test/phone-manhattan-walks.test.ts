import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const pier = "Pier 26 at Hudson River Park";
function walks(start: string, company = "alone", windowMinutes = 120) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.719, lon: -74.000 }, travelMode: "walk", windowMinutes,
    mood: "active", company, youngestAge: company === "family" ? 8 : 23, budget: { kind: "free" },
  }, new Date(start + ":00-05:00"), [], policies, false)).items;
}

it("offers two different free walks from near Canal Street after the old Seward Park expiry", () => {
  const family = walks("2026-12-27T13:20", "family");
  expect(family.find(i => i.name === "Seward Park")?.copy.sentence).toContain("shiny ears");
  expect(family.find(i => i.name === pier)?.copy.sentence).toContain("upper walkway");
  const friends = walks("2026-12-27T13:20", "friends");
  expect(friends.find(i => i.name === pier)?.copy.sentence).toContain("lower Tide Deck is for guided tours");
});

it("respects separate opening times, overnight closing and review expiry", () => {
  expect(walks("2026-12-28T06:00", "alone", 60).some(i => i.name === "Seward Park")).toBe(false);
  const late = walks("2026-12-27T22:30");
  expect(late.some(i => i.name === "Seward Park")).toBe(false);
  expect(late.find(i => i.name === pier)?.timing.closesAt).toBe("2026-12-28T06:00:00.000Z");
  for (const time of ["2026-12-28T00:45", "2027-01-11T13:20"]) {
    expect(walks(time).filter(i => i.name === pier || i.name === "Seward Park")).toEqual([]);
  }
});
