import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function workshops(date: string, time = "11:15", maxCents = 1500, dismissedIds: string[] = []) {
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, travelMode: "drive", windowMinutes: 120,
    company: "family", youngestAge: 5, mood: "culture", eventsOnly: true, categories: ["activity"],
    taste: [{ interest: "art", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" }, dismissedIds,
  }, new Date(date + "T" + time + ":00-05:00"), [], policies, false)).items;
}

it.each(["2026-12-26", "2026-12-28", "2026-12-30", "2027-01-02"])("offers a lantern workshop on %s without duplicating the museum", date => {
  const first = workshops(date).filter(i => i.placeName === "Hudson River Museum");
  expect(first).toHaveLength(1);
  // On dates shared with another craft, dismissing that project can reveal this one.
  const items = first[0]!.name.includes("lantern") ? first : workshops(date, "11:15", 1500, [first[0]!.id]);
  const lantern = items.find(i => i.name.includes("lantern"));
  expect(lantern).toMatchObject({
    status: "check_first", ageLimit: null, price: { minCents: 1500 },
    event: { startsAt: date + "T17:00:00.000Z", endsAt: date + "T21:00:00.000Z", lateEntry: false },
    copy: { sentence: expect.stringContaining("Adults $15, ages 3–18 $8") },
  });
});

it("does not offer the child price to the whole family, late arrival or a weekly repeat", () => {
  for (const items of [workshops("2027-01-02", "11:15", 1499), workshops("2027-01-02", "11:55"), workshops("2027-01-09")]) {
    expect(items.some(i => i.name.includes("lantern"))).toBe(false);
  }
});
