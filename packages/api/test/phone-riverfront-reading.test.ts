import { expect, it } from "vitest";
import { PlaceDetails, RecommendationResponse } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { stableId } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const place = stableId("guide/yonkers_riverfront_library");
const local = (at: string) => new Date(at + ":00-05:00");

function reading(at: string, company: "family" | "alone" = "family") {
  const result = search({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, travelMode: "walk",
    categories: ["library"], company, youngestAge: company === "family" ? 8 : 24,
    windowMinutes: 60, budget: { kind: "free" },
  }, local(at), [], policies, false);
  return RecommendationResponse.parse(result).items.find(item => item.placeId === place);
}

async function hours(at: string) {
  const serve = handler(policies, async () => [], () => local(at));
  const response = await serve(new Request(`https://example.org/v1/places/${place}`));
  return PlaceDetails.parse(await response.json()).hoursNow;
}

it("keeps a free downtown reading spot for families and solo visitors in early January", () => {
  const family = reading("2027-01-02T10:25");
  expect(family).toMatchObject({ status: "ready", price: { kind: "free" } });
  expect(family?.copy.sentence).toContain("Children’s Room");
  const alone = reading("2027-01-10T12:25", "alone");
  expect(alone).toMatchObject({ status: "ready", price: { kind: "free" } });
  expect(alone?.copy.sentence).toContain("Palisades");
  expect(reading("2027-01-11T12:25")).toBeUndefined();
});

it("uses the shorter holiday hours and leaves disputed morning hours unknown", async () => {
  expect(await hours("2026-12-24T11:25")).toMatchObject({ state: "open", closesAt: "2026-12-24T17:00:00.000Z" });
  expect(await hours("2026-12-31T16:10")).toMatchObject({ state: "open", closesAt: "2026-12-31T22:00:00.000Z" });
  expect(await hours("2027-01-01T13:00")).toMatchObject({ state: "closed" });
  expect(reading("2027-01-01T13:00")).toBeUndefined();
  expect(await hours("2027-01-02T09:20")).toMatchObject({ state: "unknown" });
  expect(await hours("2027-01-07T09:20")).toMatchObject({ state: "unknown" });
  expect(reading("2027-01-02T09:10")).toBeUndefined();
});
