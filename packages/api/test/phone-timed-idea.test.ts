import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function museum(time: string, maxCents: number, day = 20) {
  const now = new Date(`2026-12-${day}T${time}-05:00`);
  const result = search({
    areaId: "yonkers", origin: { lat: 40.954, lon: -73.891 }, windowMinutes: 180, company: "date",
    categories: ["museum"], youngestAge: 23, budget: { kind: "max", maxCents, currency: "USD" },
  }, now, [], policies, false);
  return RecommendationResponse.parse(result).items.find(i => i.name === "Hudson River Museum")!;
}

it("expires the timed planetarium suggestion while a museum-only date still fits", () => {
  const early = museum("13:20:00", 2500);
  expect(early.copy.sentence).toContain("$46 for two with the show");
  expect(early.timing.arriveAt).toBe("2026-12-20T18:42:00.000Z");
  expect(early.arrivalExpiresAt).toBe("2026-12-20T18:45:00.001Z");
  expect(early.departureExpiresAt).toBe("2026-12-20T18:23:00.001Z");
  expect(museum("13:23:00", 2300).copy.sentence).toContain("The Sky Tonight");
  const later = museum("13:23:00.001", 2300);
  expect(later.id).toBe(early.id);
  expect(later.copy.sentence).toContain("$30 for two");
  expect(later.copy.sentence).not.toContain("The Sky Tonight");
  expect(Date.parse(later.departureExpiresAt!)).toBeGreaterThan(Date.parse(early.departureExpiresAt!));
});

it("keeps the normal deadlines when the show is over budget or off the schedule", () => {
  for (const item of [museum("13:20:00", 2200), museum("13:20:00", 2500, 26)]) {
    expect(item.copy.sentence).not.toContain("The Sky Tonight");
    expect(Date.parse(item.departureExpiresAt!) - Date.parse(item.timing.leaveAt)).toBeGreaterThan(60 * 60_000);
  }
});

it("never extends a tighter visit deadline just because the show would still fit", () => {
  const item = museum("12:00:00", 2300);
  expect(item.copy.sentence).toContain("The Sky Tonight");
  expect(item.arrivalExpiresAt).toBe("2026-12-20T18:40:00.001Z");
  expect(item.departureExpiresAt).toBe("2026-12-20T18:18:00.001Z");
});
