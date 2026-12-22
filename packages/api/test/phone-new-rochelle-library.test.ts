import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "New Rochelle Public Library";
function family(day: string, time = "10:15", youngestAge = 6, free = false, minutes = 150) {
  const now = new Date(day + "T" + time + ":00-05:00");
  const page = RecommendationResponse.parse(search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, travelMode: "drive",
    company: "family", youngestAge, mood: "culture", eventsOnly: true,
    taste: [{ interest: "live_music", weight: 1 }], windowMinutes: minutes,
    backBy: new Date(+now + minutes * 60000).toISOString(),
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
  }, now, [], policies, false));
  return page.items.find(i => i.placeName === venue);
}

it.each([
  ["2026-12-28", "Musiquita", "Ages 3–11"],
  ["2026-12-30", "Mr. Matt", "Ages 2+"],
])("offers the dated performance on %s with a cost and space check", (day, artist, ages) => {
  const item = family(day)!;
  expect(item).toMatchObject({
    name: expect.stringContaining(artist), status: "check_first", price: { kind: "unknown" }, ageLimit: null,
    event: { startsAt: day + "T16:00:00.000Z", endsAt: day + "T16:45:00.000Z", lateEntry: false },
  });
  expect(item.copy.sentence).toContain(ages);
  expect(item.copy.sentence).toMatch(/first come/i);
  expect(item.copy.sentence).toContain("914-813-3716");
  expect(family(day, "10:15", 6, true)).toBeUndefined();
  expect(family(day, "10:15", 6, false, 90)).toBeUndefined();
  expect(family(day, "10:55")).toBeUndefined();
  expect(family(day, "11:45")).toBeUndefined();
});

it("matches the Nutcracker audience and does not repeat the shows", () => {
  expect(family("2026-12-28", "10:15", 11)).toBeDefined();
  expect(family("2026-12-28", "10:15", 12)).toBeUndefined();
  for (const day of ["2026-12-29", "2027-01-04", "2027-01-06"]) expect(family(day)).toBeUndefined();
});
