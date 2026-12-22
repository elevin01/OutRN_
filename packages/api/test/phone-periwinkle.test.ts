import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function browse(slot: string, company = "alone", free = false) {
  const request = {
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, travelMode: "walk",
    mood: "relaxed", taste: [{ interest: "books", weight: 1 }], windowMinutes: 45,
    company, youngestAge: company === "family" ? 7 : 24,
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1000, currency: "USD" },
  };
  const at = new Date(`2026-12-${slot}:00-05:00`);
  const page = RecommendationResponse.parse(search(request, at, [], policies, false));
  return page.items.find(item => item.name === "Periwinkle Books");
}

it.each([
  ["26T11:00", "alone", "art book"],
  ["27T12:15", "family", "kids pick a color"],
  ["30T16:30", "date", "hang on the wall"],
])("offers a short browse near the station at %s for %s", (slot, company, idea) => {
  const item = browse(slot, company)!;
  expect(item).toMatchObject({
    actions: { phone: "+1 914-215-5115" }, price: { kind: "unknown" }, status: "check_first",
    timing: { travel: { mode: "walk" }, visit: { typicalMinutes: 20 } },
  });
  expect(item.copy.sentence).toContain(idea);
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
});

it.each(["24T13:00", "25T13:00", "27T10:00", "27T16:55", "28T13:00", "31T13:00"])(
  "skips unverified, closed or too-late bookshop visits at %s", slot => {
    expect(browse(slot)).toBeUndefined();
  },
);

it("keeps an unpriced bookshop out of free-only results", () => {
  expect(browse("26T11:00", "alone", true)).toBeUndefined();
});
