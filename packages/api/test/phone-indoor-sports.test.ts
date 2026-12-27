import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const ping = "PingPod Lower East Side";
const golf = "Block Golf East Village";
function active(company: string, youngestAge: number, maxCents = 3000, at = "2026-12-21T19:25:00") {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, mood: "active", windowMinutes: 180, company, youngestAge,
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(at + "-05:00"), [], policies, false)).items.filter(i => i.name === ping || i.name === golf);
}

it("offers two different indoor activities without claiming a slot or a per-person rate", () => {
  const picks = active("friends", 19);
  expect(picks.map(i => i.name).sort()).toEqual([golf, ping]);
  for (const i of picks) {
    expect(i.status).toBe("check_first");
    expect(i.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
    expect(i.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  }
  expect(picks.find(i => i.name === ping)?.timing.visit.typicalMinutes).toBe(30);
  expect(active("friends", 19, 0)).toEqual([]);
});

it("requires an adult to book without treating supervised guests as adult-only", () => {
  expect(active("alone", 17)).toEqual([]);
  const teens = active("friends", 16);
  expect(teens).toHaveLength(2);
  for (const item of teens) expect(item.caveats.find(c => c.code === "ADULT_BOOKER_REQUIRED")?.text).toContain("book and attend");
  const family = active("family", 9);
  expect(family).toHaveLength(2);
  for (const item of family) expect(item.caveats.map(c => c.code)).toContain("ADULT_BOOKER_REQUIRED");
  expect(family.find(i => i.name === ping)?.copy.sentence).toContain("supervisor over 18");
  expect(active("alone", 18, 3500).flatMap(i => i.caveats.map(c => c.code))).not.toContain("ADULT_BOOKER_REQUIRED");
});

it("rules out a bay below the hourly floor and keeps both solo and split starting rates uncertain", () => {
  const bay = (company: string, cents: number) => active(company, 19, cents).find(i => i.name === golf);
  expect(bay("alone", 3499)).toBeUndefined();
  expect(bay("date", 1749)).toBeUndefined();
  expect(bay("alone", 3500)?.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(bay("date", 1750)?.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
});

it("rules out PingPod below the solo half-hour floor without quoting a specific slot", () => {
  const now = new Date("2026-12-29T20:10:00-05:00");
  const table = (maxCents: number, company: "alone" | "date" = "alone") => search({
    areaId: "les", origin: { lat: 40.719, lon: -73.986 }, travelMode: "walk",
    mood: "active", company, youngestAge: 27, windowMinutes: 75,
    backBy: new Date(+now + 75 * 60_000).toISOString(),
    budget: { kind: "max", maxCents, currency: "USD" },
  }, now, [], policies, false).items.find(item => item.name === ping);
  expect(table(500)).toBeUndefined();
  expect(table(749)).toBeUndefined();
  const possible = table(750)!;
  expect(possible).toMatchObject({ status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
  expect(possible.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(possible.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(table(500, "date")?.status).toBe("check_first");
});

it("respects the shared table's 3am close, unknown holidays and guide expiry", () => {
  const names = (at: string) => active("friends", 19, 3000, at).map(i => i.name);
  expect(names("2026-12-20T00:15:00")).toContain(ping);
  expect(names("2026-12-20T02:45:00")).toEqual([golf]);
  expect(names("2026-12-25T19:25:00")).toEqual([]);
  expect(names("2026-12-26T00:30:00")).not.toContain(ping);
  expect(names("2027-01-11T19:25:00")).toEqual([]);
});
