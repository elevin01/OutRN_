import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function dessert(maxCents: number, company = "alone", slot = "21T21:00") {
  const body = {
    areaId: "yonkers", origin: { lat: 40.953, lon: -73.858 }, travelMode: "walk",
    mood: "food", company, youngestAge: company === "family" ? 9 : 23, windowMinutes: 75,
    budget: maxCents ? { kind: "max", currency: "USD", maxCents } : { kind: "free" },
  };
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const page = RecommendationResponse.parse(search(body, now, [], policies, false));
  return page.items.find(i => i.name === "Chocolate House Yonkers");
}

it.each(["alone", "date", "family"])("replaces an over-budget crêpe for %s without promising the counter price", company => {
  const item = dessert(500, company)!;
  expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 914-202-9558" } });
  expect(item.copy.sentence).toContain("$4.29 on ChowNow before tax");
  expect(item.copy.sentence).not.toMatch(/crêpe|pistachio|Nutella/i);
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  expect(item.caveats.some(c => c.code === "PRICE_UNKNOWN")).toBe(true);
});

it("respects exact menu thresholds and restores group ideas when the order fits", () => {
  const tip = (cap: number, group?: string) => dessert(cap, group)!.copy.sentence;
  expect(tip(428)).not.toMatch(/scoop|marshmallow|crêpe/i);
  expect(tip(429)).toMatch(/scoop/i);
  expect(tip(599)).toMatch(/marshmallow/i);
  expect(tip(1199, "family")).toMatch(/strawberry banana/i);
  expect(tip(1349)).toMatch(/Pistachio Lovers/);
  expect(tip(1598, "date")).not.toMatch(/Dubai/);
  expect(tip(1599, "date")).toMatch(/Share a Dubai/);
  expect(tip(2000, "family")).toMatch(/Vote/);
  expect(dessert(0)).toBeUndefined();
});

it.each(["20T21:00", "24T21:00", "25T21:00", "31T21:00"])("skips unreviewed, holiday and expired dates at %s", slot => {
  expect(dessert(500, "alone", slot)).toBeUndefined();
});
