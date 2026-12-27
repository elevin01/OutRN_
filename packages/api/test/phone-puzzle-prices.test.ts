import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { validateFactValue } from "@outrn/core";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function room(day: number | string, company = "friends", maxCents = 3000, youngestAge = company === "family" ? 10 : 23) {
  const date = typeof day === "number" ? `2026-12-${day}` : day;
  const now = new Date(date + "T13:00:00-05:00");
  const body = {
    areaId: "white_plains", origin: { lat: 41.0295, lon: -73.766 }, travelMode: "walk",
    company, youngestAge, categories: ["activity"],
    windowMinutes: 120, taste: [{ interest: "games", weight: 1 }],
    budget: { kind: "max", maxCents, currency: "USD" },
  };
  const read = (request: unknown) => RecommendationResponse.parse(search(request, now, [], policies, false));
  let page = read(body);
  for (;;) {
    const game = page.items.find(i => i.name === "The Puzzle Parlour");
    if (game || !page.page.nextCursor) return game;
    page = read({ cursor: page.page.nextCursor });
  }
}

it("does not promise the six-player discount for an unspecified group size", () => {
  for (const company of ["friends", "family"]) {
    const game = room(22, company)!;
    expect(game.price).toMatchObject({ minCents: 2899, maxCents: 4499 });
    expect(game.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
    expect(game.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
    expect(game.copy.sentence).not.toContain("within budget");
    expect(game.copy.sentence).toContain("6–8");
    expect(room(26, company)).toBeUndefined();
    expect(room(26, company, 3500)!.price).toMatchObject({ minCents: 3299, maxCents: 4999 });
  }
});

it("preserves exact pair rates, group-only access, holiday uncertainty and expiry", () => {
  expect(room(22, "date")).toBeUndefined();
  expect(room(22, "date", 4600)!.price).toMatchObject({ minCents: 4499, maxCents: 4499 });
  expect(room(26, "date", 4600)).toBeUndefined();
  expect(room(26, "date", 5500)!.price).toMatchObject({ minCents: 4999, maxCents: 4999 });
  expect(room(22, "alone", 5500)).toBeUndefined();
  // Even the full advertised rate excludes tax.
  for (const game of [room(30, "friends", 4499)!, room(26, "date", 4999)!]) {
    expect(game.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
    expect(game.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  }
  for (const day of [20, 24, 25, 31]) expect(room(day, "friends", 5500)).toBeUndefined();
});

it("restores the regular January sessions with the right pair and group prices", () => {
  const date = "2027-01-02";
  expect(room(date, "date", 4998)).toBeUndefined();
  expect(room(date, "date", 5500)).toMatchObject({
    status: "check_first",
    price: { minCents: 4999, maxCents: 4999 },
    timing: { closesAt: "2027-01-03T04:00:00.000Z", visit: { minMinutes: 60 } },
  });
  expect(room("2027-01-03", "date", 4600)).toMatchObject({
    status: "check_first", price: { minCents: 4499, maxCents: 4499 },
    timing: { closesAt: "2027-01-04T01:00:00.000Z" },
  });
  const family = room(date, "family", 4000);
  expect(family?.price).toMatchObject({ minCents: 3299, maxCents: 4999 });
  expect(family?.copy.sentence).toContain("Ages 14 and under need a paying adult.");
  expect(family?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(family?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(room("2027-01-10", "friends", 5500)?.status).toBe("check_first");
  for (const blocked of ["2026-12-31", "2027-01-01", "2027-01-04", "2027-01-12"]) {
    expect(room(blocked, "friends", 5500)).toBeUndefined();
  }
  expect(room(date, "alone", 5500)).toBeUndefined();
});

it("names the paying adult requirement even on a young pair's date recommendation", () => {
  const game = room("2027-01-02", "date", 5500, 14);
  expect(game?.status).toBe("check_first");
  expect(game?.copy.sentence).toContain("Ages 14 and under need a paying adult.");
  expect(game?.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("rejects a group floor outside the published range", () => {
  for (const groupPeakMinimum of [28, 50]) {
    expect(validateFactValue("price", {
      currency: "USD", basis: "per_person", min: 28.99, max: 49.99,
      forTwo: { standard: 44.99, peak: 49.99, groupPeakMinimum, peakAfterHour: [{ weekday: 6, hour: 12 }] },
    })).not.toBeNull();
  }
});
