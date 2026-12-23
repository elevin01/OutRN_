import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function games(at: string, { freeOnly = false, windowMinutes = 240 }: {
  freeOnly?: boolean; windowMinutes?: number;
} = {}) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.9514, lon: -73.8446 }, travelMode: "walk", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), company: "friends", youngestAge: 30,
    taste: [{ interest: "games", weight: 1 }], eventsOnly: true, categories: ["bowling", "arcade", "activity"],
    budget: freeOnly ? { kind: "free" } : { kind: "max", maxCents: 2500, currency: "USD" },
  }, now, [], policies, false)).items;
}

const trivia = expect.objectContaining({
  placeName: "Grinton I. Will Library", name: expect.stringContaining("Timeless Trivia"),
});

it("shows the exact dated Will Library adult trivia in a Dec 30 Yonkers Games & play search", () => {
  const items = games("2026-12-30T13:15");
  const pick = items.find(item => item.name.includes("Timeless Trivia"))!;

  expect(items.slice(0, 3)).toContain(pick);
  expect(pick).toMatchObject({
    placeName: "Grinton I. Will Library", status: "check_first", ageLimit: null,
    price: { kind: "unknown" }, interests: ["games"],
    event: {
      startsAt: "2026-12-30T19:15:00.000Z", endsAt: "2026-12-30T21:30:00.000Z", lateEntry: false,
    },
  });
  expect(pick.copy.sentence).toContain("arrive 2:15 for the 2:30 start");
  expect(pick.copy.sentence).toContain("Teams max four");
  expect(JSON.stringify({ name: pick.name, reasons: pick.reasons, copy: pick.copy }))
    .not.toMatch(/\bfree\b|spots? available|capacity/i);
  expect(pick.caveats.map(caveat => caveat.code)).toEqual(
    expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]),
  );
});

it("does not imply free entry, late arrival, or another trivia occurrence", () => {
  expect(games("2026-12-30T13:15", { freeOnly: true })).not.toContainEqual(trivia);
  expect(games("2026-12-30T14:14")).not.toContainEqual(trivia);
  expect(games("2027-01-06T13:15")).not.toContainEqual(trivia);
});
