import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { fromLocal } from "@outrn/core";
import { evaluateAll, type Candidate, type CategoryPolicy, type RequestContext } from "@outrn/engine";
import { evaluateHours } from "@outrn/facts";
import { guideFacts } from "@outrn/ingest";
import { GUIDE } from "../../ingest/src/guide-data.js";
import { toItem } from "../src/map/item.js";

const timezone = "America/New_York";
const golf = GUIDE.find((v) => v.key === "monster_mini_golf_yonkers")!;
const policy: CategoryPolicy = { category: "activity", minUsefulMinutes: 60, admissionBufferMinutes: 10,
  kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" };
const facts: Candidate["facts"] = {};
for (const f of guideFacts(golf, golf.key, "test", fromLocal("2026-12-18", 720, timezone))) {
  facts[f.attribute] = { value: f.value, confidence: f.confidence, evidenceClass: f.evidenceClass,
    validUntil: f.validUntil ?? null, independentSources: 1, sources: [f.sourceId] };
}
const course: Candidate = { id: golf.key, venueId: golf.key, kind: "venue", name: golf.name, category: golf.category,
  point: { lat: golf.lat, lon: golf.lon }, facts, timezone, boost: 0, excluded: false, hasLandmarkId: false };

function walk(day: number, minutes = 90, budget = 20) {
  const now = fromLocal(`2026-12-${day}`, 12 * 60 + 30, timezone);
  const ctx: RequestContext = { origin: { lat: 40.967, lon: -73.857 }, now, timezone, mode: "walk",
    company: "family", youngestAge: 6, budget, windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000) };
  const e = evaluateAll([course], ctx, new Map([[policy.category, policy]]))[0]!;
  return { e, item: e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx)) };
}

describe("Ridge Hill family mini golf", () => {
  it("allows an hour for the round plus the walk both ways, without counting on a discount", () => {
    const { item } = walk(30);
    expect(item).toMatchObject({
      price: { kind: "paid", minCents: 1600, per: "person" },
      timing: { visit: { typicalMinutes: 60, isEstimate: true }, travel: { mode: "walk" } },
    });
    expect(item?.copy.sentence).toContain("glowing monsters");
    expect(item?.copy.sentence).toContain("914-346-5072");
    expect(facts.admission?.value).toEqual({ requirement: "walk_in" });
    expect(facts.admission_status).toBeUndefined();
    expect(walk(30, 60).e.excludedBy).toBe("NOT_ENOUGH_TIME");
    expect(walk(30, 90, 15).e.excludedBy).toBe("OVER_BUDGET");
  });

  it("uses the tenant's closing times and leaves holidays unconfirmed", () => {
    const open = (day: string, hour: number) =>
      evaluateHours({ osm: golf.hours }, fromLocal(day, hour * 60, timezone), timezone, golf).openNow;
    for (const [day, close] of [["2026-12-26", 22], ["2026-12-27", 20], ["2026-12-30", 21],
      ["2027-01-02", 22], ["2027-01-03", 20], ["2027-01-04", 21]] as const) {
      expect(open(day, close - 1)).toBe(true);
      expect(open(day, close)).toBe(false);
    }
    for (const day of [24, 25, 31]) {
      expect(open(`2026-12-${day}`, 12)).toBeNull();
      expect(walk(day).item).toBeNull();
    }
    expect(open("2027-01-01", 12)).toBeNull();
    expect(guideFacts(golf, golf.key, "test", fromLocal("2027-01-11", 0, timezone))).toEqual([]);
  });
});
