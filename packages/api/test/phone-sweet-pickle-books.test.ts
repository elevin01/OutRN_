import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Sweet Pickle Books";

async function orchard(at: string, windowMinutes = 85, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.org/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "les", origin: { lat: 40.7168, lon: -73.9911 }, travelMode: "walk",
      company: "date", youngestAge: 26, mood: "relaxed", taste: [{ interest: "books", weight: 1 }],
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      budget: { kind: "max", maxCents: 2500, currency: "USD" }, ...overrides,
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("keeps Sweet Pickle Books in the first three for book lovers with the purchase price unknown", async () => {
  const saturday = await orchard("2027-01-02T16:15", 115);
  const pick = saturday.slice(0, 3).find(item => item.name === name);
  expect(pick).toMatchObject({
    status: "check_first", price: { kind: "unknown" },
    timing: { closesAt: "2027-01-03T02:00:00.000Z" },
    actions: { websiteUrl: "https://www.sweetpicklebooks.com/about/" },
  });
  expect(pick?.copy.sentence).toContain("pick a used book for each other");
  expect(pick?.copy.sentence).toContain("donations for pickles are Tue–Wed only");
  expect(pick?.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");

  const [solo] = await orchard("2027-01-04T19:40", 85, {
    company: "alone", categories: ["bookshop"],
  });
  expect(solo?.copy.sentence).toContain("handwritten dedication");
});

it("honors Sunday closing, firm returns, the New Year gap and the renewal cutoff", async () => {
  const browse: Partial<RecommendationRequest> = { categories: ["bookshop"] };
  const hasShop = async (at: string, minutes = 85, overrides = browse) =>
    (await orchard(at, minutes, overrides)).some(item => item.name === name);

  const [sunday] = await orchard("2027-01-10T18:30", 85, browse);
  expect(sunday).toMatchObject({ name, timing: { closesAt: "2027-01-11T01:00:00.000Z" } });
  expect(await hasShop("2027-01-02T20:05")).toBe(true);
  for (const at of ["2026-12-31T14:10", "2027-01-01T14:10", "2027-01-03T20:05", "2027-01-11T13:40"]) {
    expect(await hasShop(at)).toBe(false);
  }
  expect(await hasShop("2027-01-02T13:30", 32)).toBe(false);
  expect(await hasShop("2027-01-02T13:30", 85, { ...browse, budget: { kind: "free" } })).toBe(false);
});
