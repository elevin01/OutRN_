import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const metrograph = {
  areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
  company: "date", youngestAge: 24, mood: "culture", windowMinutes: 180,
  taste: [{ interest: "film", weight: 0.8 }],
  categories: ["cinema"], budget: { kind: "max", maxCents: 3000, currency: "USD" },
};

function movies(at: string, overrides: Record<string, unknown> = {}, feeds: unknown[] = []) {
  return RecommendationResponse.parse(search({ ...metrograph, ...overrides },
    new Date(at + ":00-05:00"), feeds, policies, false)).items.filter(i => i.placeName === "The Metrograph");
}

it("puts a dated screening in a movie search without claiming seats, final cost or exact finish", () => {
  const screening = movies("2026-12-22T20:00")[0]!;
  expect(screening).toMatchObject({
    name: "Film: The Day She Returns", status: "check_first",
    event: { startsAt: "2026-12-23T01:45:00.000Z", endsAt: null, lateEntry: false },
    price: { kind: "paid", minCents: 2000, maxCents: null, currency: "USD" },
    actions: { websiteUrl: "https://metrograph.com/film/9999005144-the-day-she-returns/" },
  });
  expect(screening.copy.sentence).toContain("84 min film");
  expect(screening.copy.sentence).toContain("check final fees and seats");
  expect(screening.caveats.map(c => c.code)).toEqual(expect.arrayContaining([
    "ADMISSION_UNCONFIRMED", "HOURS_APPROXIMATE", "PRICE_UNKNOWN",
  ]));
  expect(screening.reasons.map(r => r.code)).toContain("TASTE_MATCH");
  expect(screening.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});

it("respects affordability, reachable starts and the full runtime in a return-by search", () => {
  const at = "2026-12-22T20:00";
  expect(movies(at, { budget: { kind: "free" } })).toHaveLength(0);
  expect(movies(at, { budget: { kind: "max", maxCents: 1999, currency: "USD" } })).toHaveLength(0);
  expect(movies(at, { backBy: "2026-12-23T03:00:00.000Z" })).toHaveLength(0);
  expect(movies(at, { windowMinutes: 60 })).toHaveLength(0);
  expect(movies("2026-12-22T20:44")).toHaveLength(0);
  expect(movies("2026-12-22T21:00")).toHaveLength(0);
  expect(movies("2026-12-31T10:25")).toHaveLength(0);
});

it("offers the appropriate family screening language on the dates the cinema actually lists", () => {
  const family = { company: "family", youngestAge: 7, windowMinutes: 150 };
  const christ = movies("2026-12-25T12:15", family)[0]!;
  expect(christ).toMatchObject({
    name: "Film: My Neighbor Totoro", status: "check_first",
    event: { startsAt: "2026-12-25T17:50:00.000Z", endsAt: null },
    ageLimit: null,
  });
  expect(christ.copy.sentence).toContain("Japanese with subtitles");
  const sunday = movies("2026-12-27T10:25", family)[0]!;
  expect(sunday.event?.startsAt).toBe("2026-12-27T16:00:00.000Z");
  expect(sunday.copy.sentence).toContain("English dubbed");
  expect(sunday.copy.sentence).toContain("86 min film");
});

it("keeps one specific movie within the first three mixed culture suggestions when reachable", () => {
  const items = movies("2026-12-22T20:00", { categories: undefined });
  expect(items).toHaveLength(1);
  expect(items[0]!.name).toBe("Film: The Day She Returns");
});

it("never recommends Carol's explicitly sold-out Dec 26 screening", () => {
  const at = "2026-12-26T18:00";
  expect(movies(at, { youngestAge: 23, windowMinutes: 240 })).toHaveLength(0);
  expect(movies(at, { company: "family", youngestAge: 16, windowMinutes: 240 })).toHaveLength(0);
  const stale = {
    source: "calendars", time: Date.parse(at + ":00-05:00"),
    events: [{
      id: "other-carol", title: "Carol (DCP)", start: "2026-12-27T00:15:00.000Z", status: "scheduled",
      place: { name: "The Metrograph", lat: 40.7150975, lon: -73.991025 },
      url: "https://metrograph.com/film/9999000605-carol-dcp/", kinds: ["film"],
    }],
  };
  expect(movies(at, { youngestAge: 23, windowMinutes: 240 }, [stale])).toHaveLength(0);
});

it("keeps Carol's later verified screenings dated and R-rated", () => {
  const pick = movies("2026-12-28T12:00", { youngestAge: 23 })[0]!;
  expect(pick).toMatchObject({
    name: "Film: Carol (DCP)", ageLimit: null, status: "check_first",
    event: { startsAt: "2026-12-28T17:45:00.000Z", endsAt: null, lateEntry: false },
    price: { minCents: 2000, maxCents: null },
  });
  expect(pick.copy.sentence).toContain("Holiday romance");
  expect(pick.copy.sentence).toContain("118 min film");
  expect(JSON.stringify(pick)).not.toMatch(/seats? available|tickets? available|exact finish/i);
  expect(movies("2026-12-30T18:00", { windowMinutes: 240 })[0]).toMatchObject({
    name: "Film: Carol (DCP)", status: "check_first",
    event: { startsAt: "2026-12-30T23:50:00.000Z", endsAt: null, lateEntry: false },
  });
});

it("keeps Carol's R-rating admission check for a family with a 16-year-old", () => {
  const pick = movies("2026-12-28T12:00", {
    company: "family", youngestAge: 16, windowMinutes: 240,
  })[0]!;
  expect(pick.name).toBe("Film: Carol (DCP)");
  expect(pick.caveats).toContainEqual(expect.objectContaining({ code: "FILM_GUARDIAN_REQUIRED" }));
});
