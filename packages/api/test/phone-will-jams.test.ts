import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function music(at: string, { windowMinutes = 240, freeOnly = false, company = "friends", youngestAge, eventsOnly = true }: {
  windowMinutes?: number; freeOnly?: boolean; company?: string; youngestAge?: number; eventsOnly?: boolean;
} = {}) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, travelMode: "drive", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), company, youngestAge,
    mood: "culture", taste: [{ interest: "live_music", weight: 1 }], eventsOnly,
    budget: freeOnly ? { kind: "free" } : { kind: "max", maxCents: 2500, currency: "USD" },
  }, now, [], policies, false)).items;
}

it.each([
  {
    instrument: "guitar", at: "2026-12-21T17:15", late: "2026-12-21T17:59", nextWeek: "2026-12-28T17:15",
    startsAt: "2026-12-21T23:00:00.000Z", endsAt: "2026-12-22T00:30:00.000Z",
  },
  {
    instrument: "ukulele", at: "2027-01-11T12:00", late: "2027-01-11T12:44", nextWeek: "2027-01-18T12:00",
    startsAt: "2027-01-11T17:45:00.000Z", endsAt: "2027-01-11T19:45:00.000Z",
  },
])("shows the adult $instrument jam only when reachable and flags the instrument requirement", (show) => {
  const { instrument, at, startsAt, endsAt, late, nextWeek } = show;
  const jam = expect.objectContaining({
    placeName: "Grinton I. Will Library", name: expect.stringContaining(instrument),
  });
  const pick = music(at, { youngestAge: 18 }).find(i => i.name.includes(instrument))!;
  expect(pick).toMatchObject({
    placeName: "Grinton I. Will Library", status: "check_first", ageLimit: null, price: { kind: "unknown" },
    event: { startsAt, endsAt, lateEntry: false },
  });
  expect(pick.name).toContain("Bring your " + instrument);
  expect(pick.name).toContain("adult");
  expect(pick.copy.sentence).toContain("required");
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(music(at, { company: "family" })).not.toContainEqual(jam);
  expect(music(at, { company: "family", youngestAge: 6, eventsOnly: false })).not.toContainEqual(jam);
  expect(music(at, { youngestAge: 17 })).not.toContainEqual(jam);
  expect(music(at, { company: "alone", eventsOnly: false })).toContainEqual(jam);
  expect(music(at, { freeOnly: true })).not.toContainEqual(jam);
  expect(music(at, { windowMinutes: 120 })).not.toContainEqual(jam);
  expect(music(late)).not.toContainEqual(jam);
  expect(music(nextWeek)).not.toContainEqual(jam);
});
