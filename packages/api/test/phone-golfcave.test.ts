import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function golf(slot: string, company: string | null = "date", youngestAge = 24, maxCents = 5000, windowMinutes = 120) {
  const now = new Date(`${slot}:00-05:00`);
  const read = (query: unknown) => RecommendationResponse.parse(search(query, now, [], policies, false));
  let page = read({
    areaId: "white_plains", origin: { lat: 41.038, lon: -73.807 }, travelMode: "walk",
    mood: "active", windowMinutes, company: company ?? undefined, youngestAge,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    budget: { kind: "max", maxCents, currency: "USD" },
  });
  while (page.page.nextCursor && !page.items.some(item => item.name === "GolfCave White Plains")) {
    page = read({ cursor: page.page.nextCursor });
  }
  return page.items.find(i => i.name === "GolfCave White Plains");
}

it("offers a private game near Knollwood Road for two without promising a slot", () => {
  const item = golf("2026-12-26T18:45", "date", 24, 3750)!;
  expect(item).toMatchObject({
    status: "check_first", actions: { phone: "+1 914-546-2283" },
    price: { per: "person", minCents: 3750 },
    timing: { closesAt: "2026-12-27T02:15:00.000Z", visit: { minMinutes: 60 } },
  });
  expect(item.copy.sentence).toContain("Capture the Flag");
  expect(item.caveats.some(c => c.code === "ADMISSION_UNCONFIRMED")).toBe(true);
  expect(golf("2026-12-26T18:45", "date", 24, 3749)).toBeUndefined();
  expect(golf("2026-12-26T18:45", "alone", 24, 5000)).toBeUndefined();
});

it.each(["alone", "friends", "date", "family"])("explains the request for an adult when visiting as %s", company => {
  const item = golf("2026-12-29T18:45", company, 16, 7500)!;
  expect(item.status).toBe("check_first");
  expect(item.copy.sentence).toMatch(/under 18.*adult/i);
  if (company === "alone") expect(item.copy.sentence).toContain("Closest to the Pin");
});

it.each([["friends", "friends"], ["family", "family"], ["Any", null]] as const)(
  "rules out a guest hour only when even a full Cave exceeds the %s budget", (_party, company) => {
    const slot = "2026-12-26T18:45";
    expect(golf(slot, company, 24, 1249)).toBeUndefined();
    const item = golf(slot, company, 24, 1250);
    expect(item).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
    expect(item?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
    expect(item?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  },
);

it.each(["2026-12-20T18:45", "2026-12-24T18:45", "2026-12-25T18:45", "2026-12-26T20:10",
  "2026-12-26T22:00", "2026-12-31T18:45", "2027-01-01T18:45", "2027-01-11T14:00"])(
  "skips unreviewed dates and visits outside a full guest hour at %s", slot => {
    expect(golf(slot)).toBeUndefined();
  },
);

it("offers January guest hours with a booking check and preserves price, timing and accompaniment guidance", () => {
  const slot = "2027-01-02T18:45";
  const date = golf(slot, "date", 24, 3750);
  expect(date).toMatchObject({ status: "check_first", price: { minCents: null, maxCents: null, per: "person" },
    timing: { closesAt: "2027-01-03T02:15:00.000Z", visit: { minMinutes: 60 } } });
  expect(date?.copy.sentence).toContain("Capture the Flag");
  expect(date?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(date?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(golf("2027-01-03T14:00", "family", 16, 2500)?.copy.sentence).toMatch(/under 18.*adult/i);
  expect(golf(slot, "date", 24, 3749)).toBeUndefined();
  expect(golf(slot, "date", 24, 3750, 60)).toBeUndefined();
  expect(golf("2027-01-03T20:15")).toBeUndefined();
});
