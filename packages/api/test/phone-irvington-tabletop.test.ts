import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Play Codenames or Wingspan at Irvington’s board game night";
const eventUrl = "https://irvingtonlibrary.libcal.com/event/15876532";
const place = { name: "Irvington Public Library", lat: 41.0396, lon: -73.8727 };

async function optionsAt(
  at: string,
  options: Partial<RecommendationRequest> = {},
  calendarStatus?: "scheduled" | "cancelled",
) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 75;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const body: RecommendationRequest = {
    areaId: "irvington", origin: { lat: 41.0401, lon: -73.871 }, travelMode: "walk",
    company: "friends", youngestAge: 27, categories: ["activity"], taste: [{ interest: "games", weight: 1 }],
    budget: { kind: "free" }, windowMinutes, backBy, ...options,
  };
  const feeds = calendarStatus ? [{
    id: "irvington-library", source: "calendars", time: +now,
    events: [{
      id: "irvington-library/tabletop", title: "Free Tabletop Games Night", place,
      start: "2027-01-05T23:30:00.000Z", end: "2027-01-06T01:45:00.000Z", status: calendarStatus,
      url: eventUrl, kinds: ["games"],
    }],
  }] : [];
  const response = await handler(policies, async () => feeds, () => now)(
    new Request("https://example.test/v1/recommendations", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    }),
  );
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each(["18:15", "18:45"])("finds the free adult game night with a firm return at %s", async time => {
  const { items, request } = await optionsAt("2027-01-05T" + time);
  const card = items[0];
  expect(card).toMatchObject({
    name: title, placeName: place.name, price: { kind: "free", evidence: "published" },
    event: { startsAt: "2027-01-05T23:30:00.000Z", endsAt: "2027-01-06T01:45:00.000Z", lateEntry: null },
    actions: { websiteUrl: eventUrl },
  });
  expect(card?.copy.sentence).toContain("Adults only. No registration.");
  expect(card?.copy.sentence).toContain("Check for room at a table.");
  expect(Date.parse(card!.timing.finishBy)).toBeLessThan(Date.parse(card!.event!.endsAt!));
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("omits the game night for children, missed visits, and unlisted dates", async () => {
  const at = "2027-01-05T18:15";
  const requests: [string, Partial<RecommendationRequest>?][] = [
    [at, { company: "family", youngestAge: 13 }],
    [at, { company: "family", youngestAge: undefined }],
    [at, { categories: ["live_music"] }],
    [at, { windowMinutes: 30 }],
    ["2027-01-05T20:35"],
    ["2027-01-05T20:45"],
    ["2027-01-12T18:15"],
    ["2027-02-02T18:15"],
  ];
  for (const [time, preferences] of requests) {
    const { items } = await optionsAt(time, preferences);
    expect(items.some(item => item.name === title), JSON.stringify([time, preferences])).toBe(false);
  }
});

it("merges a matching live listing and respects a cancellation", async () => {
  const at = "2027-01-05T18:15";
  const scheduled = await optionsAt(at, { categories: [], eventsOnly: true }, "scheduled");
  expect(scheduled.items.filter(item => item.placeName === place.name).map(item => item.name)).toEqual([title]);
  const family = await optionsAt(at, { categories: [], eventsOnly: true, company: "family", youngestAge: 13 }, "scheduled");
  expect(family.items.some(item => item.placeName === place.name)).toBe(false);
  const cancelled = await optionsAt(at, { categories: [], eventsOnly: true }, "cancelled");
  expect(cancelled.items.some(item => item.placeName === place.name)).toBe(false);
});
