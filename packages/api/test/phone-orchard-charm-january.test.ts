import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Brooklyn Charm";

async function picks(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = overrides.windowMinutes ?? 100;
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7205, lon: -73.989 }, travelMode: "walk",
    company: "date", youngestAge: 24, taste: [{ interest: "art", weight: 1 }],
    categories: ["activity"], budget: { kind: "max", currency: "USD", maxCents: 3500 },
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(), ...overrides,
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("keeps a specific Orchard Street outing in January without promising a price or same-day assembly", async () => {
  const item = (await picks("2027-01-04T14:00")).find(i => i.name === name);
  expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" },
    timing: { closesAt: "2027-01-05T00:00:00.000Z" },
    actions: { phone: "+1 917-230-0643" } });
  expect(item?.copy.sentence).toContain("pick a charm that reminds you of each other");
  expect(item?.copy.sentence).toContain("full bracelet price and pickup time");
  expect(item?.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  const solo = (await picks("2027-01-10T15:10", { company: "alone" })).find(i => i.name === name);
  expect(solo?.copy.sentence).toContain("pick a charm that captures your day");
});

it("omits the unconfirmed Friday, holiday dates, short visits and searches past the new cutoff", async () => {
  for (const at of ["2026-12-31T14:00", "2027-01-01T14:00", "2027-01-08T14:00",
    "2027-01-09T18:03", "2027-01-11T14:00"]) {
    expect((await picks(at)).some(i => i.name === name), at).toBe(false);
  }
  expect((await picks("2027-01-04T14:00", { budget: { kind: "free" } })).some(i => i.name === name)).toBe(false);
});
