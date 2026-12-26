import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const placeName = "Town of Pelham Public Library";

function outings(at: string, preferences: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.925, lon: -73.826 }, travelMode: "drive",
    eventsOnly: true, company: "family", youngestAge: 7, windowMinutes: 150,
    backBy: new Date(+now + 150 * 60_000).toISOString(),
    budget: { kind: "max", maxCents: 1500, currency: "USD" }, ...preferences,
  }, now, [], policies, false)).items;
}

it.each([
  {
    at: "2026-12-30T14:30", after: "2026-12-30T14:59", mood: "relaxed", interest: "books",
    title: "Animal Embassy", startsAt: "2026-12-30T20:00:00.000Z", endsAt: "2026-12-30T21:00:00.000Z",
    detail: "hibernate or store food",
  },
  {
    at: "2026-12-31T10:25", after: "2026-12-31T10:59", mood: "culture", interest: "festivals",
    title: "count down to noon", startsAt: "2026-12-31T16:00:00.000Z", endsAt: "2026-12-31T17:30:00.000Z",
    detail: "hats and noisemakers",
  },
] as const)("offers $title on its published date without claiming admission, cost or a seat", (event) => {
  const preference = { mood: event.mood, taste: [{ interest: event.interest, weight: 1 }] };
  const page = outings(event.at, preference);
  // On Thursday a confirmed free drop-in is ready immediately. Keep the family
  // countdown on this page without raising it above the confirmed budget match.
  if (event.interest === "festivals") {
    expect(page[0]).toMatchObject({ placeName: "Grinton I. Will Library", status: "ready", price: { kind: "free" } });
    expect(page[1]).toMatchObject({ placeName: "Crestwood Library", status: "ready", price: { kind: "free" } });
    expect(page[2]?.name).toContain(event.title);
    const withoutStations = outings(event.at, { ...preference, dismissedIds: page.slice(0, 2).map(item => item.id) });
    expect(withoutStations[0]).toMatchObject({ placeName: "Wave Hill", status: "ready", price: { kind: "free" } });
    expect(withoutStations[1]?.name).toContain(event.title);
  }
  const pick = page.find(item => item.name.includes(event.title))!;
  expect(pick.name).toContain(event.title);
  expect(pick).toMatchObject({
    placeName, status: "check_first", price: { kind: "unknown" }, ageLimit: null,
    event: { startsAt: event.startsAt, endsAt: event.endsAt, lateEntry: false },
  });
  expect(pick.copy.sentence).toContain(event.detail);
  expect(pick.copy.sentence).toContain("914-738-1234");
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(pick.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");

  const unavailable = (items: ReturnType<typeof outings>) => items.every(item => !item.name.includes(event.title));
  expect(unavailable(outings(event.at, { ...preference, budget: { kind: "free" } }))).toBe(true);
  expect(unavailable(outings(event.at, { ...preference, backBy: event.endsAt }))).toBe(true);
  expect(unavailable(outings(event.after, preference))).toBe(true);
  expect(unavailable(outings("2027-01-02T10:25", preference))).toBe(true);
});
