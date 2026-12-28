import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Nom Wah Tea Parlor";

async function picks(at: string, maxCents: number, company: RecommendationRequest["company"] = "alone") {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = 95;
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7146, lon: -73.9975 }, travelMode: "walk",
    company, youngestAge: 24, mood: "food", taste: [{ interest: "food", weight: 1 }],
    budget: maxCents ? { kind: "max", currency: "USD", maxCents } : { kind: "free" },
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("keeps a specific January dim sum stop with price and walk-in caveats", async () => {
  const at = "2027-01-04T15:00";
  const item = (await picks(at, 1000)).find(i => i.name === name);
  expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" },
    timing: { closesAt: "2027-01-05T02:00:00.000Z" },
    actions: { phone: "+1 212-962-6047" } });
  expect(item?.copy.sentence).toContain("$6.35 pork soup dumplings before tax and tip");
  expect(item?.copy.sentence).toContain("Call about the wait");
  expect(item?.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  const pair = (await picks(at, 2000, "date")).find(i => i.name === name);
  expect(pair?.copy.sentence).toContain("$18.70 total");
  expect(pair?.copy.sentence).toContain("Pairs walk in");
});

it("keeps the snack quote out below its price and respects closing, strict free and review expiry", async () => {
  const low = (await picks("2027-01-04T15:00", 634)).find(i => i.name === name);
  expect(low?.copy.sentence ?? "").not.toContain("$6.35");
  for (const [at, budget] of [["2027-01-04T15:00", 0], ["2027-01-08T20:35", 2000],
    ["2027-01-11T15:00", 2000]] as const) {
    expect((await picks(at, budget)).some(i => i.name === name), at).toBe(false);
  }
});
