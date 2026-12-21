import { describe, expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function dinner(cap: number, overrides = {}, time = "21T17:30") {
  const now = new Date("2026-12-" + time + ":00-05:00");
  const plan = {
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, youngestAge: 23, company: "alone",
    windowMinutes: 120, mood: "food", taste: [{ interest: "food", weight: 1 }],
    budget: { kind: "max", maxCents: cap * 100, currency: "USD" }, ...overrides,
  };
  const read = (input: unknown) => RecommendationResponse.parse(search(input, now, [], policies, false));
  let page = read(plan);
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  return items;
}

describe("a concrete order on a limited dinner budget", () => {
  it("leads with an affordable order near the station while keeping the total unconfirmed", () => {
    const items = dinner(10);
    expect(items[0]).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
    expect(items[0]!.copy.sentence).toMatch(/dumplings.*\$8.95|lo mein.*\$8.50/);
    expect(items[0]!.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
    expect(new Set(items.map(i => i.id)).size).toBe(items.length);
    expect(items.slice(0, 3).some(i => i.category.id === "dessert")).toBe(true);
    expect(dinner(10, { seenIds: [items[0]!.id] })[0]?.id).not.toBe(items[0]!.id);
  });

  it("puts a priced order first without bringing a closed or costly dish back", () => {
    expect(dinner(10, {}, "28T19:00")[0]?.copy.sentence).toMatch(/\$8\.(50|95)/);
    const cheap = dinner(8);
    expect(cheap.slice(0, 3).map(i => i.copy.sentence).join(" ")).not.toMatch(/lo mein|pork soup dumplings|roast duck/i);
    const sweet = dinner(10, { taste: [{ interest: "cafes", weight: 1 }] });
    expect(sweet[0]?.category.id).not.toBe("restaurant");
  });
});
