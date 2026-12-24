import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Nom Wah Tea Parlor";
const christmasDinner = "2026-12-25T18:30";

function food(at: string, company: RecommendationRequest["company"], cap: number) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
    company, youngestAge: company === "family" ? 8 : 23, mood: "food", windowMinutes: 160,
    categories: ["restaurant", "market"], taste: [{ interest: "food", weight: 1 }],
    budget: cap ? { kind: "max", maxCents: cap, currency: "USD" } : { kind: "free" },
  }, new Date(at + ":00-05:00"), [], policies, false)).items;
}

it("finds a specific Christmas dinner for a pair without claiming a table or a bill", () => {
  const first = food(christmasDinner, "date", 3000)[0];
  expect(first).toMatchObject({
    name, status: "check_first", price: { kind: "unknown" },
    timing: { closesAt: "2026-12-26T02:00:00.000Z" },
    actions: { phone: "+1 212-962-6047", websiteUrl: "https://www.nomwah.com/chinatown" },
  });
  expect(first?.copy.sentence).toContain("$18.70 pre-tax/tip. Pairs walk in. Cash/AmEx. Check wait.");
  expect(first?.caveats.map(({ code }) => code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(first?.reasons.map(({ code }) => code)).not.toContain("FITS_BUDGET");
});

it("offers different orders to a family and a budget-conscious solo diner", () => {
  expect(food(christmasDinner, "family", 1800)[0]?.copy.sentence).toContain("Share egg-fried rice and scallion pancakes");
  expect(food(christmasDinner, "alone", 1000)[0]?.copy.sentence).toContain("For a snack, try $6.35 pork soup dumplings");
  expect(food(christmasDinner, "alone", 600)[0]?.copy.sentence).not.toContain("$6.35");
});

it("omits the dinner from free, too-late and expired guide searches", () => {
  for (const [at, cap] of [[christmasDinner, 0], ["2026-12-25T20:30", 3000], ["2027-01-04T18:30", 3000]] as const) {
    expect(food(at, "date", cap).map((item) => item.name)).not.toContain(name);
  }
});
