import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Cestra’s Pizza 4";
const cap = (maxCents: number) => ({ kind: "max", maxCents, currency: "USD" }) as const;

async function food(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const windowMinutes = overrides.windowMinutes ?? 50;
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "new_rochelle", origin: { lat: 40.9097454, lon: -73.782515 }, travelMode: "walk",
      company: "alone", youngestAge: 25, mood: "food", taste: [{ interest: "food", weight: 1 }],
      budget: cap(650), windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      ...overrides,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("offers one quick New Rochelle slice stop for a solo walk or with kids", async () => {
  const solo = await food("2027-01-04T12:05");
  const pick = solo.slice(0, 3).find(item => item.name === name);
  expect(solo.filter(item => item.name === name)).toHaveLength(1);
  expect(pick).toMatchObject({
    status: "check_first", price: { kind: "unknown" },
    actions: { phone: "+1 914-636-0800" },
    timing: { travel: { mode: "walk" }, visit: { style: "counter", isEstimate: true } },
  });
  expect(pick?.copy.sentence).toContain("cheese slice ($3.69 before tax on the menu)");
  expect(pick?.copy.sentence).toContain("check counter price and wait");
  expect(pick?.reasons.some(reason => reason.code === "FITS_BUDGET")).toBe(false);
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("PRICE_UNKNOWN");
  const family = await food("2027-01-09T12:20", {
    company: "family", youngestAge: 7, cuisines: ["pizza"], budget: cap(800),
  });
  expect(family.slice(0, 3).find(item => item.name === name)?.copy.sentence).toContain("Let the kids pick a cheese slice");
});

it("omits unsupported dates and short visits, and keeps the menu quote out of tighter budgets", async () => {
  for (const at of ["2026-12-31T12:05", "2027-01-01T12:05", "2027-01-03T10:55", "2027-01-04T20:50", "2027-01-11T12:05"]) {
    expect((await food(at)).some(item => item.name === name), at).toBe(false);
  }
  expect((await food("2027-01-10T12:05")).some(item => item.name === name)).toBe(true);
  const at = "2027-01-04T12:05";
  for (const options of [{ budget: { kind: "free" } }, { windowMinutes: 30 }, { eventsOnly: true }] as const) {
    expect((await food(at, options)).some(item => item.name === name)).toBe(false);
  }
  const tightFamily = (await food(at, { company: "family", youngestAge: 7, budget: cap(368) })).find(item => item.name === name);
  expect(tightFamily?.copy.sentence).toContain("chocolate chip cookie ($2.50 before tax on the menu)");
  expect(tightFamily?.copy.sentence).not.toContain("$3.69");
  const belowQuote = (await food(at, { budget: cap(249) })).find(item => item.name === name);
  expect(belowQuote?.copy.sentence ?? "").not.toMatch(/\$(2\.50|3\.69)/);
});
