import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function laserSearch(now: Date, company: "family" | "date") {
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.951, lon: -73.892 }, travelMode: "walk",
    company, youngestAge: company === "family" ? 8 : 23, windowMinutes: 150,
    mood: "culture", eventsOnly: true, budget: { kind: "max", maxCents: 3000, currency: "USD" },
    taste: [{ interest: "museums", weight: 1 }],
  }, now, [], policies, false)).items;
}

it.each([
  { company: "family", before: "2026-12-26T15:05:00-05:00", program: "Nutcracker Fantasy",
    startsAt: "2026-12-26T20:30:00.000Z", endsAt: "2026-12-26T21:06:00.000Z" },
  { company: "date", before: "2026-12-29T16:35:00-05:00", program: "Lady Gaga",
    startsAt: "2026-12-29T22:00:00.000Z", endsAt: "2026-12-29T22:54:00.000Z" },
] as const)("tells a $company going to $program to arrive before the laser show", ({ company, before, program, startsAt, endsAt }) => {
  const title = `Watch a planetarium laser show set to ${program}`;
  const result = laserSearch(new Date(before), company).slice(0, 3).find(item => item.name === title);
  expect(result).toMatchObject({
    status: "check_first", event: { startsAt, endsAt, lateEntry: false },
    price: { kind: "paid", minCents: 2500, per: "person" },
  });
  expect(result?.copy.sentence).toContain("Arrive before showtime.");
  expect(result?.copy.sentence).toContain("Museum entry included until 5pm.");
  expect(result?.copy.sentence).toContain("Check seats and laser sensitivity notice.");
  expect(result?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");

  const tooLateToLeave = new Date(result!.event!.departureExpiresAt!);
  expect(+tooLateToLeave).toBeLessThan(Date.parse(startsAt));
  expect(laserSearch(tooLateToLeave, company).some(item => item.name === title)).toBe(false);
  expect(laserSearch(new Date(startsAt), company).some(item => item.name === title)).toBe(false);
});
