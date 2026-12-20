import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { guideEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
function music(time: string, youngestAge: number, dollars: number, windowMinutes: number) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.727, lon: -73.982 }, windowMinutes, eventsOnly: true,
    company: "friends", youngestAge, taste: [{ interest: "live_music", weight: 1 }],
    budget: dollars ? { kind: "max", maxCents: dollars * 100, currency: "USD" } : { kind: "free" },
  }, new Date(time + "-05:00"), [], policies, false)).items;
}

it("shows only the two listed piano nights and leaves seating unconfirmed", () => {
  const dates = (area: string) => guideEvents(new Date("2026-12-19T19:00:00Z"), area)
    .filter(e => e.id.startsWith("gig:mondays-in-the-club:"));
  expect(dates("yonkers")).toHaveLength(0);
  expect(dates("les")).toHaveLength(2);
  expect(new Set(dates("les").map(e => e.url)).size).toBe(2);
  for (const day of [21, 28]) {
    const now = `2026-12-${day}T20:45:00`;
    const piano = (age: number) => music(now, age, 0, 240).find(i => i.name.includes("Lance Horne"));
    expect(piano(21)).toMatchObject({
      status: "check_first", caveats: [{ code: "ADMISSION_UNKNOWN" }],
      event: { startsAt: `2026-12-${day + 1}T02:30:00.000Z`, endsAt: `2026-12-${day + 1}T04:59:00.000Z` },
    });
    expect(piano(20)).toBeUndefined();
  }
});

it("uses the New Year's Eve show time and the party's next-day finish, with no promise of tickets", () => {
  const funk = (age: number, cap: number, minutes = 480) =>
    music("2026-12-31T20:15:00", age, cap, minutes).find(i => i.name.includes("The Ruckus"));
  expect(funk(23, 30)).toMatchObject({
    status: "check_first", caveats: expect.arrayContaining([expect.objectContaining({ code: "ADMISSION_UNCONFIRMED" })]),
    event: { startsAt: "2027-01-01T02:00:00.000Z", endsAt: "2027-01-01T08:00:00.000Z" },
  });
  const capped = funk(23, 25)!;
  expect(capped.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(capped.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(funk(23, 15)).toBeUndefined();
  expect(funk(23, 30, 240)).toBeUndefined();
  expect(funk(20, 30)).toBeUndefined();
});
