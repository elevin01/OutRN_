import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

it("keeps an unverified door policy ahead of a games preference on a late Yonkers date", () => {
  const policies = new Map(readPolicies());
  const now = new Date("2026-12-19T22:45:00-05:00");
  const picks = (youngestAge: number, categories?: string[]) => RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, company: "date", windowMinutes: 240,
    youngestAge, categories, budget: { kind: "any" }, taste: [{ interest: "games", weight: 1 }],
  }, now, [], policies, false)).items;
  const pool = "The Corner Pocket";
  expect(picks(19)[0]).toMatchObject({ name: "Homefield Bowl", status: "ready" });
  expect(picks(19, ["bar"]).find(i => i.name === pool)).toMatchObject({
    status: "check_first", copy: { sentence: expect.stringContaining("914-613-8322") },
    caveats: expect.arrayContaining([expect.objectContaining({ code: "BAR_AGE_UNCONFIRMED" })]),
  });
  expect(picks(21, ["bar"]).find(i => i.name === pool)?.status).toBe("ready");
});
