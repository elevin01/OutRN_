import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { combine } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { localShows } from "../../ingest/src/local-shows.js";

const policies = new Map(readPolicies());
const venue = "Garden of Memory at 21 Spring Street";

async function choices(at: string, options: Partial<RecommendationRequest> = {}, cached = false) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 90;
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.722, lon: -73.9952 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "date", youngestAge: 27, eventsOnly: true, categories: ["gallery"],
    budget: { kind: "free" }, taste: [{ interest: "art", weight: 1 }], ...options,
  };
  const listing = {
    id: "calendar-opening", title: "Garden of Memory Opening Reception",
    place: { name: venue, lat: 40.721563, lon: -73.994947 },
    start: "2026-12-31T00:00:00.000Z", end: "2026-12-31T02:00:00.000Z",
    url: "https://luma.com/pzvw4pqv", kinds: ["art"], programCategory: "gallery",
    admission: "reservation", price: { free: true }, status: "scheduled",
  };
  const feeds = cached ? [{ id: "opening-calendar", source: "calendars", time: +now - 60_000, events: [listing] }] : [];
  if (cached) expect(combine([], feeds, now)).toHaveLength(1);
  const response = await handler(policies, async () => feeds, () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["18:34", { company: "date" }],
  ["18:41", { company: "alone", origin: { lat: 40.7233, lon: -74.0005 }, windowMinutes: 100 }],
] satisfies [string, Partial<RecommendationRequest>][])("omits the waitlisted reception from a nearby search at %s", async (at, options) => {
  const { items } = await choices(`2026-12-30T${at}`, options);
  expect(items.some(item => item.placeName === venue)).toBe(false);
});

it("retains the sold-out occurrence until the reception ends and suppresses a cached scheduled copy", async () => {
  const id = "show:garden-of-memory-opening:2026-12-30:1140";
  const occurrence = localShows(new Date("2026-12-30T23:34:00Z"), "les").find(event => event.id === id);
  expect(occurrence).toMatchObject({
    status: "sold_out", start: "2026-12-31T00:00:00.000Z", end: "2026-12-31T02:00:00.000Z",
    url: "https://luma.com/pzvw4pqv",
  });
  expect(localShows(new Date("2026-12-31T02:00:00Z"), "les").some(event => event.id === id)).toBe(false);
  const { items } = await choices("2026-12-30T18:34", {}, true);
  expect(items.some(item => item.placeName === venue)).toBe(false);
});

it("omits the reception when late, too short or outside its advertised night", async () => {
  const controls: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-29T18:34"], ["2026-12-30T18:34", { windowMinutes: 45 }],
    ["2026-12-30T18:57"], ["2026-12-30T19:25"], ["2026-12-30T21:00"],
    ["2026-12-31T17:40"], ["2027-01-01T17:40"], ["2027-01-03T17:40"],
  ];
  for (const [at, options] of controls) {
    const { items } = await choices(at, options);
    expect(items.some(item => item.placeName === venue), at).toBe(false);
  }
});
