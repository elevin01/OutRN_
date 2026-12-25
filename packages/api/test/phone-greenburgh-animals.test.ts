import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const museum = "Nature Center at Greenburgh – Live Animal Museum";

function results(date: string, time = "13:15", maxCents = 1000) {
  const now = new Date(`${date}T${time}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.008, lon: -73.795 }, travelMode: "drive",
    company: "family", youngestAge: 7, windowMinutes: 150, mood: "culture",
    taste: [{ interest: "museums", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" },
  }, now, [], policies, false)).items;
}

it("offers the greenhouse and live animals on the first page for a January family", () => {
  const visit = results("2027-01-02").find(item => item.name === museum);
  expect(visit).toMatchObject({
    status: "check_first",
    price: { kind: "paid", minCents: 700, maxCents: 700 },
    timing: { closesAt: "2027-01-02T21:00:00.000Z" },
  });
  expect(visit?.copy.sentence).toContain("Start in the greenhouse, then head upstairs to see the live animals.");
  expect(visit?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(results("2027-01-10").some(item => item.name === museum)).toBe(true);
});

it("withholds the museum on closures, outside the recheck window, under budget or when there's too little time", () => {
  for (const date of ["2026-12-25", "2027-01-01", "2027-01-04", "2027-01-12"]) {
    expect(results(date).some(item => item.name === museum), date).toBe(false);
  }
  expect(results("2027-01-02", "13:15", 699).some(item => item.name === museum)).toBe(false);
  expect(results("2027-01-02", "15:25").some(item => item.name === museum)).toBe(false);
});
