import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function coffee(start: string, company = "alone", budget: "free" | "max" | "any" = "any") {
  const now = new Date(start + ":00-05:00");
  const response = search({
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, windowMinutes: 90,
    company, youngestAge: 23, travelMode: "walk", categories: ["cafe"],
    budget: budget === "max" ? { kind: "max", maxCents: 1000, currency: "USD" } : { kind: budget },
  }, now, [], policies, false);
  return RecommendationResponse.parse(response).items;
}

it("distinguishes a weekday station breakfast from the evening bar and Sunday options", () => {
  const morning = coffee("2026-12-21T06:05");
  const station = morning.find(i => i.name === "BXVL Coffeehouse")!;
  expect(station.timing.closesAt).toBe("2026-12-21T19:00:00.000Z");
  expect(station.copy.sentence).toContain("benches");
  expect(station.copy.sentence).not.toMatch(/cocktails|tapas/i);
  expect(coffee("2026-12-21T14:05").some(i => i.name === station.name)).toBe(false);
  expect(coffee("2026-12-27T08:15").map(i => i.name)).toEqual(["Slave To the Grind"]);
});

it("keeps the smaller shop schedule, unknown prices and holiday gaps", () => {
  const date = coffee("2026-12-28T08:15", "date", "max");
  expect(date).toHaveLength(2);
  expect(date.find(i => i.name === "BXVL Coffeehouse")!.copy.sentence).toContain("matcha");
  expect(date.find(i => i.name === "Slave To the Grind")!.timing.closesAt).toBe("2026-12-29T00:00:00.000Z");
  for (const item of date) {
    expect(item.status).toBe("check_first");
    expect(item.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  }
  expect(coffee("2026-12-28T08:15", "alone", "free")).toEqual([]);
  for (const day of ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01", "2027-01-11"])
    expect(coffee(day + "T09:00")).toEqual([]);
});
