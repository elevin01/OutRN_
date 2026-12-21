import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const pizza = "Mario's Pizza & Restaurant";
const poke = "Pokémoto";

function downtown(maxCents: number, slot = "21T17:30", company = "alone") {
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, company, youngestAge: company === "family" ? 8 : 23,
    mood: "food", taste: [{ interest: "food", weight: 1 }], windowMinutes: 75,
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(`2026-12-${slot}:00-05:00`), [], policies, false)).items;
}

it.each([
  [500, "Spam musubi", "$3.99", "$4 before tax"],
  [1000, "saimin", "$6.99", "$8.50 before tax"],
  [1700, "regular poké bowl", "$16.99", "$8.50 before tax"],
] as const)("keeps dessert and gives two specific savory choices at %i cents", (cap, dish, price, slices) => {
  const page = downtown(cap).slice(0, 3);
  expect(page.some(i => i.name === "T-swirl Crêpe")).toBe(true);
  const main = page.find(i => i.name === poke)!;
  const mamaroneck = page.find(i => i.name === pizza)!;
  expect(main.copy.sentence).toContain(dish);
  expect(main.copy.sentence).toContain(price + " on Uber Eats before tax");
  expect(main.copy.sentence).toContain("counter price");
  expect(mamaroneck.copy.sentence).toContain(slices);
  for (const item of [main, mamaroneck]) {
    expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
    expect(item.caveats.some(c => c.code === "PRICE_UNKNOWN")).toBe(true);
    expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  }
});

it("changes the suggestion for kids or a date and hides over-cap orders", () => {
  expect(downtown(1500, "26T17:30", "family").find(i => i.name === pizza)!.copy.sentence).toContain("kids vote");
  expect(downtown(2000, "27T12:30", "date").find(i => i.name === poke)!.copy.sentence).toContain("poké burrito");
  expect(downtown(398).filter(i => [pizza, poke].includes(i.name)).map(i => i.copy.sentence).join(" ")).not.toContain("$");
  expect(downtown(0).some(i => [pizza, poke].includes(i.name))).toBe(false);
});

it("avoids the disputed last hour at 240 Main while pizza is still an option", () => {
  const late = downtown(1000, "21T20:45").map(i => i.name);
  expect(late).not.toContain(poke);
  expect(late).toContain(pizza);
});

it.each(["24T17:30", "25T17:30", "30T22:50", "31T17:30"])("drops both on holidays, near close or after expiry at %s", slot => {
  expect(downtown(1500, slot).some(i => [pizza, poke].includes(i.name))).toBe(false);
});
