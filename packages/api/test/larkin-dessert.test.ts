import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { fromLocal } from "@outrn/core";
import { recommend, type Candidate, type CategoryPolicy, type RequestContext } from "@outrn/engine";
import { evaluateHours } from "@outrn/facts";
import { guideFacts } from "@outrn/ingest";
import { GUIDE } from "../../ingest/src/guide-data.js";
import { toItem } from "../src/map/item.js";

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
