import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const placeName = "The Idea Kitchen";

function outings(at: string, preferences: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.936, lon: -73.813 }, travelMode: "drive",
    company: "friends", youngestAge: 23, windowMinutes: 170,
    eventsOnly: true, mood: "culture", taste: [{ interest: "comedy", weight: 1 }],
    budget: { kind: "max", maxCents: 3500, currency: "USD" }, ...preferences,
  }, now, [], policies, false)).items;
}

it("surfaces a specific Larchmont stand-up night with the day-of floor and an admission check", () => {
  const picks = outings("2026-12-26T19:20");
  const pick = picks.slice(0, 3).find(item => item.placeName === placeName);
  expect(pick).toMatchObject({
    name: "See Joanna Briley and Boris Khaykin at Comedy From Scratch",
    status: "check_first", ageLimit: null,
    price: { kind: "paid", minCents: 3000, maxCents: null },
    event: { startsAt: "2026-12-27T01:00:00.000Z", endsAt: "2026-12-27T02:30:00.000Z", lateEntry: null },
  });
  expect(pick!.copy.sentence).toContain("Day-of tickets $30 before fees");
  expect(pick!.copy.sentence).toContain("Under 16s should come with a parent or guardian");
  expect(pick!.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["ADMISSION_UNCONFIRMED", "PRICE_UNKNOWN"]));
  expect(pick!.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});

it("skips kid outings, budgets below the day-of floor, and plans without time for the show", () => {
  const hasShow = (items: ReturnType<typeof outings>) => items.some(item => item.placeName === placeName);
  const at = "2026-12-26T19:20";
  expect(hasShow(outings(at, { company: "family", youngestAge: 10 }))).toBe(false);
  expect(hasShow(outings(at, { budget: { kind: "max", maxCents: 2999, currency: "USD" } }))).toBe(false);
  expect(hasShow(outings(at, { backBy: "2026-12-27T02:30:00.000Z" }))).toBe(false);
  expect(hasShow(outings("2026-12-26T19:58"))).toBe(false);
  expect(hasShow(outings("2026-12-27T19:20"))).toBe(false);
});
