import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const origin = { lat: 41.073, lon: -73.774 };

function outings(at: string, maxCents: number | null = 2500, company: "friends" | "date" | "alone" = "friends") {
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin, travelMode: "drive", windowMinutes: 300,
    company, youngestAge: 24, eventsOnly: true,
    taste: [{ interest: "games", weight: 1 }],
    budget: maxCents === null ? { kind: "free" } : { kind: "max", maxCents, currency: "USD" },
  }, new Date(at + ":00-05:00"), [], policies, false)).items;
}

it("puts the verified all-ages Westchester New Year's Eve party in the first three without promising entry", () => {
  const first = outings("2026-12-31T18:30").slice(0, 3);
  const party = first.find(i => i.name.includes("food, music and games"))!;
  expect(party).toBeDefined();
  expect(party).toMatchObject({
    placeName: "Westchester Table Tennis Center", status: "check_first", ageLimit: null,
    event: { startsAt: "2027-01-01T01:00:00.000Z", endsAt: null, lateEntry: false },
    price: { kind: "paid", minCents: 2000, maxCents: null, currency: "USD", per: "person" },
  });
  expect(party.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "HOURS_APPROXIMATE"]));
  expect(party.copy.sentence).toContain("call 914-741-0738 about registration, space");
  expect(party.copy.sentence).toContain("what $20 includes and end time");
  expect(party.copy.sentence).not.toMatch(/available|included|walk.?in|table tennis/i);
});

it.each(["friends", "date", "alone"] as const)("keeps the specific party on the first page for %s", company => {
  expect(outings("2026-12-31T18:30", 2500, company).slice(0, 3)
    .some(i => i.name.includes("food, music and games"))).toBe(true);
});

it("omits the party below $20, after its arrival cutoff, from free searches and on later dates", () => {
  const party = (items: ReturnType<typeof outings>) => items.find(i => i.name.includes("food, music and games"));
  expect(party(outings("2026-12-31T18:30", 1999))).toBeUndefined();
  expect(party(outings("2026-12-31T18:30", null))).toBeUndefined();
  expect(party(outings("2026-12-31T20:00"))).toBeUndefined();
  expect(party(outings("2027-01-07T18:00"))).toBeUndefined();
});
