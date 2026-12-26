import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Hear the live band at Whistling Rail’s New Year’s Eve party";

function picks(slot: string, { company = "friends", cap = 500, minutes = 150, age = 24 } = {}) {
  const now = new Date(`${slot}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, travelMode: "walk",
    windowMinutes: minutes, backBy: new Date(+now + minutes * 60000).toISOString(),
    company, youngestAge: age, taste: [{ interest: "live_music", weight: 1 }],
    budget: cap ? { kind: "max", maxCents: cap, currency: "USD" } : { kind: "free" },
  }, now, [], policies, false)).items;
}

it("leads with the $5 station gig and carries the missing finish and entry details", () => {
  const item = picks("2026-12-31T22:10")[0]!;
  expect(item).toMatchObject({
    name: title, placeName: "Whistling Rail", status: "check_first",
    price: { kind: "paid", minCents: 500, maxCents: 500, per: "person", evidence: "published" },
    event: { startsAt: "2027-01-01T03:30:00.000Z", endsAt: null, lateEntry: null },
    timing: { travel: { mode: "walk", minutes: 1 }, closesAt: null },
    actions: { websiteUrl: "https://www.bxvlcoffeehouse.com/artist-exposition.html" },
  });
  expect(item.copy.sentence).toContain("$5 cover, drinks extra. 10:30pm to past midnight.");
  expect(item.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["HOURS_APPROXIMATE", "ADMISSION_UNKNOWN"]));
  expect(picks("2026-12-31T22:20", { company: "date", cap: 1500, minutes: 160 })[0]?.name).toBe(title);
});

it("leaves the event out when the cover, age guidance or firm return deadline rules it out", () => {
  for (const request of [{ cap: 0 }, { cap: 499 }, { age: 19 }, { minutes: 60 }]) {
    expect(picks("2026-12-31T22:10", request).some(i => i.name === title)).toBe(false);
  }
});

it.each(["2026-12-30T22:10", "2026-12-31T22:29", "2027-01-01T00:10", "2027-01-07T22:10"])(
  "does not infer a repeat or late admission for %s", slot => {
    expect(picks(slot).some(i => i.name === title)).toBe(false);
  },
);
