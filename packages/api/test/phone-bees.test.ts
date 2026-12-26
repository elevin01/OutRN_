import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const studioName = "Bee's Arts and Crafts Studio";

function activities(slot: string, options: Record<string, unknown> = {}) {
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
  return items;
}

function studio(slot: string, options?: Record<string, unknown>) {
  return activities(slot, options).find(item => item.name === studioName);
}

it("offers a Ridge Hill craft to families without promising a walk-in or a price", () => {
  for (const slot of ["26T14:00", "27T14:00"]) {
    const items = activities(slot);
    // New ready library crafts may rank ahead of the paid, unconfirmed workshop.
    const origami = items.findIndex(item => item.name === "Fold a gift box from paper at a family origami workshop");
    expect(origami).toBeGreaterThanOrEqual(0);
    if (slot === "27T14:00") {
      expect(items[0]).toMatchObject({ placeName: "Grinton I. Will Library", status: "ready", price: { kind: "free" } });
      expect(origami).toBeGreaterThanOrEqual(3);
      const stations = items.filter(item => item.name === "Play a winter seek-and-find and make a craft at Will Library" ||
        item.name === "Make a winter card with the kids at Crestwood Library");
      expect(stations).toHaveLength(2);
      expect(activities(slot, { dismissedIds: stations.map(item => item.id) }).slice(0, 3))
        .toContainEqual(expect.objectContaining({ name: "Fold a gift box from paper at a family origami workshop" }));
    } else {
      expect(origami).toBeLessThan(3);
    }
    expect(items).toContainEqual(expect.objectContaining({
      name: "Fold a gift box from paper at a family origami workshop",
      status: "check_first", price: expect.objectContaining({ minCents: 1500 }),
    }));
    const item = items.find(item => item.name === studioName)!;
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
  const morning = activities("27T10:33");
  expect(morning.find(item => item.name === studioName)?.timing.arriveAt).toBe("2026-12-27T16:00:00.000Z");
  const stations = morning.filter(item => item.name === "Play a winter seek-and-find and make a craft at Will Library" ||
    item.name === "Make a winter card with the kids at Crestwood Library");
  expect(stations).toHaveLength(2);
  expect(activities("27T10:33", { dismissedIds: stations.map(item => item.id) }).slice(0, 3)
    .find(item => item.name === studioName)?.timing.arriveAt).toBe("2026-12-27T16:00:00.000Z");
  for (const time of ["19T14:00", "24T14:00", "25T14:00", "26T18:30", "27T09:50", "31T14:00"]) {
    expect(studio(time), time).toBeUndefined();
  }
});
