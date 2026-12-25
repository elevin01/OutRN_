import { describe, expect, it } from "vitest";
import { PlaceDetails, RecommendationResponse } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { details, stableId, venues } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const at = (local: string) => new Date(local + ":00-05:00");
const booth = "guide/autophoto_orchard";
const request = () => new Request("https://example.org/v1/places/" + stableId(booth));

function place(local: string) {
  return handler(policies, async () => [], () => at(local))(request());
}

async function hours(local: string) {
  return PlaceDetails.parse(await (await place(local)).json()).hoursNow;
}

describe("phone guide hours on the place screen", () => {
  it("rechecks the current schedule at opening and closing, including a delayed visit", async () => {
    expect(await hours("2026-12-29T11:52")).toMatchObject({ state: "closed", opensAt: at("2026-12-29T12:00").toISOString() });
    expect(await hours("2026-12-29T12:00")).toMatchObject({ state: "open", closesAt: at("2026-12-29T22:00").toISOString() });
    expect(await hours("2026-12-29T22:00")).toMatchObject({ state: "closed", opensAt: at("2026-12-30T12:00").toISOString() });
  });

  it("never advertises hours past a review, or relies on a disputed or estimated schedule", () => {
    const now = at("2026-12-29T13:00");
    const venue = venues(now).find(v => v.id === stableId(booth))!;
    const withHours = (overrides: object) => details({
      ...venue, facts: { opening_hours: { ...venue.facts.opening_hours, ...overrides } },
    }, now).hoursNow;
    for (const patch of [{ conflict: true }, { evidenceClass: "estimate" }, { validUntil: now }, { validUntil: null }]) {
      expect(withHours(patch)).toMatchObject({ state: "unknown", opensAt: null, closesAt: null });
    }
    // This morning's opening is over, and the next one is outside the lookahead.
    expect(withHours({ value: { osm: "Tu 09:00-12:00" } })).toEqual({
      state: "closed", opensAt: null, closesAt: null, summary: "Closed now",
    });
    expect(withHours({ validUntil: at("2026-12-29T16:00") })).toEqual({
      state: "open", opensAt: null, closesAt: null, summary: "Open now",
    });
    expect(withHours({ validUntil: at("2026-12-30T12:00"), value: { osm: "We 12:00-18:00" } })).toEqual({
      state: "closed", opensAt: null, closesAt: null, summary: "Closed now",
    });
  });

  it("does not infer holiday hours, a reopening past review or admission from an event time", async () => {
    for (const holiday of ["2026-12-25", "2026-12-31", "2027-01-01"]) {
      expect(await hours(holiday + "T14:00")).toMatchObject({ state: "unknown", closesAt: null, opensAt: null });
    }
    expect((await hours("2026-12-30T22:00")).opensAt).toBeNull();
    expect((await hours("2027-01-10T22:00")).opensAt).toBeNull();
    expect((await place("2027-01-11T00:00")).status).toBe(404);
    const now = at("2026-12-29T13:00");
    const venue = venues(now).find(v => v.id === stableId(booth))!;
    for (const candidate of [{ ...venue, kind: "occurrence" }, { ...venue, facts: {} }]) {
      expect(details(candidate, now).hoursNow).toMatchObject({ state: "unknown", opensAt: null, closesAt: null });
    }
  });
});

describe("Autophoto in early January", () => {
  function picks(local: string, company: "alone" | "family" | "date", maxCents = 0) {
    const budget = maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" };
    const result = search({
      areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk", windowMinutes: 90,
      company, youngestAge: company === "family" ? 8 : 24, mood: "culture",
      taste: [{ interest: "art", weight: 1 }], budget,
    }, at(local), [], policies, false);
    return RecommendationResponse.parse(result).items;
  }

  it("keeps the free exhibition specific and offers recording only as an optional paid idea", () => {
    const family = picks("2027-01-02T14:15", "family")[0];
    expect(family).toMatchObject({
      name: "Autophoto", status: "ready", price: { kind: "free" },
      timing: { closesAt: "2027-01-03T03:00:00.000Z" },
    });
    expect(family?.copy.sentence).toContain("listen to vintage recorded letters");
    expect(family?.copy.sentence).not.toContain("$20");
    const solo = picks("2027-01-06T19:10", "alone", 2500)[0];
    expect(solo).toMatchObject({ name: "Autophoto", status: "ready", price: { kind: "free" } });
    expect(solo?.copy.sentence).toContain("Ask about recording a note to your future self on vinyl. $20 for up to two minutes.");
    expect(picks("2027-01-10T15:45", "date", 1500)[0]?.copy.sentence).toContain("Pick an album cover for each other");
  });

  it("does not recommend the exhibit during unverified hours or beyond the recheck", () => {
    for (const local of ["2026-12-31T14:15", "2027-01-01T14:15", "2027-01-02T21:45", "2027-01-04T14:15", "2027-01-12T14:15"]) {
      expect(picks(local, "family").some(item => item.name === "Autophoto"), local).toBe(false);
    }
  });
});
