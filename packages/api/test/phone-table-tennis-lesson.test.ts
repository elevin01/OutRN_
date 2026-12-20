import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function tennis(at: string, maxCents = 1500, youngestAge: number | null = 23, company = "alone", eventsOnly = true) {
  const result = search({
    areaId: "white_plains", origin: { lat: 41.073, lon: -73.774 }, travelMode: "drive", windowMinutes: 180,
    company, youngestAge: youngestAge ?? undefined, mood: "active", eventsOnly, categories: ["activity"],
    budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date(at + ":00-05:00"), [], policies, false);
  return RecommendationResponse.parse(result).items.find(i =>
    eventsOnly ? i.name.includes("Ben Nisbet") : i.name === "Westchester Table Tennis Center");
}

it("offers solo players a Monday group lesson without promising a place or a finish time", () => {
  const pick = tennis("2026-12-21T18:40")!;
  expect(pick).toMatchObject({
    placeName: "Westchester Table Tennis Center", status: "check_first",
    event: { startsAt: "2026-12-22T00:30:00.000Z", endsAt: null },
    price: { kind: "paid", minCents: 1500, per: "person" },
  });
  expect(pick.copy.sentence).toContain("Unrated or USATT under 1600");
  expect(pick.copy.sentence).toContain("914-741-0738");
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "HOURS_APPROXIMATE"]));
});

it("excludes a short budget, late arrivals and Mondays during the tournament or after the rate change", () => {
  expect(tennis("2026-12-21T18:40", 1499)).toBeUndefined();
  for (const at of ["2026-12-21T19:25", "2026-12-21T19:30", "2026-12-28T18:40", "2027-01-04T18:40"]) {
    expect(tennis(at)).toBeUndefined();
  }
});

it.each([true, false])("applies the $12 under-20 pass only for a known solo player (lesson %s)", eventsOnly => {
  const at = eventsOnly ? "2026-12-21T18:40" : "2026-12-22T14:00";
  expect(tennis(at, 1200, 19, "alone", eventsOnly)?.price).toMatchObject({ minCents: 1200, maxCents: 1200 });
  expect(tennis(at, 1199, 19, "alone", eventsOnly)).toBeUndefined();
  expect(tennis(at, 1200, 20, "alone", eventsOnly)).toBeUndefined();
  expect(tennis(at, 1200, null, "alone", eventsOnly)).toBeUndefined();
  expect(tennis(at, 1200, 8, "family", eventsOnly)).toBeUndefined();
  expect(tennis(at, 1200, 19, "friends", eventsOnly)).toBeUndefined();
  expect(tennis(at, 1500, 19, "friends", eventsOnly)?.price).toMatchObject({ minCents: 1500 });
});
