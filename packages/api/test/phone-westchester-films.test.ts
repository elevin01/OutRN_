import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const film = {
  eventsOnly: true,
  categories: ["cinema"],
  taste: [{ interest: "film", weight: 0.8 }],
  travelMode: "walk",
};

function pages(at: Date, body: Record<string, unknown>) {
  let page = RecommendationResponse.parse(search({ ...film, ...body }, at, [], policies, false));
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = RecommendationResponse.parse(search({ cursor: page.page.nextCursor }, at, [], policies, false));
    items.push(...page.items);
  }
  return items;
}

const bronxville = { areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, company: "date" };
const ridgeHill = { areaId: "yonkers", origin: { lat: 40.9668, lon: -73.8571 }, company: "family", youngestAge: 7 };

it("offers the named Bronxville movie at its published time without assuming a finish, price or seats", () => {
  const at = new Date("2026-12-23T17:00:00-05:00");
  const plan = { ...bronxville, windowMinutes: 300, budget: { kind: "max", maxCents: 3000, currency: "USD" } };
  const picks = pages(at, plan);
  const movie = picks.find(i => i.name.includes("Avengers: Doomsday"));
  expect(picks.slice(0, 3)).toContain(movie);
  expect(movie).toMatchObject({
    placeName: "The Picture House", status: "check_first", price: { kind: "unknown" }, ageLimit: null,
    event: { startsAt: "2026-12-23T22:45:00.000Z", endsAt: null, lateEntry: false },
    actions: { websiteUrl: "https://www.thepicturehouse.org/bronxville/movie/avengers-doomsday/" },
  });
  expect(movie?.copy.sentence).toContain("PG-13");
  expect(movie?.copy.sentence).toContain("165 min");
  expect(movie?.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["HOURS_APPROXIMATE", "PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  const fixedBackBy = new Date(+at + 210 * 60_000).toISOString();
  expect(pages(at, { ...plan, backBy: fixedBackBy }).some(i => i.name.includes("Avengers: Doomsday"))).toBe(false);
  expect(pages(at, { ...plan, budget: { kind: "free" } }).some(i => i.name.includes("Avengers: Doomsday"))).toBe(false);
  expect(pages(new Date("2026-12-23T17:44:00-05:00"), plan).some(i => i.name.includes("Avengers: Doomsday"))).toBe(false);
  expect(pages(new Date("2026-12-24T17:00:00-05:00"), plan).some(i => i.name.includes("Avengers: Doomsday"))).toBe(false);
});

it("offers a dated PG screening at Ridge Hill while keeping price, seats and finish unconfirmed", () => {
  const plan = { ...ridgeHill, windowMinutes: 180, budget: { kind: "max", maxCents: 2500, currency: "USD" } };
  const at = new Date("2026-12-23T15:15:00-05:00");
  const picks = pages(at, plan);
  const movie = picks.find(i => i.name.includes("The Angry Birds Movie 3"));
  expect(picks.slice(0, 3)).toContain(movie);
  expect(movie).toMatchObject({
    placeName: "Showcase Cinema de Lux Ridge Hill", status: "check_first", price: { kind: "unknown" }, ageLimit: null,
    event: { startsAt: "2026-12-23T20:40:00.000Z", endsAt: null, lateEntry: false },
  });
  expect(movie?.copy.sentence).toContain("confirm showtime, price and seats");
  expect(movie?.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["HOURS_APPROXIMATE", "PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(pages(at, { ...plan, budget: { kind: "free" } }).some(i => i.name.includes("Angry Birds"))).toBe(false);
  expect(pages(new Date("2026-12-23T15:41:00-05:00"), plan).some(i => i.name.includes("Angry Birds"))).toBe(false);
  expect(pages(new Date("2026-12-26T15:15:00-05:00"), plan).some(i => i.name.includes("Angry Birds"))).toBe(false);
});

it.each([
  ["2026-12-24T15:15:00-05:00", "2026-12-24T20:40:00.000Z", "family", 7, 2500],
  ["2026-12-25T17:45:00-05:00", "2026-12-25T23:15:00.000Z", "friends", 23, 3000],
])("finds a reachable holiday movie at %s without implying ticket availability", (at, startsAt, company, youngestAge, maxCents) => {
  const now = new Date(at);
  const plan = {
    ...ridgeHill, company, youngestAge, travelMode: "drive", mood: "culture", windowMinutes: 180,
    origin: company === "family" ? ridgeHill.origin : { lat: 40.944, lon: -73.853 },
    backBy: new Date(+now + 180 * 60_000).toISOString(),
    budget: { kind: "max", maxCents, currency: "USD" },
  };
  const [movie] = pages(now, plan);
  expect(movie).toMatchObject({
    name: "Film: The Angry Birds Movie 3", status: "check_first", placeName: "Showcase Cinema de Lux Ridge Hill",
    price: { kind: "unknown" }, ageLimit: null,
    event: { startsAt, endsAt: null, lateEntry: false },
  });
  expect(movie?.copy.sentence).toContain("PG, 98 min film");
  expect(movie?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(movie?.caveats.map(c => c.code)).toEqual(expect.arrayContaining([
    "ADMISSION_UNCONFIRMED", "PRICE_UNKNOWN", "HOURS_APPROXIMATE",
  ]));
  expect(pages(now, { ...plan, budget: { kind: "free" } })).toEqual([]);
  expect(pages(now, { ...plan, backBy: new Date(Date.parse(startsAt) + 120 * 60_000).toISOString() })).toEqual([]);
  expect(pages(new Date(Date.parse(startsAt) - 60_000), plan)).toEqual([]);
});

it("uses Dune's film runtime plus a planning allowance, with no inferred repeat", () => {
  const plan = { ...bronxville, windowMinutes: 270, budget: { kind: "max", maxCents: 2500, currency: "USD" } };
  const at = new Date("2026-12-22T17:50:00-05:00");
  const film = pages(at, plan).find(i => i.name.includes("Dune: Part Three"));
  expect(film).toMatchObject({
    event: { startsAt: "2026-12-22T23:15:00.000Z", endsAt: null, lateEntry: false },
    status: "check_first", ageLimit: null,
  });
  expect(film?.copy.sentence).toContain("150 min");
  expect(pages(new Date("2026-12-23T17:50:00-05:00"), plan).some(i => i.name.includes("Dune: Part Three"))).toBe(false);
});

it("offers a reachable Christmas Day screening near Alamo with the theater's separate age rules", () => {
  const at = new Date("2026-12-25T16:10:00-05:00");
  const plan = {
    areaId: "yonkers", origin: { lat: 40.959, lon: -73.845 }, company: "family", youngestAge: 8,
    travelMode: "drive", windowMinutes: 235, budget: { kind: "max", maxCents: 2500, currency: "USD" },
  };
  const dune = (when: Date, overrides: Record<string, unknown> = {}) =>
    pages(when, { ...plan, ...overrides }).find(item => item.name === "Film: Dune: Part Three");
  const movie = dune(at);
  expect(movie).toMatchObject({
    placeName: "Alamo Drafthouse Yonkers", status: "check_first", price: { kind: "unknown" },
    ageLimit: { minAge: 6 },
    event: { startsAt: "2026-12-25T21:45:00.000Z", endsAt: null, lateEntry: false },
  });
  expect(movie?.copy.sentence).toContain("under 18 with an adult");
  expect(movie?.caveats.map(c => c.code)).toEqual(expect.arrayContaining([
    "HOURS_APPROXIMATE", "PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED", "FILM_RATING_ADVISORY",
  ]));
  const broad = RecommendationResponse.parse(search({ ...plan, mood: "culture", taste: film.taste }, at, [], policies, false));
  expect(broad.items.map(item => item.name)).toEqual(["Film: The Angry Birds Movie 3", movie?.name]);
  expect(dune(at, { youngestAge: 5 })).toBeUndefined();
  expect(dune(at, { company: "alone", youngestAge: 17 })).toBeUndefined();
  expect(dune(at, { budget: { kind: "free" } })).toBeUndefined();
  expect(dune(at, { backBy: "2026-12-26T00:19:00.000Z" })).toBeUndefined();
  expect(dune(new Date("2026-12-25T16:44:00-05:00"))).toBeUndefined();
  const evening = new Date("2026-12-25T18:10:00-05:00");
  expect(pages(evening, { ...plan, company: "date", youngestAge: 21, windowMinutes: 215 })[0]).toMatchObject({
    name: "Film: Jumanji: Open World", status: "check_first", price: { kind: "unknown" },
    event: { startsAt: "2026-12-25T23:45:00.000Z", endsAt: null },
  });
});

it("reserves room for a personal movie pick among diverse feasible outings without narrowing to cinemas", () => {
  const taste = [{ interest: "film", weight: 0.8 }];
  const budget = { kind: "max", maxCents: 2500, currency: "USD" };
  const cases = [
    { ...bronxville, at: "2026-12-22T17:10:00-05:00", windowMinutes: 300, youngestAge: 26, name: "Avengers: Doomsday" },
    { ...ridgeHill, origin: { lat: 40.955, lon: -73.854 }, at: "2026-12-23T14:55:00-05:00", windowMinutes: 210, name: "Angry Birds" },
    { ...ridgeHill, areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, at: "2026-12-23T14:30:00-05:00", windowMinutes: 240, name: "Angry Birds" },
  ];
  for (const { at, name, ...plan } of cases) {
    const items = RecommendationResponse.parse(search({
      ...plan, taste, budget, travelMode: "drive",
    }, new Date(at), [], policies, false)).items;
    expect(items).toHaveLength(3);
    expect(items.find(i => i.name.includes(name))).toMatchObject({ status: "check_first" });
    expect(items.some(i => i.status === "ready")).toBe(true);
  }
});

it("puts age-fitting ideas ahead of a PG-13 taste match for a young child without calling it an admission limit", () => {
  const at = new Date("2026-12-23T16:30:00-05:00");
  const request = {
    areaId: "bronxville", origin: { lat: 40.941, lon: -73.835 }, windowMinutes: 360,
    travelMode: "drive", company: "family", budget: { kind: "max", maxCents: 5000, currency: "USD" },
    mood: "culture", taste: [{ interest: "film", weight: 1 }],
  };
  const young = RecommendationResponse.parse(search({ ...request, youngestAge: 4 }, at, [], policies, false)).items;
  expect(young.map(i => i.name)).toEqual([
    "Bronxville Public Library", "Film: The Angry Birds Movie 3", "Gather Paper & Clay",
  ]);

  // An explicit movie search keeps the advisory film available, after the age-fitting PG option.
  const films = pages(at, { ...request, youngestAge: 4 });
  const movie = films.find(i => i.name.includes("Avengers: Doomsday"));
  expect(films[0]?.name).toContain("The Angry Birds Movie 3");
  expect(movie).toMatchObject({ status: "check_first", ageLimit: null });
  expect(movie?.caveats).toContainEqual(expect.objectContaining({
    code: "FILM_RATING_ADVISORY",
    text: "check that the film’s rating suits the youngest person going",
  }));

  const teen = pages(at, { ...request, youngestAge: 13 });
  const teenMovie = teen.find(i => i.name.includes("Avengers: Doomsday"));
  expect(teenMovie).toBeDefined();
  expect(teenMovie?.caveats.map(c => c.code)).not.toContain("FILM_RATING_ADVISORY");
});
