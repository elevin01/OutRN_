import { describe, expect, it } from "vitest";
import { PlaceDetails } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { details, stableId, venues } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const at = (local: string) => new Date("2026-12-" + local + ":00-05:00");
const booth = "guide/autophoto_orchard";
const request = () => new Request("https://example.org/v1/places/" + stableId(booth));

async function hours(local: string) {
  const serve = handler(policies, async () => [], () => at(local));
  return PlaceDetails.parse(await (await serve(request())).json()).hoursNow;
}

describe("phone guide hours on the place screen", () => {
  it("rechecks the current schedule at opening and closing, including a delayed visit", async () => {
    expect(await hours("29T11:52")).toMatchObject({ state: "closed", opensAt: at("29T12:00").toISOString() });
    expect(await hours("29T12:00")).toMatchObject({ state: "open", closesAt: at("29T22:00").toISOString() });
    expect(await hours("29T22:00")).toMatchObject({ state: "closed", opensAt: at("30T12:00").toISOString() });
  });

  it("never advertises hours past a review, or relies on a disputed or estimated schedule", () => {
    const now = at("29T13:00");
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
    expect(withHours({ validUntil: at("29T16:00") })).toEqual({
      state: "open", opensAt: null, closesAt: null, summary: "Open now",
    });
    expect(withHours({ validUntil: at("30T12:00"), value: { osm: "We 12:00-18:00" } })).toEqual({
      state: "closed", opensAt: null, closesAt: null, summary: "Closed now",
    });
  });

  it("does not infer holiday hours, a reopening past review or admission from an event time", async () => {
    expect(await hours("25T14:00")).toMatchObject({ state: "unknown", closesAt: null, opensAt: null });
    expect((await hours("30T22:00")).opensAt).toBeNull();
    const serve = handler(policies, async () => [], () => at("31T12:00"));
    expect((await serve(request())).status).toBe(404);
    const now = at("29T13:00");
    const venue = venues(now).find(v => v.id === stableId(booth))!;
    for (const candidate of [{ ...venue, kind: "occurrence" }, { ...venue, facts: {} }]) {
      expect(details(candidate, now).hoursNow).toMatchObject({ state: "unknown", opensAt: null, closesAt: null });
    }
  });
});
