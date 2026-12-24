import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function variety(slot: string, maxCents = 2563, youngestAge = 21, backBy?: string) {
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read({
    areaId: "les", origin: { lat: 40.719, lon: -73.988 }, travelMode: "walk",
    windowMinutes: 240, company: "friends", youngestAge, eventsOnly: true,
    mood: "culture", taste: [{ interest: "theatre", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
    ...(backBy ? { backBy } : {}),
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  const shows = items.filter(i => i.placeName === "The Slipper Room");
  if (shows.length) expect(items.slice(0, 3)).toContain(shows[0]);
  return shows;
}

it.each([
  ["26T22:15", "04:00"],
  ["26T22:59", "05:15"],
  ["26T23:15", "05:15"],
])("offers one reachable variety show at %s without promising seats or a finish", (slot, start) => {
  const shows = variety(slot);
  expect(shows).toHaveLength(1);
  expect(shows[0]).toMatchObject({
    status: "check_first", ageLimit: { minAge: 21 }, price: { kind: "paid", minCents: 2563 },
    event: { startsAt: `2026-12-27T${start}:00.000Z`, endsAt: null, lateEntry: null },
  });
  expect(shows[0]!.copy.sentence).toContain("Stanton");
  expect(shows[0]!.copy.sentence).toContain("$25.63");
});

it("checks the service fee, age, travel cutoff and exact night of the ticket", () => {
  expect(variety("26T22:15", 2562)).toEqual([]);
  expect(variety("26T23:15", 0)).toEqual([]);
  expect(variety("26T23:15", 3000, 20)).toEqual([]);
  expect(variety("27T00:14")).toEqual([]);
  expect(variety("27T22:15")).toEqual([]);
});

it("distinguishes the Sunday show from doors and keeps ticket inventory and finish uncertain", () => {
  const [show] = variety("27T19:50", 3500);
  expect(show).toMatchObject({
    name: "Catch Bastard Keith and Andrea Flow at Slippery Sundays",
    status: "check_first", ageLimit: { minAge: 21 },
    price: { kind: "paid", minCents: 3075, maxCents: null },
    event: { startsAt: "2026-12-28T01:30:00.000Z", endsAt: null, lateEntry: null },
  });
  expect(show?.copy.sentence).toContain("Doors at 8pm");
  expect(show?.copy.sentence).toContain("No drink minimum");
  expect(show?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining([
    "HOURS_APPROXIMATE", "PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED",
  ]));
  expect(variety("27T19:50", 3074)).toEqual([]);
  expect(variety("27T19:50", 0)).toEqual([]);
  expect(variety("27T19:50", 3500, 20)).toEqual([]);
  expect(variety("27T19:50", 3500, 21, "2026-12-28T02:30:00.000Z")).toEqual([]);
  expect(variety("27T20:29", 3500)).toEqual([]);
  expect(variety("28T19:50", 3500)).toEqual([]);
});
