import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const hall = "Hard Luck Pool Hall";

async function picks(slot: string, windowMinutes = 75, company = "date", free = false) {
  const now = new Date(`${slot}:00-05:00`);
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.org/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "white_plains", origin: { lat: 41.0322, lon: -73.764 }, travelMode: "walk",
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      company, youngestAge: 25, taste: [{ interest: "games", weight: 1 }],
      budget: free ? { kind: "free" } : { kind: "max", maxCents: 2000, currency: "USD" },
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("restores January games near downtown White Plains with a price and door check", async () => {
  const date = (await picks("2027-01-03T18:20"))[0]!;
  expect(date).toMatchObject({
    name: hall, status: "check_first", price: { kind: "unknown" },
    timing: { usefulMinutes: 55, closesAt: "2027-01-04T06:00:00.000Z" },
    actions: { phone: "+1 914-607-2200" },
  });
  expect(date.copy.sentence).toContain("bank shot");
  expect(date.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(date.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect((await picks("2027-01-02T18:10", 90, "friends")).find(i => i.name === hall)?.copy.sentence).toContain("calling shots");
});

it("withholds unposted holiday hours, short visits and expired guide claims", async () => {
  for (const slot of ["2026-12-31T19:10", "2027-01-01T19:10", "2027-01-02T00:30", "2027-01-11T19:10"]) {
    expect((await picks(slot)).some(i => i.name === hall), slot).toBe(false);
  }
  expect((await picks("2027-01-03T18:20", 40)).some(i => i.name === hall)).toBe(false);
  expect((await picks("2027-01-03T18:20", 75, "date", true)).some(i => i.name === hall)).toBe(false);
});
