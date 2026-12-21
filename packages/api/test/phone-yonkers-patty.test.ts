import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const shop = "Lezama’s Pizza";

function fromDowntown(slot: string, maxCents = 500) {
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, company: "alone", youngestAge: 23,
    windowMinutes: 120, mood: "food", taste: [{ interest: "food", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
    expect(items.length).toBeLessThanOrEqual(90);
  }
  return items;
}

it("offers a local $5 Sunday snack without promising a counter price", () => {
  const first = fromDowntown("27T19:40")[0]!;
  expect(first).toMatchObject({
    name: shop, status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 914-613-8484" },
  });
  expect(first.timing.travel.minutes).toBeLessThan(20);
  expect(first.copy.sentence).toContain("Jamaican beef patty ($4 on Slice before tax)");
  expect(first.copy.sentence).toContain("counter price");
  expect(first.caveats.some(c => c.code === "PRICE_UNKNOWN")).toBe(true);
  expect(first.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
});

it("matches each order to its listed price and never treats it as free", () => {
  const idea = (cap: number) => fromDowntown("21T19:00", cap).find(i => i.name === shop)!.copy.sentence;
  expect(idea(600)).toContain("gourmet slice");
  expect(idea(400)).toContain("Jamaican beef patty");
  expect(idea(399)).toContain("garlic knots");
  expect(idea(199)).not.toMatch(/patty|knots|gourmet slice/i);
  expect(fromDowntown("21T19:00", 0).some(i => i.name === shop)).toBe(false);
});

it.each(["21T21:00", "24T19:40", "25T19:40", "31T19:40"])("skips a late Monday arrival, holiday or expired stop at %s", slot => {
  expect(fromDowntown(slot).some(i => i.name === shop)).toBe(false);
});
