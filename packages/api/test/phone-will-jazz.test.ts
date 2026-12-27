import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Hear Will Library’s 17-piece jazz band rehearse";

function jazz({ at = "2027-01-06T17:45", minutes = 90, company = "date", youngestAge = 27, free = false } = {}) {
  const now = new Date(at + ":00-05:00");
  const result = search({
    areaId: "yonkers", origin: { lat: 40.951, lon: -73.842 }, travelMode: "walk", company, youngestAge,
    windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000).toISOString(),
    categories: ["live_music"], eventsOnly: true, taste: [{ interest: "live_music", weight: 1 }],
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 2000, currency: "USD" },
  }, now, [], policies, false);
  return RecommendationResponse.parse(result).items;
}

it("fits part of the rehearsal from the published music start and leaves price and seats unconfirmed", () => {
  const [item] = jazz();
  expect(item).toMatchObject({
    name: title, status: "check_first", placeName: "Grinton I. Will Library", price: { kind: "unknown" },
    event: { startsAt: "2027-01-06T23:00:00.000Z", endsAt: "2027-01-07T01:00:00.000Z", lateEntry: null },
    timing: { usefulMinutes: 66 },
  });
  expect(item?.copy.sentence).toContain("Doors at 5:30pm.");
  expect(item?.caveats.map(caveat => caveat.code)).toContain("PRICE_UNKNOWN");
});

it("excludes the rehearsal after the arrival window, for children, in free-only searches or on unverified dates", () => {
  for (const options of [
    { minutes: 50 }, { at: "2027-01-06T17:57" }, { company: "family", youngestAge: 7 },
    { free: true }, { at: "2027-01-20T17:45" },
  ]) {
    expect(jazz(options).some(item => item.name === title), JSON.stringify(options)).toBe(false);
  }
});
