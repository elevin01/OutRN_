import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const club = "Cafe Billiards Club";

function games(slot: string, company = "friends", youngestAge = 23, free = false, month = "2026-12") {
  const now = new Date(`${month}-${slot}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.953, lon: -73.844 }, travelMode: "walk", windowMinutes: 120,
    company, youngestAge, backBy: new Date(+now + 120 * 60_000).toISOString(),
    taste: [{ interest: "games", weight: 1 }],
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 2500, currency: "USD" },
  }, now, [], policies, false)).items;
}

it("finds a short walk for a late Tuckahoe Road games night without promising access or price", () => {
  const item = games("26T22:25")[0]!;
  expect(item).toMatchObject({
    name: club, status: "check_first", actions: { phone: "+1 914-779-6718" },
    price: { kind: "unknown" }, ageLimit: null,
    timing: { closesAt: null },
  });
  expect(item.timing.travel.minutes).toBeLessThan(10);
  expect(item.copy.sentence).toContain("doubles");
  expect(item.copy.sentence).toMatch(/walk-ins, ages, rates and table waits/);
  expect(item.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "PRICE_UNKNOWN"]));
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  expect(games("26T22:25", "friends", 23, true).some(i => i.name === club)).toBe(false);
});

it("keeps overnight play distinct from a guarantee, with ideas for pairs and solo players", () => {
  const date = games("27T00:15", "date", 19).find(i => i.name === club)!;
  expect(date.status).toBe("check_first");
  expect(date.copy.sentence).toContain("bank shot");
  const solo = games("30T22:25", "alone").find(i => i.name === club)!;
  expect(solo.copy.sentence).toContain("five balls");
});

it("stops at the earliest reported weekend close without claiming a confirmed last call", () => {
  const game = games("27T00:15").find(i => i.name === club)!;
  expect(game.timing).toMatchObject({ closesAt: null, finishBy: "2026-12-27T07:00:00.000Z" });
  expect(game.plan.at(-1)!.text).not.toMatch(/when it closes/i);
});

it.each(["20T22:25", "24T22:25", "25T22:25", "26T00:15", "27T01:55", "27T02:05", "28T16:00", "28T00:55", "31T00:15"])(
  "skips unreviewed, holiday, too-late or expired starts on %s", slot => {
    expect(games(slot).some(i => i.name === club)).toBe(false);
  },
);

it.each([
  ["02T20:08", "date", "bank shot"],
  ["02T22:25", "friends", "doubles"],
  ["03T00:15", "alone", "five balls"],
] as const)("offers a pool idea for %s without promising a table or price", (slot, company, tip) => {
  const item = games(slot, company, 24, false, "2027-01")[0];
  expect(item).toMatchObject({ name: club, status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 914-779-6718" } });
  expect(item?.copy.sentence).toContain(tip);
  expect(item?.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  if (slot === "03T00:15") expect(item?.timing).toMatchObject({ closesAt: null, finishBy: "2027-01-03T07:00:00.000Z" });
});

it.each(["01T22:25", "02T00:15", "03T01:38", "04T16:50", "11T20:25"])(
  "keeps the pool hall out of holiday, disputed, too-late and expired searches on Jan %s", slot => {
    expect(games(slot, "friends", 24, false, "2027-01").some(i => i.name === club)).toBe(false);
  },
);

it("does not treat unknown table prices as free admission", () => {
  expect(games("02T22:25", "friends", 24, true, "2027-01").some(i => i.name === club)).toBe(false);
});
