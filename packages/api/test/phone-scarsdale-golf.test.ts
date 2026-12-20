import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function golf(start: string, company: string, maxCents: number) {
  const now = new Date(start + ":00-05:00");
  let page = RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, windowMinutes: 180,
    company, youngestAge: 19, mood: "active", budget: { kind: "max", maxCents, currency: "USD" },
  }, now, [], policies, false));
  while (true) {
    const bay = page.items.find(i => i.name === "GOLFZON Social Scarsdale");
    if (bay || !page.page.nextCursor) return bay;
    page = RecommendationResponse.parse(search({ cursor: page.page.nextCursor }, now, [], policies, false));
  }
}

it("rules out the suggested hour for a $12 solo search without assuming a group size for friends", () => {
  const start = "2026-12-21T17:50";
  expect(golf(start, "alone", 1200)).toBeUndefined();
  expect(golf(start, "friends", 2000)?.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
});

it.each([
  ["2026-12-21T11:30", 6500], // weekday daytime
  ["2026-12-21T15:28", 6500], // first arrival at 3:59, later starts cost more
  ["2026-12-21T15:29", 7900], // travel and parking push arrival to 4:00
  ["2026-12-20T11:30", 7900], // weekend
] as const)("uses the regular bay rate at arrival on %s only to rule out unaffordable hours", (start, cents) => {
  for (const company of ["alone", "date"]) {
    const each = company === "alone" ? cents : cents / 2;
    expect(golf(start, company, each - 1)).toBeUndefined();
    const pick = golf(start, company, each)!;
    expect(pick.status).toBe("check_first");
    expect(pick.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  }
});
