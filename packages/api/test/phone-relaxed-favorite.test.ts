import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function afternoon(areaId: string, origin: { lat: number; lon: number }, company: string, maxCents: number) {
  return RecommendationResponse.parse(search({
    areaId, origin, company, youngestAge: 24, travelMode: "drive", windowMinutes: 60,
    mood: "relaxed", taste: [{ interest: "cafes", weight: 0.8 }],
    budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date("2026-12-22T14:30:00-05:00"), [], policies, false)).items;
}

it("pairs a Ready option with a nearby café or dessert pick without claiming a known price", () => {
  const date = afternoon("bronxville", { lat: 40.941, lon: -73.835 }, "date", 1500);
  const waterfront = { lat: 40.9347, lon: -73.8999 };
  const solo = afternoon("yonkers", waterfront, "alone", 1000);
  expect(afternoon("yonkers", waterfront, "alone", 500)[1]?.status).toBe("ready");
  expect(date[1]?.name).toBe("Gelateria Sorella");
  expect(solo[1]).toMatchObject({ name: "Lost Borough Ice Cream", actions: { phone: "+1 914-810-4604" } });
  for (const items of [date, solo]) {
    expect(items[0]?.status).toBe("ready");
    expect(items[1]).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
    expect(items[1]?.caveats.map(c => c.code)).toEqual(["PRICE_UNKNOWN"]);
    expect(items[1]?.reasons.map(r => r.code)).toEqual(expect.arrayContaining(["TASTE_MATCH", "OUTING_IDEA"]));
    expect(items[2]?.status).toBe("ready");
  }
});
