import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

type Options = { minutes?: number; free?: boolean; company?: string; youngestAge?: number };
function zumba(slot = "2026-12-28T17:30", { minutes = 120, free = false, company = "family", youngestAge }: Options = {}) {
  const now = new Date(slot + ":00-05:00");
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read({
    areaId: "yonkers", origin: { lat: 40.9347, lon: -73.8999 }, travelMode: "walk",
    company, youngestAge, eventsOnly: true,
    taste: [{ interest: "sports", weight: 0.8 }], windowMinutes: minutes,
    backBy: new Date(+now + minutes * 60000).toISOString(),
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  const cards = items.filter(i => i.placeName === "Riverfront Library" && i.name.includes("Zumba"));
  if (cards.length) expect(items.slice(0, 3)).toContain(cards[0]);
  return cards;
}

it("offers one Riverfront dance class with the family's entry and cost to check", () => {
  const cards = zumba(undefined, { youngestAge: 7 });
  expect(cards).toHaveLength(1);
  const card = cards[0]!;
  expect(card).toMatchObject({
    name: expect.stringContaining("Solyaris Ledesma"), status: "check_first",
    price: { kind: "unknown" }, ageLimit: null,
    event: { startsAt: "2026-12-28T23:00:00.000Z", endsAt: "2026-12-28T23:45:00.000Z", lateEntry: false },
  });
  expect(card.copy.sentence).toContain("Community Room");
  expect(card.copy.sentence).toContain("caregiver aged 13+");
  expect(card.copy.sentence).toContain("914-375-7940");
  expect(card.caveats.map(c => c.code)).toContain("ADMISSION_UNKNOWN");
  expect(zumba(undefined, { free: true })).toEqual([]);
});

it("keeps the class for families and respects the library's supervision rule for solo visits", () => {
  expect(zumba()).toHaveLength(1);
  for (const company of ["alone", "friends", "date"]) expect(zumba(undefined, { company })).toEqual([]);
  expect(zumba(undefined, { company: "friends", youngestAge: 27 })).toEqual([]);
  expect(zumba(undefined, { company: "alone", youngestAge: 7 })).toEqual([]);
  expect(zumba(undefined, { company: "alone", youngestAge: 9 })).toHaveLength(1);
});

it("requires time to walk there, finish class and return, without assuming another Monday", () => {
  expect(zumba("2026-12-28T17:30", { minutes: 75 })).toEqual([]);
  expect(zumba("2026-12-28T17:59")).toEqual([]);
  expect(zumba("2026-12-28T18:45")).toEqual([]);
  expect(zumba("2027-01-04T17:30")).toEqual([]);
});
