import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

it("leads with a walk now while keeping Essex Market for later", () => {
  const now = new Date("2026-12-20T08:30:00-05:00");
  const page = search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, company: "date", youngestAge: 23,
    windowMinutes: 150, budget: { kind: "any" },
  }, now, [], policies, false);
  const { items } = RecommendationResponse.parse(page);
  expect(items[0]).toMatchObject({ status: "ready", timing: { leaveAt: now.toISOString() } });
  const market = items.find(i => i.name === "Essex Market")!;
  expect(market.reasons.map(r => r.code)).toContain("WAIT_FOR_OPENING");
  expect(Date.parse(market.timing.leaveAt)).toBeGreaterThan(+now + 60 * 60_000);
});
