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

// A nearby counter can also lead. Passing on that option should still
// surface a specific order at a second restaurant.
function dinnerAfterPizza(time = "21T17:30") {
  const items = dinner(10, {}, time);
  const first = items[0]!;
  if (first.name !== "Bronxville Pizza Station") return items;
  expect(first.copy.sentence).toContain("Buffalo chicken roll");
  expect(first.copy.sentence).toContain("$9.50 before tax");
  expect(first.status).toBe("check_first");
  const next = dinner(10, { dismissedIds: [first.id] }, time);
  expect(next.some(i => i.id === first.id)).toBe(false);
  return next;
}

describe("a concrete order on a limited dinner budget", () => {
  it("leads with an affordable order near the station while keeping the total unconfirmed", () => {
    const items = dinnerAfterPizza();
    expect(items[0]).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
    expect(items[0]!.copy.sentence).toMatch(/dumplings.*\$8.95|lo mein.*\$8.50/);
    expect(items[0]!.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
    expect(new Set(items.map(i => i.id)).size).toBe(items.length);
    expect(items.slice(0, 3).some(i => i.category.id === "dessert")).toBe(true);
    expect(dinner(10, { seenIds: [items[0]!.id] })[0]?.id).not.toBe(items[0]!.id);
  });

  it("keeps the counter-price warning when a Yonkers delivery menu provides the price", () => {
    const yonkers = { areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 } };
    for (const [cap, order] of [[10, "smoothie"], [15, "chicken over rice"]] as const) {
      const first = dinner(cap, yonkers)[0]!;
      expect(first).toMatchObject({ name: "NYCE Gourmet Deli", status: "check_first", price: { kind: "unknown" } });
      expect(first.copy.sentence).toContain(order);
      expect(first.copy.sentence).toMatch(/Uber Eats.*counter price/);
    }
    expect(dinner(7, yonkers).some(i => i.copy.sentence?.includes("$7.99"))).toBe(false);
  });

  it("puts a priced order first without bringing a closed or costly dish back", () => {
    expect(dinnerAfterPizza("28T19:00")[0]?.copy.sentence).toMatch(/\$8\.(50|95)/);
    const cheap = dinner(8);
    expect(cheap.slice(0, 3).map(i => i.copy.sentence).join(" ")).not.toMatch(/lo mein|pork soup dumplings|roast duck/i);
    const sweet = dinner(10, { taste: [{ interest: "cafes", weight: 1 }] });
    expect(sweet[0]?.category.id).not.toBe("restaurant");
  });
});
