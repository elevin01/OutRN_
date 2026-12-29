import { describe, expect, it } from "vitest";
import { RecommendationItem, RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { fromLocal } from "@outrn/core";
import { recommend, type Candidate, type CategoryPolicy, type RequestContext } from "@outrn/engine";
import { evaluateHours } from "@outrn/facts";
import { guideFacts } from "@outrn/ingest";
import { GUIDE } from "../../ingest/src/guide-data.js";
import { toItem } from "../src/map/item.js";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const timezone = "America/New_York";
const shop = GUIDE.find((v) => v.key === "lost_borough_yonkers")!;
const policy: CategoryPolicy = { category: "dessert", minUsefulMinutes: 25, admissionBufferMinutes: 5,
  kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "food" };

// Keep the original facts loaded even after expiry, as when a refresh is late.
const facts: Candidate["facts"] = {};
for (const f of guideFacts(shop, shop.key, "test", fromLocal("2026-12-18", 720, timezone))) {
  facts[f.attribute] = { value: f.value, confidence: f.confidence, evidenceClass: f.evidenceClass,
    validUntil: f.validUntil ?? null, independentSources: 1, sources: [f.sourceId] };
}
const candidate: Candidate = { id: shop.key, venueId: shop.key, kind: "venue", name: shop.name, category: shop.category,
  point: { lat: shop.lat, lon: shop.lon }, facts, timezone, boost: 0, excluded: false, hasLandmarkId: false };

function walk(day: number, time = "19:15", company: RequestContext["company"] = "date", budget: RequestContext["budget"] = 25) {
  const now = new Date(`2026-12-${day}T${time}:00-05:00`);
  const ctx: RequestContext = { origin: { lat: 40.935, lon: -73.902 }, timezone, mode: "walk", now, company, budget,
    ...(company === "family" && { youngestAge: 6 }), windowMinutes: 180, backBy: new Date(+now + 180 * 60_000) };
  const { items, all } = recommend([candidate], ctx, new Map([[policy.category, policy]]));
  return { item: items[0] && RecommendationItem.parse(toItem(items[0], ctx)), evaluation: all[0]! };
}

describe("walking to Lost Borough from Yonkers station", () => {
  it("keeps published walk-ins separate from live availability", () => {
    expect(facts.admission?.value).toEqual({ requirement: "walk_in" });
    expect(facts.admission_status).toBeUndefined();
  });

  it.each([
    ["date", "Morir Soñando"], ["friends", "Blackout!"], ["family", "seasonal hot chocolate"],
  ] as const)("gives a %s a specific idea without claiming a $25 budget fit", (company, idea) => {
    const { item, evaluation } = walk(26, "19:15", company);
    expect(item).toMatchObject({
      status: "check_first", callToAction: "check", event: null, price: { kind: "unknown" },
      timing: { travel: { mode: "walk" }, closesAt: "2026-12-27T03:00:00.000Z" },
      actions: { websiteUrl: "https://lostboroughicecream.com/contact" },
      caveats: expect.arrayContaining([expect.objectContaining({ code: "PRICE_UNKNOWN", required: true })]),
    });
    expect(item?.copy.sentence).toContain(idea);
    expect(item?.copy.sentence).toContain("914-810-4604");
    expect(evaluation.reasons).not.toContain("FITS_BUDGET");
  });

  it("omits the shop for free-only searches and unverified holidays", () => {
    expect(walk(26, "19:15", "family", "free").evaluation.excludedBy).toBe("NOT_FREE");
    for (const day of [24, 25, 31]) {
      const evening = fromLocal(`2026-12-${day}`, 19 * 60 + 15, timezone);
      expect(evaluateHours({ osm: shop.hours }, evening, timezone, shop).openNow).toBeNull();
      expect(walk(day).item).toBeUndefined();
    }
    expect(walk(30).item?.status).toBe("check_first");
    expect(guideFacts(shop, shop.key, "test", fromLocal("2026-12-31", 0, timezone))).toEqual([]);
  });

  it("leaves time for a scoop before the earlier weekday and Sunday close", () => {
    for (const day of [18, 26]) expect(walk(day, "21:05").item?.status).toBe("check_first");
    for (const day of [27, 30]) {
      expect(walk(day, "20:05").item?.status).toBe("check_first");
      expect(walk(day, "20:50").item).toBeUndefined();
    }
    expect(walk(26, "21:50").item).toBeUndefined();
  });
});

const policies = new Map(readPolicies());

async function dessertPicks(slot: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(slot + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    areaId: "yonkers", origin: { lat: 40.935, lon: -73.9015 }, travelMode: "walk", company: "date",
    youngestAge: 25, windowMinutes: 75, backBy: new Date(+now + 75 * 60_000).toISOString(),
    mood: "relaxed", taste: [{ interest: "cafes", weight: 1 }],
    budget: { kind: "max", maxCents: 2000, currency: "USD" }, ...options,
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it.each([
  ["2027-01-04T20:00", "date", 26, "Morir Soñando", "2027-01-05T02:00:00.000Z"],
  ["2027-01-08T21:00", "family", 8, "seasonal hot chocolate", "2027-01-09T03:00:00.000Z"],
  ["2027-01-12T20:00", "friends", 25, "Blackout!", "2027-01-13T02:00:00.000Z"],
] as const)("keeps a rechecked Yonkers dessert idea through January %s", async (slot, company, youngestAge, idea, closesAt) => {
  const card = (await dessertPicks(slot, { company, youngestAge })).find(i => i.name === shop.name);
  expect(card, slot).toMatchObject({
    status: "check_first", price: { kind: "unknown" }, timing: { closesAt }, actions: { phone: "+1 914-810-4604" },
  });
  expect(card?.copy.sentence).toContain(idea);
  expect(card?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});

it("preserves New Year's exclusions, last-visit time, the free filter and the refreshed cutoff", async () => {
  for (const slot of ["2026-12-31T19:30", "2027-01-01T19:30", "2027-01-04T20:50", "2027-01-08T21:50", "2027-01-13T19:30"]) {
    expect((await dessertPicks(slot)).some(i => i.name === shop.name), slot).toBe(false);
  }
  expect((await dessertPicks("2027-01-04T20:00", { budget: { kind: "free" } })).some(i => i.name === shop.name)).toBe(false);
});
