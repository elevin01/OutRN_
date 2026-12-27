import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "The Gutter L.E.S.";
const cap = (maxCents: number) => ({ kind: "max" as const, maxCents, currency: "USD" });

function lane(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 85;
  return search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.9876 }, travelMode: "walk",
    mood: "active", company: "date", youngestAge: 25, windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    taste: [{ interest: "games", weight: 1 }], budget: cap(3500), ...options,
  }, now, [], policies, false).items.find(item => item.name === venue);
}

it.each([
  ["2027-01-02T15:15", 3300, "$66 for two"],
  ["2027-01-03T13:40", 2900, "$58 for two"],
] as const)("offers the right lane-and-shoes rate for two at %s while asking for a lane check", (at, cents, total) => {
  const pick = lane(at, { budget: cap(cents) });
  expect(pick).toMatchObject({
    status: "check_first", callToAction: "check",
    price: { kind: "paid", per: "person", minCents: cents, maxCents: cents },
    actions: { websiteUrl: "https://gutterbarbowl.com/lower-east-side" },
  });
  expect(pick?.copy.sentence).toContain(total);
  expect(pick?.copy.sentence).toContain("Check the wait");
  expect(pick?.caveats).toContainEqual(expect.objectContaining({ code: "ADMISSION_UNKNOWN" }));
  expect(lane(at, { budget: cap(cents - 1) })).toBeUndefined();
});

it("keeps same-tier overnight bowling and withholds unverified changes between lane rates", () => {
  const saturday = lane("2027-01-02T23:10", { budget: cap(3300) });
  expect(saturday).toMatchObject({
    status: "check_first", price: { minCents: 3300, maxCents: 3300 },
    timing: { finishBy: "2027-01-03T05:00:00.000Z", closesAt: null },
  });
  expect(lane("2027-01-02T23:35")).toBeUndefined();
  expect(lane("2027-01-03T00:05", { budget: cap(2900) })).toBeUndefined();
  expect(lane("2027-01-07T00:05")).toBeUndefined();
  expect(lane("2027-01-04T00:05", { budget: cap(2900) })?.price).toMatchObject({ minCents: 2900, maxCents: 2900 });
  expect(lane("2027-01-08T00:05", { budget: cap(3300) })?.price).toMatchObject({ minCents: 3300, maxCents: 3300 });
});

it("matches a solo game and carries the published age rules into a family bowling plan", () => {
  const solo = lane("2027-01-04T17:10", { company: "alone", budget: cap(5000) });
  expect(solo).toMatchObject({ status: "check_first", price: { minCents: 5000, maxCents: 5000 } });
  expect(solo?.copy.sentence).toContain("Try for three spares");
  expect(lane("2027-01-04T17:10", { company: "alone", youngestAge: 20, budget: cap(5000) })).toBeUndefined();

  const family = { company: "family", youngestAge: 8, budget: cap(2500) } as const;
  const daytime = lane("2027-01-10T14:20", family);
  expect(daytime?.status).toBe("check_first");
  expect(daytime?.caveats).toContainEqual(expect.objectContaining({
    code: "ADMISSION_UNCONFIRMED", required: true, text: expect.stringContaining("21+ guest"),
  }));
  expect(daytime?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
  expect(lane("2027-01-10T19:02", family)).toBeUndefined();
});

it("withholds the ordinary hours over the holiday gap, after expiry and on incompatible requests", () => {
  for (const at of ["2026-12-31T17:05", "2027-01-01T15:05", "2027-01-02T00:05", "2027-01-11T17:05"]) {
    expect(lane(at), at).toBeUndefined();
  }
  expect(lane("2027-01-02T15:15", { budget: { kind: "free" } })).toBeUndefined();
  expect(lane("2027-01-02T15:15", { windowMinutes: 35 })).toBeUndefined();
  expect(lane("2026-12-30T17:05")?.status).toBe("ready");
});
