import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Garden of Memory at 21 Spring Street";

async function choices(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 90;
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.722, lon: -73.9952 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "date", youngestAge: 27, eventsOnly: true, categories: ["gallery"],
    budget: { kind: "free" }, taste: [{ interest: "art", weight: 1 }], ...options,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["18:34", { company: "date" }],
  ["18:41", { company: "alone", origin: { lat: 40.7233, lon: -74.0005 }, windowMinutes: 100 }],
] satisfies [string, Partial<RecommendationRequest>][])("fits a short, free December 30 gallery reception at %s", async (at, options) => {
  const { items, request } = await choices(`2026-12-30T${at}`, options);
  const card = items[0];
  expect(card).toMatchObject({
    name: "See the Garden of Memory exhibition open in Nolita", placeName: venue, status: "check_first",
    price: { kind: "free", evidence: "published" }, ageLimit: null,
    event: { startsAt: "2026-12-31T00:00:00.000Z", endsAt: "2026-12-31T02:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://luma.com/pzvw4pqv" },
  });
  expect(card?.copy.sentence).toContain("photographs and textiles about wartime memory. Free RSVP for the 7pm opening");
  expect(card?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(card?.event?.dropIn).toBeUndefined();
  expect(Date.parse(card!.timing.arriveAt)).toBeLessThanOrEqual(Date.parse(card!.event!.startsAt));
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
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
