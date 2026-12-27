import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function will(at: string, company = "alone", youngestAge = 28, windowMinutes = 110) {
  const now = new Date(`${at}:00-05:00`);
  const response = search({
    areaId: "yonkers", origin: { lat: 40.9529, lon: -73.8555 }, travelMode: "walk",
    company, youngestAge, mood: "relaxed", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    budget: { kind: "free" }, taste: [{ interest: "books", weight: 1 }],
  }, now, [], policies, false);
  return RecommendationResponse.parse(response).items.find(i => i.placeName === "Grinton I. Will Library" && i.kind === "venue");
}

it("finds a free on-site reading idea on foot without a library card or a timed event", () => {
  const solo = will("2027-01-02T13:00");
  expect(solo).toMatchObject({ status: "ready", price: { kind: "free", evidence: "published" }, event: null });
  expect(solo?.copy.sentence).toContain("No card needed");
  const family = will("2027-01-02T13:00", "family", 8);
  expect(family).toMatchObject({ status: "check_first", price: { kind: "free" } });
  expect(family?.copy.sentence).toContain("caregiver aged 13+");
  expect(will("2027-01-02T13:00", "alone", 8)).toBeUndefined();
  const friends = will("2027-01-02T13:00", "friends", 8);
  expect(friends).toMatchObject({ status: "check_first", price: { kind: "free" } });
  expect(friends?.copy.sentence).toContain("caregiver aged 13+");
});

it.each(["alone", "family"])("shows the school's written-permission rule in %s visit copy", company => {
  expect(will("2027-01-06T13:00", company, 10)?.copy.sentence)
    .toContain("School-aged kids need written permission during school hours");
});

it("caps the visit at the New Year's Eve closing and respects closures and return windows", () => {
  const afternoon = will("2026-12-31T15:20");
  expect(afternoon?.timing).toMatchObject({ closesAt: "2026-12-31T22:00:00.000Z" });
  for (const at of ["2026-12-31T17:05", "2027-01-01T13:00", "2027-01-03T10:00", "2027-01-11T13:00"]) {
    expect(will(at)).toBeUndefined();
  }
  expect(will("2027-01-02T13:00", "alone", 28, 40)).toBeUndefined();
});
