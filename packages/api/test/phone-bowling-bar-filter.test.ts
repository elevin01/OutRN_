import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const gutter = "The Gutter L.E.S.";
const cap = (maxCents: number) => ({ kind: "max" as const, maxCents, currency: "USD" });

function plans(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 85;
  return search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.9876 }, travelMode: "walk",
    company: "date", youngestAge: 25, windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    categories: ["bowling"], taste: [{ interest: "games", weight: 1 }],
    budget: cap(3300), ...options,
  }, now, [], policies, false).items;
}

it("matches a bowling bar in the Bowling filter and leaves other bars in the Bar filter", () => {
  const at = "2026-12-26T17:00";
  const bowling = plans(at);
  expect(bowling.map(item => item.name)).toEqual([gutter]);
  const [lane] = bowling;
  expect(lane).toMatchObject({
    category: { id: "bar" }, subtype: { id: "bowling_bar" },
    price: { kind: "paid", per: "person", minCents: 3300, maxCents: 3300 },
  });
  expect(lane?.copy.sentence).toContain("Physical ID");
  expect(lane?.copy.sentence).toContain("Check the wait");
  const bars = plans(at, { categories: ["bar"] });
  expect(bars.find(item => item.name === gutter)).toEqual(lane);
  expect(bars.some(item => item.name === "Sour Mouse")).toBe(true);

  const yonkers = { areaId: "yonkers", origin: { lat: 40.93453, lon: -73.90172 } };
  const pub = "Francey Brady’s";
  expect(plans(at, { ...yonkers, categories: ["bar"] }).some(item => item.name === pub)).toBe(true);
  expect(plans(at, yonkers).some(item => item.name === pub)).toBe(false);
});

it("honors door, budget and return rules for a bowling bar selected by the Bowling filter", () => {
  const at = "2026-12-26T16:45";
  const family = { company: "family", youngestAge: 8 } as const;
  const [daytime] = plans(at, family);
  expect(daytime).toMatchObject({ name: gutter, status: "check_first" });
  expect(daytime?.caveats).toContainEqual(expect.objectContaining({
    code: "ADMISSION_UNCONFIRMED", text: expect.stringContaining("21+ guest"),
  }));
  expect(plans("2026-12-26T19:05", family)).toHaveLength(0);
  expect(plans(at, { company: "alone", youngestAge: 20, budget: cap(6000) })).toHaveLength(0);
  expect(plans(at, { budget: cap(3299) })).toHaveLength(0);
  expect(plans(at, { budget: { kind: "free" } })).toHaveLength(0);
  expect(plans(at, { windowMinutes: 35 })).toHaveLength(0);
  expect(plans("2026-12-30T23:40")).toHaveLength(0);
});
