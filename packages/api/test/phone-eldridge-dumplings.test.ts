import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Vanessa's Dumpling House";

function fromEssex(slot: string, maxCents = 1000) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, company: "alone", youngestAge: 23,
    mood: "food", taste: [{ interest: "food", weight: 1 }], windowMinutes: 75,
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(`2026-12-${slot}:00-05:00`), [], policies, false)).items;
}

it.each(["21T17:30", "27T11:30", "30T17:30"])("shows a short Eldridge counter stop at %s without promising the delivery price", slot => {
  const item = fromEssex(slot).slice(0, 3).find(i => i.name === name)!;
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 212-625-8008" },
    timing: { travel: { mode: "walk" }, visit: { style: "counter", isEstimate: true } },
  });
  expect(item.copy.sentence).toContain("eight chive and pork dumplings ($6.50 on Uber Eats before tax)");
  expect(item.copy.sentence).toContain("check the line and counter price");
  expect(item.caveats.some(c => c.code === "PRICE_UNKNOWN")).toBe(true);
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
});

it("drops the specific order below its quoted amount and never counts the stop as free", () => {
  expect(fromEssex("27T11:30", 649).find(i => i.name === name)!.copy.sentence).not.toMatch(/dumplings|\$6\.50/i);
  expect(fromEssex("27T11:30", 0).some(i => i.name === name)).toBe(false);
});

it.each(["21T20:45", "24T17:30", "25T17:30", "31T17:30"])("omits a too-late, holiday or expired stop at %s", slot => {
  expect(fromEssex(slot).some(i => i.name === name)).toBe(false);
});
