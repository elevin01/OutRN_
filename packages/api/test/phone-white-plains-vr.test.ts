import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const name = "5th Dimension VR";
const policies = new Map(readPolicies());

function vr(at: string, { company = "date", youngestAge = 24, maxCents = 3000, windowMinutes = 120 } = {}) {
  const items = search({
    areaId: "white_plains", origin: { lat: 41.033, lon: -73.768 }, travelMode: "walk",
    windowMinutes, company, youngestAge, taste: [{ interest: "games", weight: 1 }],
    budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date(`${at}:00-05:00`), [], policies, false);
  return RecommendationResponse.parse(items).items;
}

it("offers a specific January VR session with one published rate and station advice", () => {
  const [date] = vr("2027-01-02T14:30");
  expect(date).toMatchObject({
    name, ageLimit: { minAge: 8 },
    price: { kind: "paid", per: "person", minCents: 2599, maxCents: 2599 },
    timing: { closesAt: "2027-01-03T04:00:00.000Z", visit: { minMinutes: 30, typicalMinutes: 30 } },
    actions: { phone: "+1 914-831-0081" },
  });
  expect(date!.copy.sentence).toContain("Check two stations for the same time");
  expect(date!.copy.sentence).toContain("$25.99 each for 30 min");
  expect(date!.copy.sentence).toContain("Bring socks and sign waivers");
  expect(date!.plan.find(step => step.kind === "arrive")?.text).toContain("Allow 15 min before your session");

  const [family] = vr("2027-01-03T15:30", { company: "family", youngestAge: 10 });
  expect(family?.name).toBe(name);
  expect(family!.copy.sentence).toContain("Plush Rush");
  expect(family!.copy.sentence).toContain("Bring socks");
  expect(family!.copy.sentence).toContain("A parent or guardian signs for minors");

  const friends = vr("2027-01-02T14:30", { company: "friends", maxCents: 2599 }).find(item => item.name === name);
  expect(friends?.copy.sentence).toContain("Bring socks and sign waivers");
});

it("uses December 31's confirmed hours but skips New Year's Day and the recheck boundary", () => {
  expect(vr("2026-12-31T12:05").find(item => item.name === name)?.timing.closesAt).toBe("2027-01-01T03:00:00.000Z");
  expect(vr("2027-01-10T16:45").some(item => item.name === name)).toBe(true);
  for (const at of ["2026-12-25T14:30", "2027-01-01T14:30", "2027-01-11T16:45"]) {
    expect(vr(at).some(item => item.name === name), at).toBe(false);
  }
});

it("excludes an underage player, too small a budget, and insufficient check-in and play time", () => {
  expect(vr("2027-01-03T15:30", { company: "family", youngestAge: 7 }).some(item => item.name === name)).toBe(false);
  expect(vr("2027-01-02T14:30", { maxCents: 2598 }).some(item => item.name === name)).toBe(false);
  expect(vr("2027-01-02T14:30", { windowMinutes: 40 }).some(item => item.name === name)).toBe(false);
  expect(vr("2027-01-02T22:20").some(item => item.name === name)).toBe(false);
});
