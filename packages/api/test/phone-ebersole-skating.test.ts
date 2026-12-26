import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const rink = "Ebersole Ice Rink";

function walking(at: string, maxCents: number, windowMinutes: number, company: "friends" | "family" | "alone" = "friends") {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.0346, lon: -73.7594 }, travelMode: "walk",
    mood: "active", eventsOnly: true, company, youngestAge: company === "family" ? 8 : 24,
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    budget: { kind: "max", maxCents, currency: "USD" },
  }, now, [], policies, false)).items;
}

it("leads a short White Plains walk with the published Friday rate and a session check", () => {
  const [first] = walking("2027-01-08T17:32", 1200, 100);
  expect(first).toMatchObject({
    placeName: rink, status: "check_first", timing: { usefulMinutes: 60 },
    price: { kind: "paid", minCents: 600, maxCents: 1200 },
    event: { startsAt: "2027-01-08T22:50:00.000Z", endsAt: "2027-01-08T23:50:00.000Z" },
  });
  expect(first?.event?.dropIn).toBeUndefined();
  expect(first?.copy.sentence).toContain("$6 adult entry, $12 with rentals");
  expect(first?.copy.sentence).toContain("914-422-1390");
  expect(first?.caveats.map(note => note.code)).toContain("ADMISSION_UNKNOWN");

  expect(walking("2027-01-08T17:32", 1199, 100)[0]?.caveats.map(note => note.code)).toContain("PRICE_UNKNOWN");
});

it("omits the Friday skate when the budget, arrival, return or review date cannot fit", () => {
  for (const [at, cap, minutes] of [
    ["2027-01-08T17:32", 599, 100],
    ["2027-01-08T18:02", 1200, 100],
    ["2027-01-08T17:32", 1200, 48],
    ["2027-01-01T17:32", 1200, 100],
    ["2027-01-22T17:32", 1200, 100],
  ] as const) {
    expect(walking(at, cap, minutes).some(item => item.placeName === rink)).toBe(false);
  }
});

it("fits a family weekend skate or a solo MLK Day skate before the return deadline", () => {
  for (const [date, company] of [["2027-01-09", "family"], ["2027-01-18", "alone"]] as const) {
    const [first] = walking(date + "T12:40", 1800, 100, company);
    expect(first).toMatchObject({
      placeName: rink, status: "check_first", price: { kind: "paid", minCents: 1200, maxCents: 1800 },
      event: { startsAt: date + "T18:00:00.000Z", endsAt: date + "T20:00:00.000Z" },
      timing: { finishBy: date + "T19:07:00.000Z" },
    });
  }
});
