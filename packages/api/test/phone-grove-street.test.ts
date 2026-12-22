import { describe, expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const venue = "Arthur’s Tavern";

function music(local: string, cap = 25) {
  const now = new Date("2026-12-" + local + ":00-05:00");
  const request = {
    areaId: "les", origin: { lat: 40.72578, lon: -73.99656 }, travelMode: "walk", // Houston and Broadway
    company: "friends", youngestAge: 24, windowMinutes: 240, eventsOnly: true,
    mood: "culture", taste: [{ interest: "live_music", weight: 1 }],
    budget: cap ? { kind: "max", maxCents: cap * 100, currency: "USD" } : { kind: "free" },
  };
  const page = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let response = page(request);
  const items = [...response.items];
  while (response.page.nextCursor) {
    response = page({ cursor: response.page.nextCursor });
    items.push(...response.items);
  }
  const set = items.find(item => item.placeName === venue);
  if (set) expect(items.slice(0, 3)).toContain(set);
  return set;
}

describe("walking to a Grove Street jazz set", () => {
  it.each([
    ["26T18:15", "Axel Tosca", "27T00:00", "27T02:30"],
    ["27T14:45", "Charlie Apicella", "27T20:30", "27T23:00"],
    ["28T16:15", "Anthony Bolden", "28T22:00", "28T23:30"],
    ["28T18:15", "Stompers", "29T00:00", "29T02:30"],
    ["29T16:15", "Tomohiro Mori", "29T22:00", "29T23:30"],
    ["30T18:15", "Xiomara Laugart", "31T00:00", "31T02:30"],
  ])("keeps the set time and minimum spend for %s", (time, artist, start, end) => {
    const gig = music(time);
    expect(gig).toMatchObject({
      name: expect.stringContaining(artist), status: "check_first",
      event: { startsAt: "2026-12-" + start + ":00.000Z", endsAt: "2026-12-" + end + ":00.000Z" },
      price: { minCents: 1500, maxCents: null },
    });
    expect(gig?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
    expect(gig?.copy.sentence).toContain("$15 minimum per person per set");
    expect(gig?.copy.sentence).toContain("Cash only");
  });

  it("respects the minimum, reachable start and actual dates even for a no-cover room", () => {
    expect(music("27T14:45", 14)).toBeUndefined();
    expect(music("27T15:29")).toBeUndefined();
    expect(music("28T18:15", 0)).toBeUndefined();
    expect(music("28T18:15", 14)).toBeUndefined();
    expect(music("28T18:59")).toBeUndefined();
    expect(music("21T18:15")).toBeUndefined();
  });
});
