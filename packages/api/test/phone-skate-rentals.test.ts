import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const sessions = [
  { place: "Murray's Skating Center", slot: "22T09:35", entry: 1400, rental: 700, company: "family" },
  { place: "Ebersole Ice Rink", slot: "26T12:30", entry: 1200, rental: 600, company: "date" },
  { place: "Ebersole Ice Rink", slot: "18T17:10", entry: 600, rental: 600, company: "friends" },
];

it.each(sessions)("checks skate costs at $place on December $slot", ({ place, slot, entry, rental, company }) => {
  const family = company === "family";
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const total = entry + rental;
  function skate(maxCents: number) {
    const body = {
      areaId: family ? "yonkers" : "white_plains",
      origin: family ? { lat: 40.955, lon: -73.854 } : { lat: 41.034, lon: -73.764 },
      company, youngestAge: family ? 8 : 24, travelMode: "drive", windowMinutes: family ? 120 : 180,
      backBy: family ? new Date(+now + 120 * 60000).toISOString() : undefined,
      mood: "active", taste: [{ interest: "sports", weight: 1 }], eventsOnly: true,
      budget: { kind: "max", maxCents, currency: "USD" },
    };
    const read = (request: unknown) => RecommendationResponse.parse(search(request, now, [], policies, false));
    let page = read(body);
    for (;;) {
      const result = page.items.find(i => i.placeName === place);
      if (result || !page.page.nextCursor) return result;
      page = read({ cursor: page.page.nextCursor });
    }
  }

  expect(skate(entry - 1)).toBeUndefined();
  for (const cap of [entry, total - 100]) {
    const item = skate(cap)!;
    expect(item).toMatchObject({ status: "check_first", price: { minCents: entry, maxCents: total } });
    expect(item.copy.sentence).toContain(`$${total / 100}`);
    expect(item.copy.sentence).not.toContain("within budget");
    expect(item.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
    expect(item.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  }
  const covered = skate(total)!;
  expect(covered.reasons.map(r => r.code)).toContain("FITS_BUDGET");
  expect(covered.status).toBe("check_first");
});
