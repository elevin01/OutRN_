import { expect, it } from "vitest";
import { PlaceDetails, RecommendationResponse } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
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
  expect(item?.copy.sentence).toContain("Holiday Workshop");
  expect(item?.copy.sentence).toContain("Last entry 90 min before close.");
  expect(item?.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("keeps the ordinary holiday workshop out of special, expired, over-budget or incompatible searches", () => {
  expect(family("2026-12-31")).toBeUndefined();
  expect(family("2027-01-11")).toBeUndefined();
  expect(family("2027-01-02", { cap: 2798 })).toBeUndefined();
  expect(family("2027-01-02", { time: "17:25" })).toBeUndefined();
  expect(family("2027-01-02", { minutes: 90 })).toBeUndefined();
  expect(family("2027-01-02", { company: "friends", youngestAge: 24 })).toBeUndefined();
});

async function ridgeHill(at: string, cap: number | "free" = 4500, youngestAge = 7, minutes = 180, onlyAttractions = false) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify({
      areaId: "yonkers", origin: { lat: 40.96821, lon: -73.85710 }, travelMode: "walk",
      company: "family", youngestAge, taste: [{ interest: "museums", weight: 1 }],
      ...(onlyAttractions && { categories: ["attraction"] }),
      budget: cap === "free" ? { kind: "free" } : { kind: "max", maxCents: cap, currency: "USD" },
      windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000).toISOString(),
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items.find(item => item.name === name);
}

it.each([["2027-01-04", "17:00"], ["2027-01-09", "19:00"]])("offers the regular LEGO build on %s with the published attraction hours", async (day, close) => {
  const item = await ridgeHill(day + "T12:00");
  expect(item).toMatchObject({
    name, status: "check_first", callToAction: "book", event: null,
    price: { kind: "paid", minCents: null, maxCents: null },
    timing: { closesAt: new Date(day + "T" + close + ":00-05:00").toISOString() },
  });
  expect(item?.copy.sentence).toContain("Build a LEGO race car");
  expect(item?.copy.sentence).toContain("Check timed ticket prices and availability");
  expect(item?.copy.sentence).not.toContain("Holiday Workshop");
  expect(item?.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(item?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(item?.placeId).toBe(family("2027-01-03")?.placeId);
  const serve = handler(policies, async () => [], () => new Date(day + "T12:00:00-05:00"));
  const detail = await serve(new Request("https://example.test/v1/places/" + item?.placeId));
  expect(detail.status).toBe(200);
  expect(PlaceDetails.parse(await detail.json()).price).toMatchObject({ kind: "paid", minCents: null, maxCents: null });
});

it.each([["2027-01-04", 2499], ["2027-01-09", 2799], ["2027-01-10", 2799]])("uses the date-specific advance floor on %s without promising a ticket at that price", async (day, floor) => {
  const at = day + "T12:00";
  const possible = await ridgeHill(at, floor, 7, 180, true);
  expect(possible).toMatchObject({ status: "check_first", price: { minCents: null, maxCents: null } });
  expect(possible?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(await ridgeHill(at, floor - 1, 7, 180, true)).toBeUndefined();
  expect(await ridgeHill(at, "free", 7, 180, true)).toBeUndefined();
});

it("keeps the dated family activity out when arrival, return, party or expiry make it unsuitable", async () => {
  expect(await ridgeHill("2027-01-04T15:30", 4500, 7, 180, true)).toBeUndefined();
  expect(await ridgeHill("2027-01-04T12:00", 4500, 7, 90, true)).toBeUndefined();
  expect(await ridgeHill("2027-01-04T12:00", 4500, 18, 180, true)).toBeUndefined();
  expect(await ridgeHill("2027-01-11T12:00", 4500, 7, 180, true)).toBeUndefined();
});
