import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Ramen Ishida";

function dinner(at: string, maxCents = 2500, company = "date") {
  return search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
    company, mood: "food", windowMinutes: 120, taste: [{ interest: "food", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(at + "-05:00"), [], policies, false).items;
}

it("restores a nearby January ramen date with two currently priced bowls", () => {
  const [first] = dinner("2027-01-04T19:30");
  expect(first).toMatchObject({
    name, status: "check_first", price: { kind: "unknown" },
    timing: { closesAt: "2027-01-05T02:30:00.000Z" },
    actions: { phone: "+1 646-590-3276", websiteUrl: "https://www.ramenishida.com/" },
  });
  expect(first?.copy.sentence).toContain("chicken-broth and vegan shōyu bowls");
  expect(first?.copy.sentence).toContain("$19 each before tax and tip");
  expect(first?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(dinner("2026-12-28T19:30", 1800, "alone").find(item => item.name === name)?.copy.sentence)
    .toContain("$15 before tax and tip");
});

it("honors unverified holiday hours, too-late arrival, free budgets and guide expiry", () => {
  for (const at of ["2026-12-31T19:30", "2027-01-01T19:30", "2027-01-02T19:30", "2027-01-04T20:58", "2027-01-11T19:30"]) {
    expect(dinner(at).some(item => item.name === name), at).toBe(false);
  }
  expect(dinner("2027-01-04T19:30", 0).some(item => item.name === name)).toBe(false);
});
