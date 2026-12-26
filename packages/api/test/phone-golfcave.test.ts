import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function golf(slot: string, company: string | null = "date", youngestAge = 24, maxCents = 5000) {
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const read = (query: unknown) => RecommendationResponse.parse(search(query, now, [], policies, false));
  let page = read({
    areaId: "white_plains", origin: { lat: 41.038, lon: -73.807 }, travelMode: "walk",
    mood: "active", windowMinutes: 120, company: company ?? undefined, youngestAge,
    budget: { kind: "max", maxCents, currency: "USD" },
  });
  while (page.page.nextCursor && !page.items.some(item => item.name === "GolfCave White Plains")) {
    page = read({ cursor: page.page.nextCursor });
  }
  return page.items.find(i => i.name === "GolfCave White Plains");
}

it("offers a private game near Knollwood Road for two without promising a slot", () => {
  const item = golf("26T18:45", "date", 24, 3750)!;
  expect(item).toMatchObject({
    status: "check_first", actions: { phone: "+1 914-546-2283" },
    price: { per: "person", minCents: 3750 },
    timing: { closesAt: "2026-12-27T02:15:00.000Z", visit: { minMinutes: 60 } },
  });
  expect(item.copy.sentence).toContain("Capture the Flag");
  expect(item.caveats.some(c => c.code === "ADMISSION_UNCONFIRMED")).toBe(true);
  expect(golf("26T18:45", "date", 24, 3749)).toBeUndefined();
  expect(golf("26T18:45", "alone", 24, 5000)).toBeUndefined();
});

it.each(["alone", "friends", "date", "family"])("explains the request for an adult when visiting as %s", company => {
  const item = golf("29T18:45", company, 16, 7500)!;
  expect(item.status).toBe("check_first");
  expect(item.copy.sentence).toMatch(/under 18.*adult/i);
  if (company === "alone") expect(item.copy.sentence).toContain("Closest to the Pin");
});

it.each([["friends", "friends"], ["family", "family"], ["Any", null]] as const)(
  "rules out a guest hour only when even a full Cave exceeds the %s budget", (_party, company) => {
    const slot = "26T18:45";
    expect(golf(slot, company, 24, 1249)).toBeUndefined();
    const item = golf(slot, company, 24, 1250);
    expect(item).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
    expect(item?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
    expect(item?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  },
);

it.each(["20T18:45", "24T18:45", "25T18:45", "26T20:10", "26T22:00", "31T18:45"])(
  "skips unreviewed dates and visits outside a full guest hour at %s", slot => {
    expect(golf(slot)).toBeUndefined();
  },
);
