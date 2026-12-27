import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const museum = "Museum of Chinese in America";
const gallery = "The Drawing Center";
function art(at: string, maxCents: number, eventsOnly = false, windowMinutes = 180) {
  const now = new Date(at + ":00-05:00");
  let page = RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.719, lon: -73.997 }, travelMode: "walk",
    company: "family", youngestAge: 6, mood: "culture", taste: [{ interest: "art", weight: 1 }],
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(), eventsOnly,
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, now, [], policies, false));
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = RecommendationResponse.parse(search({ cursor: page.page.nextCursor }, now, [], policies, false));
    items.push(...page.items);
  }
  return items;
}

it("offers Ed Young’s illustrations but does not price a whole family as children or residents", () => {
  const at = "2026-12-26T13:00";
  const pick = art(at, 1500).find(i => i.name === museum)!;
  expect(pick).toMatchObject({ status: "check_first", price: { minCents: 1500 } });
  expect(pick.copy.sentence).toContain("The House Baba Built");
  for (const budget of [0, 1400]) expect(art(at, budget).some(i => i.name === museum)).toBe(false);
});

it("keeps the free drawing exhibition out of the holiday break and ends both guides after Jan 24", () => {
  const free = (at: string) => art(at, 0).find(i => i.name === gallery);
  expect(free("2026-12-23T13:00")).toMatchObject({ price: { kind: "free" } });
  expect(free("2026-12-26T13:00")).toBeUndefined();
  expect(free("2027-01-02T13:00")).toBeDefined();
  expect(free("2027-01-24T13:00")).toBeDefined();
  for (const at of ["2026-12-24T12:00", "2026-12-25T12:00", "2027-01-01T13:00", "2027-01-27T13:00"]) {
    expect(art(at, 1500).filter(i => [museum, gallery].includes(i.name))).toEqual([]);
  }
});

it("offers The Drawing Center in a free wheelchair-accessible gallery search during published hours", () => {
  const searchFromWooster = (at: string) => {
    const now = new Date(at + ":00-05:00");
    return RecommendationResponse.parse(search({
      areaId: "les", origin: { lat: 40.72245, lon: -74.002906 }, travelMode: "walk",
      company: "family", youngestAge: 8, windowMinutes: 80,
      backBy: new Date(+now + 80 * 60_000).toISOString(),
      categories: ["gallery"], features: ["wheelchair"], budget: { kind: "free" },
    }, now, [], policies, false)).items;
  };
  for (const at of ["2027-01-02T13:00", "2027-01-06T13:00"]) {
    const [pick] = searchFromWooster(at);
    expect(pick).toMatchObject({
      name: gallery, status: "ready", price: { kind: "free" },
      features: expect.arrayContaining([expect.objectContaining({ id: "wheelchair" })]),
    });
    expect(pick?.copy.sentence).toContain("Form, Shadow, Motion");
  }
  expect(searchFromWooster("2027-01-01T13:00").some(item => item.name === gallery)).toBe(false);
  expect(searchFromWooster("2027-01-27T13:00").some(item => item.name === gallery)).toBe(false);
});

it("lists Yu Rong’s print workshop once, with museum admission, space and return time checked", () => {
  const at = "2027-01-09T13:25";
  const workshop = art(at, 1500, true).find(i => i.placeName === museum)!;
  expect(workshop).toMatchObject({
    status: "check_first", price: { minCents: 1500 },
    event: { startsAt: "2027-01-09T19:00:00.000Z", endsAt: "2027-01-09T21:00:00.000Z", lateEntry: false },
  });
  expect(workshop.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
  for (const picks of [art(at, 0, true), art(at, 1500, true, 120), art("2027-01-09T14:01", 1500, true),
    art("2027-01-16T13:25", 1500, true)]) {
    expect(picks.some(i => i.placeName === museum)).toBe(false);
  }
});
