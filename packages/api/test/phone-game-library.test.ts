import { expect, it } from "vitest";
import { PlaceDetails, RecommendationResponse } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { stableId } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function library(company: string, at = "2027-01-03T14:00", maxCents = 1000) {
  const now = new Date(at + ":00-05:00");
  const read = (query: unknown) => RecommendationResponse.parse(search(query, now, [], policies, false));
  let response = read({
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.799 }, travelMode: "drive",
    categories: ["activity"], windowMinutes: 180, company, youngestAge: company === "family" ? 7 : 24,
    budget: { kind: "max", maxCents, currency: "USD" },
  });
  while (response.page.nextCursor && !response.items.some(item => item.name === "New Kawaii")) {
    response = read({ cursor: response.page.nextCursor });
  }
  return response.items.find(item => item.name === "New Kawaii");
}

it.each([
  ["alone", "solo game"], ["date", "two-player game"], ["friends", "social deduction"], ["family", "dexterity"],
])("offers a $10 game for %s without promising table space", (company, idea) => {
  const item = library(company);
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "paid", minCents: 1000, maxCents: 1000, per: "person" },
  });
  expect(item?.caveats.map(c => c.code)).toContain("ADMISSION_UNKNOWN");
  expect(item?.copy.sentence).toContain(idea);
  expect(item?.copy.sentence).toContain("914-279-0001");
});

it("respects the game pass cutoff, budget and review expiry", () => {
  // Sunday play ends at 5:30pm, half an hour before the store closes.
  expect(library("date")?.timing.closesAt).toBe("2027-01-03T22:30:00.000Z");
  expect(library("date", "2027-01-03T17:00")).toBeUndefined();
  expect(library("date", "2027-01-03T14:00", 999)).toBeUndefined();
  expect(library("date", "2027-01-18T14:00")).toBeUndefined();
});

it("shows Closed on the published holidays and keeps the surrounding game pass hours", async () => {
  const place = stableId("guide/new_kawaii_irvington");
  const request = () => new Request(`https://example.org/v1/places/${place}`);
  async function hours(at: string) {
    const serve = handler(policies, async () => [], () => new Date(at + ":00-05:00"));
    return PlaceDetails.parse(await (await serve(request())).json()).hoursNow;
  }

  for (const day of ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"]) {
    const at = day + "T14:00";
    expect(await hours(at)).toMatchObject({ state: "closed" });
    expect(library("date", at)).toBeUndefined();
  }
  for (const at of ["2026-12-26T14:00", "2027-01-02T14:00"]) {
    expect(await hours(at)).toMatchObject({ state: "open" });
    expect(library("family", at)?.status).toBe("check_first");
  }
});
