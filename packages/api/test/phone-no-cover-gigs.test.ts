import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function music(at: string, windowMinutes: number, youngestAge: number, maxCents: number, company = "friends") {
  const now = new Date(at + ":00-05:00");
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let response = read({
    areaId: "les", origin: { lat: 40.7185, lon: -73.9876 }, travelMode: "walk",
    windowMinutes, company, youngestAge, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  });
  const items = [...response.items];
  while (response.page.nextCursor) {
    response = read({ cursor: response.page.nextCursor });
    items.push(...response.items);
  }
  return items;
}

it.each([
  {
    at: "2026-12-26T21:20", windowMinutes: 240, maxCents: 2000,
    placeName: "Sugar Mouse", artist: "ZenHow",
    startsAt: "2026-12-27T03:00:00.000Z", endsAt: "2026-12-27T06:00:00.000Z",
    tooLateToLeave: "2026-12-26T21:45", otherDate: "2027-01-25T21:20",
  },
  {
    at: "2027-01-02T21:25", windowMinutes: 285, maxCents: 2500,
    placeName: "Sugar Mouse", artist: "Deadlicious",
    startsAt: "2027-01-03T03:30:00.000Z", endsAt: "2027-01-03T07:00:00.000Z",
    tooLateToLeave: "2027-01-02T22:20", otherDate: "2027-01-03T21:25",
  },
])("offers $artist for a Saturday music search without promising admission", ({
  at, windowMinutes, maxCents, placeName, artist, startsAt, endsAt, tooLateToLeave, otherDate,
}) => {
  const here = (item: { placeName: string; name: string }) => item.placeName === placeName && item.name.includes(artist);
  const gig = music(at, windowMinutes, 21, maxCents)[0];
  expect(gig).toMatchObject({
    placeName, name: expect.stringContaining(artist),
    status: "check_first", ageLimit: { minAge: 21 }, price: { kind: "free", evidence: "published" },
    event: { startsAt, endsAt, lateEntry: null },
  });
  expect(gig?.copy.sentence).toContain("Free entry");
  expect(gig?.copy.sentence).toContain("drink minimum");
  expect(gig?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(music(at, windowMinutes, 29, 0, "alone").some(here)).toBe(true);
  expect(music(at, windowMinutes, 20, maxCents).some(here)).toBe(false);
  expect(music(at, 120, 26, maxCents).some(here)).toBe(false);
  expect(music(tooLateToLeave, windowMinutes, 26, maxCents).some(here)).toBe(false);
  expect(music(otherDate, windowMinutes, 26, maxCents).some(here)).toBe(false);
});
