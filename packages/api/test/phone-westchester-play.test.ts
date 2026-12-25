import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "PLAY at The Westchester";

function outings(time: string, family = true) {
  const now = new Date(`${time}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.032, lon: -73.760 }, travelMode: "walk",
    company: family ? "family" : "alone", ...(family ? { youngestAge: 4 } : {}),
    windowMinutes: 60, backBy: new Date(+now + 3_600_000).toISOString(),
    categories: ["bowling", "arcade", "activity"], budget: { kind: "free" },
    taste: [{ interest: "games", weight: 1 }],
  }, now, [], policies, false)).items;
}

it("offers the short free play stop to a family during public Sunday hours", () => {
  for (const at of ["2026-12-27T13:00", "2027-01-03T13:00", "2027-01-10T13:00"]) {
    const first = outings(at)[0];
    expect(first, at).toMatchObject({ name, status: "ready", price: { kind: "free" } });
    expect(first?.copy.sentence).toContain("Savor Food Hall, level 4");
    expect(first?.copy.sentence).toContain("Nursing lounge inside");
    expect(first?.copy.sentence).toContain("Garage parking is $5");
  }
  const saturday = outings("2027-01-02T10:30").find(item => item.name === name);
  expect(saturday?.timing.closesAt).toBe("2027-01-03T02:00:00.000Z");
});

it("withholds PLAY during unverified holidays, private Sunday hours and after expiry", () => {
  for (const at of ["2026-12-24T13:00", "2026-12-25T13:00", "2026-12-27T11:05", "2026-12-31T13:00",
    "2027-01-01T13:00", "2027-01-03T11:05", "2027-01-11T13:00"]) {
    expect(outings(at).map((item) => item.name), at).not.toContain(name);
  }
  expect(outings("2027-01-03T13:00", false).map((item) => item.name)).not.toContain(name);
});
