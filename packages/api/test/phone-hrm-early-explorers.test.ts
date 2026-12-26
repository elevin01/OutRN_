import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const museum = "Hudson River Museum";
const explorer = "Read and play with little kids at Early Explorers";
const backpacks = "Try gallery bingo with a Hudson River Museum family backpack";

function nearby(at: string, { youngestAge = 5, company = "family", maxCents = 1500, allPages = false } = {}) {
  const now = new Date(at + "-05:00");
  const read = (body: unknown) => search(body, now, [], policies, false);
  let page = read({
    areaId: "yonkers", origin: { lat: 40.950, lon: -73.895 }, travelMode: "walk",
    company, youngestAge, windowMinutes: 120, mood: "culture",
    taste: [{ interest: "museums", weight: 1 }],
    budget: maxCents === 0 ? { kind: "free" } : { kind: "max", maxCents, currency: "USD" },
  });
  const items = [...page.items];
  while (allPages && page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  return items;
}

it.each(["2026-12-26", "2026-12-27", "2027-01-02", "2027-01-03"])(
  "puts the dated %s play space on page one as the only museum pick for this family",
  (day) => {
    const museumPicks = nearby(day + "T13:20").filter(item => item.placeName === museum);
    expect(museumPicks).toHaveLength(1);
    const [pick] = museumPicks;
    expect(pick).toMatchObject({
      name: explorer, status: "check_first",
      price: { kind: "paid", minCents: 1500, maxCents: 1500, per: "person" },
      event: { startsAt: day + "T17:00:00.000Z", endsAt: day + "T21:00:00.000Z", dropIn: true, lateEntry: true },
      timing: { arriveAt: day + "T18:33:00.000Z" },
      actions: { websiteUrl: "https://www.hrm.org/events/early-explorers/" },
    });
    expect(pick?.copy.sentence).toContain("With a caregiver");
    expect(pick?.copy.sentence).toContain("ages 0–5 in the Greene Education Center");
    expect(pick?.copy.sentence).toContain("$8 ages 3–18, free under 3");
    expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  },
);

it("keeps the backpack for older children and a general museum visit for adults", () => {
  const at = "2027-01-02T13:20";
  const museumPicks = (options: Parameters<typeof nearby>[1]) =>
    nearby(at, options).filter(item => item.placeName === museum).map(item => item.name);
  expect(museumPicks({ youngestAge: 6 })).toEqual([backpacks]);
  expect(museumPicks({ company: "date", youngestAge: 24 })).toEqual([museum]);
});

it("respects the cap, the time needed to visit and the selected weekends", () => {
  const at = "2027-01-02T13:20";
  for (const maxCents of [0, 1499]) {
    expect(nearby(at, { maxCents }).some(item => item.name === explorer)).toBe(false);
  }
  for (const other of ["2027-01-01T13:20", "2027-01-02T15:10", "2027-01-04T13:20"]) {
    expect(nearby(other).some(item => item.name === explorer), other).toBe(false);
  }
});

it.each([0, 5])("does not direct an unaccompanied %s-year-old to the families' play space", youngestAge => {
  expect(nearby("2027-01-02T13:20", { company: "alone", youngestAge, allPages: true })
    .some(item => item.name === explorer)).toBe(false);
});
