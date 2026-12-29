import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { seasonalEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
function trucks(time: string, free = false) {
  const result = search({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, travelMode: "drive",
    windowMinutes: 120, company: "friends", mood: "food", eventsOnly: true,
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
  }, new Date(time + ":00-05:00"), [], policies, false);
  return RecommendationResponse.parse(result).items.find(i => i.name.includes("holiday food trucks"));
}

it("offers an evening food stop while there is time to eat, without promising a price or vendor", () => {
  const item = trucks("2026-12-23T17:45")!;
  expect(item).toMatchObject({
    status: "check_first", event: { startsAt: "2026-12-23T17:00:00.000Z", endsAt: "2026-12-24T01:00:00.000Z" },
    price: { kind: "unknown" }, copy: { sentence: expect.stringContaining("Check trucks, prices and weather") },
  });
  expect(item.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
  expect(trucks("2026-12-23T17:45", true)).toBeUndefined();
  expect(trucks("2026-12-23T19:40")).toBeUndefined();
});

it("suggests a short lunchtime drop-in instead of treating noon as a fixed start", () => {
  const item = trucks("2026-12-26T14:00");
  expect(item).toMatchObject({
    status: "check_first", event: { dropIn: true, lateEntry: true, entryCutoffAt: null },
    timing: { visit: { typicalMinutes: 30, isEstimate: true } },
    copy: { summary: expect.stringContaining("drop in 12pm–8pm") },
  });
  expect(item?.plan.find(step => step.kind === "arrive")?.text).not.toContain("joining late");
});

it("uses only confirmed market days and expires at close", () => {
  const rows = (at: string) => seasonalEvents(new Date(at), "yonkers").filter(e => e.id.startsWith("cross-food-trucks:"));
  expect(rows("2026-12-20T23:00:00Z").map(e => e.start.slice(0, 10))).toEqual([
    "2026-12-23", "2026-12-26", "2026-12-30", "2027-01-01", "2027-01-02",
  ]);
  expect(rows("2027-01-03T01:00:00Z")).toEqual([]);
});
