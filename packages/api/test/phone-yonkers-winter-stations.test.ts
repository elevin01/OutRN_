import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Make a winter card with the kids at Crestwood Library";

function picks(slot: string, windowMinutes = 65, overrides: Record<string, unknown> = {}) {
  const now = new Date(slot + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.9601, lon: -73.8206 }, travelMode: "walk", company: "family", youngestAge: 7,
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    eventsOnly: true, mood: "culture", taste: [{ interest: "art", weight: 1 }], budget: { kind: "free" },
    ...overrides,
  }, now, [], policies, false)).items;
}

it("fits a short, free craft visit within Crestwood's Tuesday hours", () => {
  const item = picks("2026-12-29T18:00", 60)[0]!;
  expect(item).toMatchObject({
    name: title, placeName: "Crestwood Library", status: "ready", price: { kind: "free" },
    event: { startsAt: "2026-12-29T17:00:00.000Z", endsAt: "2026-12-30T01:00:00.000Z", lateEntry: true },
    actions: { websiteUrl: "https://www.ypl.org/event/winter-wonderland-holiday-activity-station-122743" },
  });
  expect(item.copy.sentence).toContain("Under 9s need a caregiver aged 13+");
  expect(item.copy.sentence).toContain("during library hours");
  expect(item.copy.sentence).toContain("for supplies");
  expect(item.timing.usefulMinutes).toBe(40);
  expect(picks("2026-12-29T18:00", 60, { company: "alone", youngestAge: 8 })).toHaveLength(0);
  expect(picks("2026-12-29T18:00", 60, { company: "friends", youngestAge: 25 })).toHaveLength(0);
  expect(picks("2026-12-29T18:00", 45)).toHaveLength(0);
});

it("uses Crestwood's full Monday hours without offering the other school-break dates", () => {
  expect(picks("2026-12-28T10:20")[0]).toMatchObject({
    name: title, timing: { usefulMinutes: 45 },
    event: { startsAt: "2026-12-28T15:00:00.000Z", endsAt: "2026-12-28T22:00:00.000Z", lateEntry: true },
  });
  for (const slot of ["2026-12-27T13:30", "2026-12-28T17:20", "2026-12-30T16:05", "2026-12-31T15:40", "2027-01-01T13:00"]) {
    expect(picks(slot).map(i => i.name)).not.toContain(title);
  }
});
