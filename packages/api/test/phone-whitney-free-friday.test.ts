import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Whitney Museum of American Art";

async function choices(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = overrides.windowMinutes ?? 85;
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7399, lon: -74.0076 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "family", youngestAge: 10, eventsOnly: true,
    budget: { kind: "free" }, taste: [{ interest: "art", weight: 1 }], ...overrides,
  };
  const response = await handler(policies, async () => [], () => now)(new Request(
    "https://example.test/v1/recommendations", { method: "POST", body: JSON.stringify(request) },
  ));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["18:49", "Roy Lichtenstein", 5, "00:00", "00:20"],
  ["19:49", "Minnie Evans", 8, "01:00", "01:20"],
  ["20:05", "Minnie Evans", 8, "01:30", "01:50"],
] as const)("fits the next free Whitney tour at %s without promising a spot", async (at, artist, floor, start, finish) => {
  const { items, request } = await choices(`2027-01-01T${at}`);
  const [card] = items;
  expect(card).toMatchObject({
    name: `See ${artist}’s art on a short Whitney tour`, placeName: venue,
    status: "check_first", price: { kind: "free", evidence: "published" },
    timing: { finishBy: `2027-01-02T${finish}:00.000Z` },
    event: { startsAt: `2027-01-02T${start}:00.000Z`, endsAt: null, lateEntry: null },
    copy: { action: "Book" },
    actions: { websiteUrl: "https://whitney.org/visit/free-admission/free-friday-nights" },
  });
  expect(card?.event?.dropIn).toBeUndefined();
  expect(card?.copy.sentence).toContain(`Floor ${floor}. Get a free museum ticket. The 15–20 min tour has 20 first-come spots.`);
  expect(card?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["ADMISSION_UNCONFIRMED", "HOURS_APPROXIMATE"]));
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
  expect(items.filter(item => item.placeName === venue)).toHaveLength(1);
});

it("fits a partial January 8 DJ visit while preserving the posted 6pm opening", async () => {
  const { items, request } = await choices("2027-01-08T17:35", {
    company: "friends", youngestAge: 26, windowMinutes: 100, taste: [{ interest: "nightlife", weight: 1 }],
  });
  const pick = items[0];
  expect(pick).toMatchObject({
    name: "Hear Kieren Taylor open the Whitney’s Friday DJ night", placeName: venue,
    status: "check_first", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2027-01-08T23:00:00.000Z", endsAt: "2027-01-09T03:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://whitney.org/events/dj-sets-kieren-taylor-astro-raw" },
  });
  expect(pick?.event?.dropIn).toBeUndefined();
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(pick?.copy.sentence).toContain("Lobby sets start at 6pm (Kieren Taylor) and 8pm (Astro Raw). Get a free museum ticket.");
  expect(Date.parse(pick!.timing.finishBy) + pick!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("omits unverified dates and late or too-short visits", async () => {
  const adult = { company: "alone", youngestAge: 26 } as const;
  const scenarios: [string, Partial<RecommendationRequest>?][] = [
    ["2027-01-01T17:40", { windowMinutes: 65 }],
    ["2027-01-01T18:49", { windowMinutes: 30 }],
    ["2027-01-01T20:30"],
    ["2027-01-02T19:35"],
    ["2027-01-08T17:55", adult],
    ["2027-01-08T19:35", adult],
    ["2027-01-09T17:35", adult],
    ["2027-01-15T17:35", adult],
  ];
  for (const [at, options] of scenarios) {
    const { items } = await choices(at, options);
    expect(items.some(item => item.placeName === venue), at).toBe(false);
  }
});
