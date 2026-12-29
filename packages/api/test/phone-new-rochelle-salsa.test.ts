import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "NoMa Social";

async function nearbySalsa(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = overrides.windowMinutes ?? 120;
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "new_rochelle", origin: { lat: 40.9115, lon: -73.783 }, travelMode: "walk",
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      company: "date", youngestAge: 23, taste: [{ interest: "nightlife", weight: 1 }],
      budget: { kind: "free" }, ...overrides,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

const dates: [string, string, string, Partial<RecommendationRequest>][] = [
  ["07", "08", "317880720/", { company: "date", mood: "active" }],
  ["14", "15", "317962000/?eventOrigin=group_upcoming_events", {
    company: "friends", categories: ["activity"], budget: { kind: "max", maxCents: 1200, currency: "USD" },
  }],
  ["21", "22", "zgvqptykccbcc/?eventOrigin=group_upcoming_events", {
    company: "alone", mood: "active", categories: ["activity"], eventsOnly: true, taste: [{ interest: "sports", weight: 1 }],
  }],
];

it.each(dates)("offers the dated free salsa lesson on January %s", async (day, nextDay, source, overrides) => {
  const page = await nearbySalsa(`2027-01-${day}T19:20`, { ...overrides });
  const item = page.items.slice(0, 3).find(pick => pick.placeName === venue);
  expect(item).toMatchObject({
    name: "Take a salsa On2 lesson at NoMa Social", status: "check_first", kind: "event",
    price: { kind: "free", evidence: "published" },
    timing: { usefulMinutes: 60, finishBy: `2027-01-${nextDay}T02:00:00.000Z` },
    event: {
      startsAt: `2027-01-${nextDay}T01:00:00.000Z`, endsAt: `2027-01-${nextDay}T02:00:00.000Z`,
      lateEntry: false, entryCutoffAt: null,
    },
    actions: { websiteUrl: `https://www.meetup.com/salsa-398/events/${source}` },
    copy: { sentence: expect.stringContaining("914-439-4532") },
  });
  expect(item?.event?.dropIn).toBeUndefined();
  expect(item?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  const estimatedReturn = Date.parse(item!.timing.finishBy) + item!.timing.travel.minutes * 60_000;
  expect(estimatedReturn).toBeLessThanOrEqual(Date.parse(page.request.backBy!));
});

it("keeps under-21 parties, late arrivals and infeasible return windows off the card", async () => {
  const checks: [string, Partial<RecommendationRequest>?][] = [
    ["2027-01-06T19:20"],
    ["2027-01-07T19:20", { company: "friends", youngestAge: 20, mood: "active", categories: ["activity"] }],
    ["2027-01-07T19:20", { company: "family", youngestAge: 12 }],
    ["2027-01-07T19:35", { windowMinutes: 60 }],
    ["2027-01-07T20:05"],
    ["2027-01-07T21:05"],
    ["2027-01-28T19:20"],
  ];
  for (const [at, overrides] of checks) {
    const page = await nearbySalsa(at, overrides);
    expect(page.items.some(item => item.placeName === venue), at).toBe(false);
  }
});
