import { expect, it } from "vitest";
import { PlaceDetails, RecommendationResponse } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { stableId } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "LEGO Store at The Westchester";
const place = stableId("guide/lego_westchester");
const local = (at: string) => new Date(at + ":00-05:00");

function minifigure(at: string, free = false) {
  const result = search({
    areaId: "white_plains", origin: { lat: 41.032, lon: -73.760 }, travelMode: "walk",
    categories: ["activity"], company: "family", youngestAge: 8, windowMinutes: 45,
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
    taste: [{ interest: "art", weight: 1 }],
  }, local(at), [], policies, false);
  return RecommendationResponse.parse(result).items.find(item => item.name === name);
}

async function hours(at: string) {
  const serve = handler(policies, async () => [], () => local(at));
  const response = await serve(new Request(`https://example.org/v1/places/${place}`));
  return PlaceDetails.parse(await response.json()).hoursNow;
}

it("uses the confirmed Sunday holiday window and checks the conflicting regular opening", async () => {
  expect(await hours("2026-12-27T11:10")).toMatchObject({ state: "open" });
  expect(minifigure("2026-12-27T11:10")?.status).toBe("check_first");
  expect(await hours("2027-01-03T11:10")).toMatchObject({ state: "unknown" });
  expect(minifigure("2027-01-03T11:10")).toBeUndefined();
  expect(await hours("2027-01-03T12:10")).toMatchObject({ state: "open" });
});

it("keeps building a minifigure after the holidays without inventing a price", async () => {
  const item = minifigure("2027-01-10T12:10");
  expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
  expect(item?.copy.sentence).toContain("minifigure tower");
  expect(minifigure("2027-01-10T12:10", true)).toBeUndefined();
  expect(minifigure("2027-01-11T12:10")).toBeUndefined();
  expect(await hours("2026-12-25T14:00")).toMatchObject({ state: "closed" });
  expect(await hours("2026-12-31T16:00")).toMatchObject({ closesAt: "2026-12-31T23:00:00.000Z" });
});
