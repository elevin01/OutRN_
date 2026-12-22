import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function booth(slot: string, company = "friends", budget: unknown = { kind: "any" }) {
  const plan = {
    areaId: "yonkers", origin: { lat: 40.958, lon: -73.843 }, travelMode: "walk",
    mood: "culture", taste: [{ interest: "art", weight: 1 }], company, youngestAge: 24, windowMinutes: 60, budget,
  };
  const at = new Date(`2026-12-${slot}:00-05:00`);
  return RecommendationResponse.parse(search(plan, at, [], policies, false)).items.find(i => i.name === "Life4Cuts at H Mart Yonkers");
}

it("keeps a short art stop check-first even without a spending cap", () => {
  const item = booth("26T15:00")!;
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 914-500-6550" },
  });
  expect(item.copy.sentence).toContain("silent movie");
  expect(item.copy.sentence).toContain("store hours");
  expect(item.caveats.some(c => c.code === "ADMISSION_UNKNOWN")).toBe(true);
});

it("offers a solo idea without claiming a price or treating it as free", () => {
  const item = booth("30T18:30", "alone", { kind: "max", maxCents: 1000, currency: "USD" })!;
  expect(item.copy.sentence).toContain("flipbook");
  expect(item.caveats.some(c => c.code === "PRICE_UNKNOWN")).toBe(true);
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  expect(booth("30T18:30", "alone", { kind: "free" })).toBeUndefined();
});

it.each(["24T15:00", "25T15:00", "26T21:55", "31T15:00"])("skips unverified or too-late visits at %s", slot => {
  expect(booth(slot)).toBeUndefined();
});
