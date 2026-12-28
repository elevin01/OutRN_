import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Westchester Community for Ethical Culture";
const title = "Join a board-game table at White Plains Game Night";

async function games(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const windowMinutes = options.windowMinutes ?? 130;
  const request: RecommendationRequest = {
    areaId: "white_plains", origin: { lat: 41.0104, lon: -73.7637 }, travelMode: "drive",
    company: "friends", youngestAge: 26, eventsOnly: true, categories: ["activity"],
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    budget: { kind: "max", maxCents: 2500, currency: "USD" },
    taste: [{ interest: "games", weight: 1 }], ...options,
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it.each([
  ["friends", 26], ["alone", 23], ["family", 9],
] as const)("offers the dated game night to %s inside a shorter evening window", async (company, youngestAge) => {
  const items = await games("2027-01-15T17:55", { company, youngestAge });
  const first = items[0];
  expect(first).toMatchObject({
    name: title, placeName: venue, status: "check_first", price: { kind: "unknown" },
    event: { startsAt: "2027-01-15T23:30:00.000Z", endsAt: "2027-01-16T03:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://www.meetup.com/westchester-community-for-ethical-culture/events/317553993/" },
  });
  expect(first?.copy.sentence).toContain("RSVP and check cost");
  expect(first?.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(Date.parse(first!.timing.finishBy)).toBeLessThan(Date.parse("2027-01-16T01:05:00Z"));
});

it("omits the stale date, unverified repeat, late arrival, insufficient time and strict free requests", async () => {
  for (const [at, options] of [
    ["2027-01-08T17:55", {}],
    ["2027-01-22T17:55", {}],
    ["2027-01-15T18:25", {}],
    ["2027-01-15T17:55", { windowMinutes: 55 }],
    ["2027-01-15T17:55", { budget: { kind: "free" } }],
  ] satisfies Array<[string, Partial<RecommendationRequest>]>) {
    expect((await games(at, options)).map(item => item.placeName), at).not.toContain(venue);
  }
});
