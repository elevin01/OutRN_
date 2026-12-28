import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Katz's Delicatessen";

function dinner(at: string, maxCents = 2500, company = "date", backBy?: string) {
  return search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
    company, mood: "food", windowMinutes: 120, taste: [{ interest: "food", weight: 1 }],
    ...(backBy && { backBy }),
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(at + "-05:00"), [], policies, false).items;
}

it("restores a specific January 2 dinner and keeps the line and bill uncertain", () => {
  const katz = dinner("2027-01-02T19:30").find(item => item.name === name);
  expect(katz).toMatchObject({
    name, status: "check_first", price: { kind: "unknown" },
    actions: { phone: "+1 212-254-2246", websiteUrl: "https://katzsdelicatessen.com/store-menu" },
    timing: { visit: { style: "dine_in" } },
  });
  expect(katz?.copy.sentence).toContain("$18.90 per person before tax");
  expect(katz?.copy.sentence).toContain("Skip it if you can’t get a table by");
  expect(katz?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(dinner("2027-01-02T20:30", 1200, "alone").find(item => item.name === name)?.copy.sentence)
    .toContain("matzo ball soup for $10.95 before tax");
});

it("respects the holiday overnight gap, firm return, free filter and guide expiry", () => {
  for (const at of ["2026-12-31T19:30", "2027-01-01T19:30", "2027-01-02T01:45", "2027-01-11T19:30"]) {
    expect(dinner(at).some(item => item.name === name), at).toBe(false);
  }
  expect(dinner("2027-01-02T19:30", 0).some(item => item.name === name)).toBe(false);
  expect(dinner("2027-01-02T19:30", 2500, "date", "2027-01-02T20:20:00-05:00")
    .some(item => item.name === name)).toBe(false);
  expect(dinner("2027-01-02T23:45", 2500, "friends").some(item => item.name === name)).toBe(true);
});
