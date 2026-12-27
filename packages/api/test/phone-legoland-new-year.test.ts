import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "LEGOLAND Discovery Center";

function family(day: string, { time = "14:10", minutes = 165, cap = 3000, company = "family", youngestAge = 7 } = {}) {
  const now = new Date(day + "T" + time + ":00-05:00");
  const result = search({
    areaId: "yonkers", origin: { lat: 40.963, lon: -73.856 }, travelMode: "walk",
    company, youngestAge, windowMinutes: minutes, categories: ["attraction"],
    backBy: new Date(+now + minutes * 60_000).toISOString(),
    budget: { kind: "max", maxCents: cap, currency: "USD" },
  }, now, [], policies, false);
  return RecommendationResponse.parse(result).items.find(item => item.kind === "venue" && item.name === name);
}

it.each(["2027-01-01", "2027-01-02", "2027-01-03"])("uses the attraction’s holiday hours and last admission on %s", (date) => {
  const item = family(date);
  expect(item).toMatchObject({
    name, status: "check_first", price: { kind: "paid", minCents: 2799 },
    timing: { closesAt: new Date(date + "T19:00:00-05:00").toISOString() },
  });
  expect(item?.copy.sentence).toContain("Last entry 90 min before close.");
  expect(item?.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("keeps the ordinary holiday workshop out of special, expired, over-budget or incompatible searches", () => {
  expect(family("2026-12-31")).toBeUndefined();
  expect(family("2027-01-04")).toBeUndefined();
  expect(family("2027-01-02", { cap: 2798 })).toBeUndefined();
  expect(family("2027-01-02", { time: "17:25" })).toBeUndefined();
  expect(family("2027-01-02", { minutes: 90 })).toBeUndefined();
  expect(family("2027-01-02", { company: "friends", youngestAge: 24 })).toBeUndefined();
});
