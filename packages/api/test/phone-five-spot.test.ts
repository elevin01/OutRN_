import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function jazz(slot: string, maxCents = 2500) {
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const request = {
    areaId: "les", origin: { lat: 40.7245, lon: -73.988 }, travelMode: "walk",
    windowMinutes: 180, company: "friends", youngestAge: 24, eventsOnly: true,
    mood: "culture", taste: [{ interest: "live_music", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  };
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read(request);
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  return items;
}

it.each([
  ["22T19:15", "Benjamin Sutin", "23"],
  ["23T19:15", "Noa Havakook", "24"],
])("offers the Five Spot quartet at showtime, after doors, on %s", (slot, artist, day) => {
  const show = jazz(slot).slice(0, 3).find(item => item.placeName === "Five Spot Jazz")!;
  expect(show).toMatchObject({
    name: expect.stringContaining(artist), status: "check_first",
    event: { startsAt: `2026-12-${day}T01:00:00.000Z`, endsAt: `2026-12-${day}T03:00:00.000Z` },
    price: { minCents: 2000, maxCents: null },
  });
  expect(show.copy.sentence).toContain("$20 music cover per person");
  expect(show.copy.sentence).toContain("347-855-7768");
});

it("excludes the quartet below cover, too late to reach the start or on an unlisted date", () => {
  for (const [slot, cap] of [["22T19:15", 0], ["22T19:15", 1999], ["22T19:59", 2500], ["29T19:15", 2500]] as const) {
    expect(jazz(slot, cap).some(i => i.placeName === "Five Spot Jazz")).toBe(false);
  }
});
