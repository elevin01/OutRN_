import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const museum = "Westchester Children's Museum";

function results(date: string, time = "13:15", maxCents = 2000, company = "family", youngestAge = 6) {
  const now = new Date(`${date}T${time}:00-05:00`);
  const read = (request: unknown) => RecommendationResponse.parse(search(request, now, [], policies, false));
  let page = read({
    areaId: "white_plains", origin: { lat: 41.019, lon: -73.747 }, travelMode: "drive",
    company, youngestAge, windowMinutes: 150, mood: "culture",
    taste: [{ interest: "museums", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" },
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  return items;
}

it("finds a January roller-coaster project for a family within the posted price", () => {
  const visit = results("2027-01-02").find(item => item.name === museum);
  expect(visit).toMatchObject({
    status: "check_first",
    price: { kind: "paid", minCents: 1600, maxCents: 1600 },
    timing: { closesAt: "2027-01-02T22:30:00.000Z" },
  });
  expect(visit?.copy.sentence).toContain("Build a roller coaster in the Physics Lab.");
  expect(visit?.copy.sentence).toContain("Adults and kids enter together.");
  expect(visit?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(results("2027-01-10").some(item => item.name === museum)).toBe(true);
});

it("withholds regular admission on holiday gaps, Tuesdays, and when price or entry does not fit", () => {
  for (const date of ["2026-12-31", "2027-01-01", "2027-01-05", "2027-01-11"]) {
    expect(results(date).some(item => item.name === museum), date).toBe(false);
  }
  expect(results("2027-01-02", "13:15", 1500).some(item => item.name === museum)).toBe(false);
  expect(results("2027-01-02", "13:15", 2000, "date", 23).some(item => item.name === museum)).toBe(false);
  expect(results("2027-01-02", "16:55").some(item => item.name === museum)).toBe(false);
});
