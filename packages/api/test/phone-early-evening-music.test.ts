import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function picks(at: string, windowMinutes: number, overrides: Partial<RecommendationRequest>) {
  const now = new Date(at + ":00-05:00");
  return search({
    areaId: "les", travelMode: "walk", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    youngestAge: 25, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }],
    ...overrides,
  }, now, [], policies, false).items;
}

it.each([
  {
    at: "2026-12-27T20:15", late: "2026-12-27T20:40", otherDate: "2026-12-28T20:15", window: 90,
    options: { origin: { lat: 40.7307, lon: -73.9895 }, company: "date", maxCents: 1500 },
    artist: "Gabriel Hermida", source: "front-lounge-anyway-stories",
    start: "2026-12-28T01:30:00.000Z", end: "2026-12-28T03:30:00.000Z",
    finishBy: "2026-12-28T02:35:00.000Z", usefulMinutes: 65, tip: "No cover in the front lounge",
  },
  {
    at: "2026-12-29T18:40", late: "2026-12-29T19:10", otherDate: "2026-12-28T18:40", window: 90,
    options: { origin: { lat: 40.7128, lon: -74.001 }, company: "friends", maxCents: 1800 },
    artist: "Fabulous Faustones", source: "live-music-fabulous-faustones-2",
    start: "2026-12-30T00:00:00.000Z", end: "2026-12-30T03:00:00.000Z",
    finishBy: "2026-12-30T00:55:00.000Z", usefulMinutes: 55, tip: "for the cover, any minimum",
  },
] as const)("fits a short $artist visit with the cost and entry still to check", ({
  at, late, otherDate, window, options: { origin, company, maxCents }, artist, source, start, end, finishBy, usefulMinutes, tip,
}) => {
  const options = { origin, company, budget: { kind: "max", maxCents, currency: "USD" } } as const;
  const gig = picks(at, window, options)[0];
  expect(gig).toMatchObject({
    name: expect.stringContaining(artist), status: "check_first", price: { kind: "unknown" },
    event: { startsAt: start, endsAt: end, lateEntry: null },
    timing: { finishBy, usefulMinutes },
    actions: { websiteUrl: expect.stringContaining(source) },
  });
  expect(gig?.copy.sentence).toContain(tip);
  expect(gig?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(gig?.reasons.some(reason => reason.code === "FITS_BUDGET")).toBe(false);

  const broad = picks(at, window, { ...options, eventsOnly: false, categories: [] });
  expect(broad[0]?.status).toBe("ready");
  expect(broad.some(item => item.id === gig?.id)).toBe(true);
  for (const items of [picks(late, window, options), picks(otherDate, window, options), picks(at, 45, options),
    picks(at, window, { ...options, budget: { kind: "free" } })]) {
    expect(items.some(item => item.name.includes(artist))).toBe(false);
  }
});
