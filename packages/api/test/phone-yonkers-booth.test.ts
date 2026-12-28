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
  const at = new Date(`${slot}:00-05:00`);
  return RecommendationResponse.parse(search(plan, at, [], policies, false)).items.find(i => i.name === "Life4Cuts at H Mart Yonkers");
}

it("keeps a short art stop check-first even without a spending cap", () => {
  const item = booth("2026-12-26T15:00")!;
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 914-500-6550" },
  });
  expect(item.copy.sentence).toContain("silent movie");
  expect(item.copy.sentence).toContain("store hours");
  expect(item.caveats.some(c => c.code === "ADMISSION_UNKNOWN")).toBe(true);
});

it("offers a solo idea without claiming a price or treating it as free", () => {
  const item = booth("2026-12-30T18:30", "alone", { kind: "max", maxCents: 1000, currency: "USD" })!;
  expect(item.copy.sentence).toContain("flipbook");
  expect(item.caveats.some(c => c.code === "PRICE_UNKNOWN")).toBe(true);
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  expect(booth("2026-12-30T18:30", "alone", { kind: "free" })).toBeUndefined();
});

it("retains a short January photo idea with both price and operation to check", () => {
  const budget = { kind: "max", maxCents: 1000, currency: "USD" };
  const item = booth("2027-01-02T18:30", "alone", budget);
  expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
  expect(item?.copy.sentence).toContain("flipbook");
  expect(item?.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(item?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(booth("2027-01-10T18:30", "alone", budget)?.status).toBe("check_first");
  expect(booth("2027-01-02T18:30", "alone", { kind: "free" })).toBeUndefined();
});

it.each([
  "2026-12-24T15:00", "2026-12-25T15:00", "2026-12-26T21:55", "2026-12-31T15:00",
  "2027-01-01T15:00", "2027-01-02T21:55", "2027-01-11T15:00",
])("skips unverified or too-late visits at %s", slot => {
  expect(booth(slot)).toBeUndefined();
});

it("keeps a distant unconfirmed 15-minute photo stop behind longer family art outings, but still offers it on subsequent pages", () => {
  const at = new Date("2027-01-02T15:20:00-05:00");
  const first = search({
    areaId: "white_plains", origin: { lat: 41, lon: -73.752 }, travelMode: "drive",
    windowMinutes: 150, company: "family", youngestAge: 8, mood: "culture", categories: ["activity"],
    taste: [{ interest: "art", weight: 1 }], budget: { kind: "max", maxCents: 4500, currency: "USD" },
  }, at, [], policies, false);
  const name = "Life4Cuts at H Mart Yonkers";
  expect(first.items.some(item => item.name === "MADE – My Art + Design Experience")).toBe(true);
  expect(first.items.some(item => item.name === name)).toBe(false);
  let page = first;
  const remaining: string[] = [];
  while (page.page.nextCursor) {
    page = search({ cursor: page.page.nextCursor }, at, [], policies, false);
    remaining.push(...page.items.filter(item => item.name === name).map(item => item.status));
  }
  expect(remaining).toEqual(["check_first"]);
});
