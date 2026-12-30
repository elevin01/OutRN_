import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Rory Dolan’s";

async function dinner(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 90;
  const request: RecommendationRequest = {
    areaId: "yonkers", origin: { lat: 40.90425, lon: -73.8678 }, travelMode: "walk", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), company: "date", youngestAge: 26,
    categories: ["restaurant"], budget: { kind: "max", maxCents: 3500, currency: "USD" },
    taste: [{ interest: "food", weight: 1 }], ...options,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["2026-12-29T23:21", "2026-12-30T04:33:00.000Z", "2026-12-30T05:45:00.000Z", "2026-12-30T09:00:00.000Z"],
  ["2027-01-02T23:27", "2027-01-03T04:39:00.000Z", "2027-01-03T05:45:00.000Z", "2027-01-03T09:00:00.000Z"],
  ["2027-01-04T00:16", "2027-01-04T05:28:00.000Z", "2027-01-04T05:45:00.000Z", "2027-01-04T09:00:00.000Z"],
] as const)("offers a sourced late meal at %s with last order before closing", async (at, arrival, orderBy, close) => {
  const { items, request } = await dinner(at, { windowMinutes: 100 });
  const card = items[0];
  expect(card).toMatchObject({
    name, status: "check_first", price: { kind: "paid", minCents: null, maxCents: null },
    timing: { arriveAt: arrival, closesAt: close },
    plan: expect.arrayContaining([expect.objectContaining({ kind: "order_by", at: orderBy })]),
    actions: { websiteUrl: "https://www.rorydolans.com/contact", phone: "+1 914-776-2946" },
  });
  expect(card?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(card?.copy.sentence).toContain("Try shepherd’s pie ($19.95 before tax and tip).");
  expect(card?.copy.sentence).toContain("Call to check last orders, tables and age rules.");
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("uses the $15.95 pickles with Yonkers tax as a floor for one item, with the final total unknown", async () => {
  const at = "2027-01-04T23:21";
  // NYS Pub 718 and the adopted FY27 Yonkers budget list 8.875%. One order comes to $17.37 before tip.
  const below = await dinner(at, { company: "alone", budget: { kind: "max", maxCents: 1736, currency: "USD" } });
  expect(below.items.some(item => item.name === name)).toBe(false);
  const { items } = await dinner(at, { company: "alone", budget: { kind: "max", maxCents: 1800, currency: "USD" } });
  const card = items[0];
  expect(card).toMatchObject({ name, status: "check_first", price: { kind: "paid", minCents: null, maxCents: null } });
  expect(card?.copy.sentence).toContain("For takeout, try fried pickles ($15.95 before tax). Call to confirm last orders, pickup price and entry.");
  expect(card?.reasons.some(reason => reason.code === "FITS_BUDGET")).toBe(false);
});

it("omits the meal for a tight return, missed kitchen window, and unverified holiday carryover", async () => {
  const controls: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-29T23:21", { windowMinutes: 45 }],
    ["2026-12-31T00:30"], ["2026-12-31T23:21"], ["2027-01-01T00:30"],
    ["2027-01-01T23:21"], ["2027-01-02T00:35"],
    ["2027-01-04T00:35"], ["2027-01-04T01:01"], ["2027-01-04T02:18"], ["2027-01-04T03:03"],
    ["2027-01-11T23:21"],
  ];
  for (const [at, options] of controls) {
    const { items } = await dinner(at, options);
    expect(items.some(item => item.name === name), at).toBe(false);
  }
});
