import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function jazz(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 100;
  return search({
    areaId: "les", origin: { lat: 40.7086, lon: -74.0123 }, travelMode: "walk",
    company: "family", youngestAge: 8, windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), eventsOnly: true, categories: ["live_music"],
    budget: { kind: "max", maxCents: 1500, currency: "USD" }, ...options,
  }, now, [], policies, false).items.find(i => i.placeName === "One Flight Up");
}

it.each(["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"])(
  "offers the dated jazz set on %s with parental supervision and a required drink",
  day => {
    const set = jazz(day + "T15:40");
    expect(set).toMatchObject({
      name: expect.stringContaining("KEYED UP!"), status: "check_first", callToAction: "check", ageLimit: null,
      price: { kind: "unknown" }, event: { startsAt: day + "T21:00:00.000Z", endsAt: day + "T23:00:00.000Z", lateEntry: null },
      timing: { usefulMinutes: 72 },
    });
    expect(set?.copy.sentence).toContain("One drink minimum");
    expect(set?.copy.sentence).toContain("Minors need a parent and cannot sit at the bar");
    expect(set?.caveats.map(note => note.code)).toEqual(expect.arrayContaining(["ADMISSION_UNCONFIRMED", "PRICE_UNKNOWN"]));
    expect(set?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
  },
);

it("honors supervision, strict free, return time, late arrival and the listed dates", () => {
  const at = "2026-12-29T15:40";
  expect(jazz(at, { company: "alone", youngestAge: 17 })).toBeUndefined();
  expect(jazz(at, { company: "alone", youngestAge: 18 })?.status).toBe("check_first");
  expect(jazz(at, { budget: { kind: "free" } })).toBeUndefined();
  expect(jazz(at, { windowMinutes: 60 })).toBeUndefined();
  expect(jazz("2026-12-29T16:02")).toBeUndefined();
  expect(jazz("2027-01-02T15:40")).toBeUndefined();
});
