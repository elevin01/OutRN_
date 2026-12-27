import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const eventName = "Go to Sour Mouse’s New Year’s Eve party";

function party({ at = "2026-12-31T20:45", maxCents = 1500, youngestAge = 25, category = "nightlife" } = {}) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.9876 },
    travelMode: "walk", windowMinutes: 120, backBy: new Date(+now + 120 * 60_000).toISOString(),
    company: "friends", youngestAge, eventsOnly: true,
    ...(category === "live_music" && { categories: [category] }),
    taste: [{ interest: category, weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, now, [], policies, false)).items;
}

it("offers the ticketed party before a firm return and flags unconfirmed admission", () => {
  const [pick] = party();
  expect(pick).toMatchObject({
    name: eventName, placeName: "Sour Mouse", interests: ["nightlife"],
    status: "check_first", ageLimit: { minAge: 21 },
    price: { kind: "paid", minCents: 1475, maxCents: 1475, evidence: "published" },
    event: { startsAt: "2027-01-01T02:00:00.000Z", endsAt: "2027-01-01T08:00:00.000Z", lateEntry: null },
    timing: { usefulMinutes: 99, finishBy: "2027-01-01T03:39:00.000Z" },
  });
  expect(pick?.copy.sentence).toContain("Check set times and tickets");
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("keeps the party out of incompatible budget, age, time and live-band searches", () => {
  for (const request of [
    { maxCents: 1474 }, { maxCents: 0 }, { youngestAge: 20 }, { category: "live_music" },
    { at: "2026-12-31T20:55" }, { at: "2027-01-01T20:45" },
  ]) {
    expect(party(request).some(item => item.name === eventName)).toBe(false);
  }
});
