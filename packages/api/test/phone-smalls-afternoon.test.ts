import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const club = "Smalls Jazz Club";

function plans(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 110;
  return search({
    areaId: "les", origin: { lat: 40.7335, lon: -74.0029 }, travelMode: "walk",
    company: "date", youngestAge: 25, windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    eventsOnly: true, categories: ["live_music"], taste: [{ interest: "live_music", weight: 1 }],
    budget: { kind: "max", maxCents: 2500, currency: "USD" }, ...options,
  }, now, [], policies, false).items;
}

it.each([
  ["2027-01-02", "Tyler Mitchell", "35000"],
  ["2027-01-03", "the Ryo Sasaki Quartet", "35133"],
  ["2027-01-09", "David Sandman", "35143"],
  ["2027-01-10", "the Ryo Sasaki Quartet", "35144"],
])("offers the verified jazz jam on %s with no promise of a seat or drink price", (day, host, id) => {
  const [jam] = plans(day + "T13:42");
  expect(jam).toMatchObject({
    name: `Hear ${host} lead an afternoon jazz jam`, placeName: club,
    status: "check_first", callToAction: "check", ageLimit: null, price: { kind: "unknown" },
    event: { startsAt: day + "T19:00:00.000Z", endsAt: day + "T22:15:00.000Z", lateEntry: null },
    timing: { usefulMinutes: 86, finishBy: day + "T20:26:00.000Z" },
    actions: {
      websiteUrl: expect.stringContaining("smallslive.com/events/" + id),
      directionsUrl: expect.stringContaining("destination=40.734396%2C-74.002705"),
    },
  });
  expect(jam?.copy.sentence).toContain("One drink each per set (nonalcoholic OK)");
  expect(jam?.copy.sentence).toContain("No advance booking");
  expect(jam?.copy.sentence).toContain("Check prices and seats. Very young kids discouraged");
  expect(jam?.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "PRICE_UNKNOWN"]));
  expect(jam?.reasons.map(r => r.code)).toContain("TASTE_MATCH");
  expect(jam?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});

it("fits shorter and full visits while respecting age, arrival, the free filter and firm return times", () => {
  const at = "2027-01-03T13:42";
  const friends = plans(at, { company: "friends", windowMinutes: 235 })[0];
  expect(friends?.timing).toMatchObject({ usefulMinutes: 195, finishBy: "2027-01-03T22:15:00.000Z" });
  const teen = plans(at, { company: "alone", youngestAge: 17, budget: { kind: "any" } })[0];
  expect(teen).toMatchObject({ placeName: club, status: "check_first", ageLimit: null });
  expect(teen?.caveats).toContainEqual(expect.objectContaining({ code: "ADMISSION_UNKNOWN" }));
  expect(plans(at, { budget: { kind: "free" } }).some(item => item.placeName === club)).toBe(false);
  expect(plans(at, { windowMinutes: 48 }).some(item => item.placeName === club)).toBe(false);
  expect(plans("2027-01-03T13:58").some(item => item.placeName === club)).toBe(false);
  expect(plans("2027-01-03T14:03").some(item => item.placeName === club)).toBe(false);
  expect(plans("2027-01-04T13:42").some(item => item.placeName === club)).toBe(false);
});
