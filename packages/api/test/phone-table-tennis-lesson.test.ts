import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function tennis(at: string, maxCents = 1500, youngestAge: number | null = 23, company = "alone", eventsOnly = true,
  title = eventsOnly ? "Ben Nisbet" : "Westchester Table Tennis Center") {
  const result = search({
    areaId: "white_plains", origin: { lat: 41.073, lon: -73.774 }, travelMode: "drive", windowMinutes: 180,
    company, youngestAge: youngestAge ?? undefined, mood: "active", eventsOnly, categories: ["activity"],
    budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date(at + ":00-05:00"), [], policies, false);
  return RecommendationResponse.parse(result).items.find(item => item.name.includes(title));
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

it("restores December drop-in only outside the tournament and clinic hours", () => {
  const visit = (at: string) => tennis(at, 1500, 23, "friends", false);
  for (const at of ["2026-12-24T13:00", "2026-12-25T13:00", "2026-12-27T13:00", "2026-12-28T13:00",
    "2026-12-29T12:00", "2026-12-30T12:00", "2026-12-31T18:30", "2027-01-02T16:30"]) {
    expect(visit(at), at).toBeUndefined();
  }
  for (const at of ["2026-12-25T18:20", "2026-12-26T13:00", "2026-12-27T18:20", "2026-12-28T18:20",
    "2026-12-29T15:20", "2026-12-30T15:20"]) {
    expect(visit(at), at).toMatchObject({ status: "ready", price: { minCents: 1500, maxCents: 1500 } });
  }
});

it("offers the Jan 1 drop-in at the new pass rates and excludes late arrivals", () => {
  const at = "2027-01-01T16:27";
  const title = "New Year’s Day drop-in";
  const family = tennis(at, 2000, 11, "family", true, title);
  expect(family).toMatchObject({ status: "ready", placeName: "Westchester Table Tennis Center",
    event: { startsAt: "2027-01-01T17:00:00.000Z", endsAt: "2027-01-02T03:00:00.000Z", dropIn: true },
    price: { minCents: 2000, maxCents: 2000 } });
  expect(family?.copy.sentence).toContain("about table space");
  expect(tennis(at, 1999, 11, "family", true, title)).toBeUndefined();
  expect(tennis(at, 1500, 19, "alone", true, title)?.price).toMatchObject({ minCents: 1500, maxCents: 1500 });
  expect(tennis(at, 1500, 20, "alone", true, title)).toBeUndefined();
  expect(tennis("2027-01-01T21:30", 2000, 23, "friends", true, title)).toBeUndefined();
  expect(tennis("2027-01-02T16:27", 2000, 23, "friends", true, title)).toBeUndefined();
});
