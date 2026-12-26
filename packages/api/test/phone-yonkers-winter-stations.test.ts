import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const will = { lat: 40.9500, lon: -73.8454 };
const crestwood = { lat: 40.9601, lon: -73.8206 };
const willTitle = "Play a winter seek-and-find and make a craft at Will Library";
const crestwoodTitle = "Make a winter card with the kids at Crestwood Library";

function picks(slot: string, origin: typeof will, windowMinutes = 65, overrides: Record<string, unknown> = {}) {
  const now = new Date(slot + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin, travelMode: "walk", company: "family", youngestAge: 7,
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    eventsOnly: true, mood: "culture", taste: [{ interest: "art", weight: 1 }], budget: { kind: "free" },
    ...overrides,
  }, now, [], policies, false)).items;
}

it("fits a short, free Will Library craft visit after the program opens", () => {
  const item = picks("2026-12-29T17:25", will, 75)[0]!;
  expect(item).toMatchObject({
    name: willTitle, placeName: "Grinton I. Will Library", status: "ready", price: { kind: "free" },
    event: { startsAt: "2026-12-29T14:00:00.000Z", endsAt: "2026-12-30T01:00:00.000Z", lateEntry: true },
    actions: { websiteUrl: "https://www.ypl.org/event/winter-wonderland-holiday-activity-station-121815" },
  });
  expect(item.copy.sentence).toContain("Under 9s need a caregiver aged 13+");
  expect(item.copy.sentence).toContain("check supplies");
  expect(item.timing.usefulMinutes).toBe(59);
  expect(picks("2026-12-29T17:25", will, 75, { company: "alone", youngestAge: 8 })).toHaveLength(0);
  expect(picks("2026-12-29T17:25", will, 75, { company: "friends", youngestAge: 25 })).toHaveLength(0);
  expect(picks("2026-12-29T17:25", will, 45)).toHaveLength(0);
});

it("honors Crestwood's Tuesday evening hours and New Year's Eve early close", () => {
  const item = picks("2026-12-31T15:40", crestwood, 55)[0]!;
  expect(item).toMatchObject({
    name: crestwoodTitle, placeName: "Crestwood Library", status: "ready", price: { kind: "free" },
    event: { startsAt: "2026-12-31T15:00:00.000Z", endsAt: "2026-12-31T22:00:00.000Z", lateEntry: true },
    actions: { websiteUrl: "https://www.ypl.org/event/winter-wonderland-holiday-activity-station-122743" },
  });
  expect(item.timing.usefulMinutes).toBe(35);
  expect(picks("2026-12-29T18:00", crestwood, 60)[0]?.name).toBe(crestwoodTitle);
  for (const slot of ["2026-12-28T17:20", "2026-12-31T16:40", "2026-12-31T17:05", "2027-01-01T13:00"]) {
    expect(picks(slot, crestwood).map(i => i.name)).not.toContain(crestwoodTitle);
  }
});
