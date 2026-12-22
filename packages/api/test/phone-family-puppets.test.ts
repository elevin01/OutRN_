import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function family(at: string, maxCents: number, windowMinutes = 180) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), company: "family", youngestAge: 7,
    mood: "culture", taste: [{ interest: "theatre", weight: 1 }], eventsOnly: true,
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, now, [], policies, false)).items;
}

it.each([
  ["2026-12-26T14:15", "2026-12-26T20:00:00.000Z"],
  ["2027-01-01T14:15", "2027-01-01T20:00:00.000Z"],
  ["2027-01-09T19:15", "2027-01-10T01:00:00.000Z"],
  ["2027-01-10T14:15", "2027-01-10T20:00:00.000Z"],
])("keeps the marionette performance reachable on %s", (at, startsAt) => {
  const show = family(at, 2000).find(i => i.placeName === "Theater for the New City")!;
  expect(show).toMatchObject({
    status: "check_first", ageLimit: null, price: { minCents: 2000, maxCents: null },
    event: { startsAt, endsAt: new Date(Date.parse(startsAt) + 75 * 60_000).toISOString(), lateEntry: false },
  });
  expect(show.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(show.copy.sentence).toContain("$15");
});

it("does not assume child pricing for everyone, miss the curtain or return, or repeat a closed run", () => {
  const at = "2026-12-26T14:15";
  for (const picks of [family(at, 1500), family(at, 2500, 120), family("2026-12-26T14:55", 2500),
    family("2027-01-09T14:15", 2500), family("2027-01-17T14:15", 2500)]) {
    expect(picks.some(i => i.placeName === "Theater for the New City")).toBe(false);
  }
});

it("shows the free Three Kings procession without promising admission, gifts or late entry", () => {
  const procession = (at: string) => family(at, 0).find(i => i.name.includes("Three Kings"));
  const pick = procession("2027-01-06T14:30")!;
  expect(pick).toMatchObject({
    status: "check_first", ageLimit: null, price: { kind: "free" },
    event: { startsAt: "2027-01-06T20:00:00.000Z", endsAt: "2027-01-06T22:00:00.000Z", lateEntry: false },
  });
  expect(pick.interests).toContain("live_music");
  expect(pick.caveats.map(c => c.code)).toContain("ADMISSION_UNKNOWN");
  expect(procession("2027-01-06T15:01")).toBeUndefined();
  expect(procession("2027-01-13T14:30")).toBeUndefined();
});
