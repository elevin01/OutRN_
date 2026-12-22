import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function studio(slot: string, options: Record<string, unknown> = {}) {
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read({
    areaId: "yonkers", origin: { lat: 40.955, lon: -73.854 }, travelMode: "drive",
    windowMinutes: 120, company: "family", youngestAge: 7, categories: ["activity"],
    taste: [{ interest: "art", weight: 1 }], budget: { kind: "max", maxCents: 3000, currency: "USD" },
    ...options,
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  const match = items.find(item => item.name === "Bee's Arts and Crafts Studio");
  if (match) expect(items.slice(0, 3)).toContain(match);
  return match;
}

it("offers a Ridge Hill craft to families without promising a walk-in or a price", () => {
  for (const slot of ["26T14:00", "27T14:00"]) {
    const item = studio(slot)!;
    expect(item.status).toBe("check_first");
    expect(item.copy.sentence).toContain("plaster");
    expect(item.copy.sentence).toContain("slime");
    expect(item.copy.sentence).toContain("914-501-1101");
    expect(item.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
    expect(item.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  }
  expect(studio("26T14:00", { budget: { kind: "free" } })).toBeUndefined();
  expect(studio("26T14:00", { company: "friends", youngestAge: 23 })).toBeUndefined();
});

it("skips unverified holiday hours, short visits before closing, and dates outside the review", () => {
  // Do not send a family through the gap between the studio and center opening times.
  expect(studio("27T10:33")?.timing.arriveAt).toBe("2026-12-27T16:00:00.000Z");
  for (const time of ["19T14:00", "24T14:00", "25T14:00", "26T18:30", "27T09:50", "31T14:00"]) {
    expect(studio(time), time).toBeUndefined();
  }
});
