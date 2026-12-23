import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const request = {
  areaId: "yonkers", origin: { lat: 40.9346, lon: -73.9025 }, travelMode: "walk",
  company: "friends", youngestAge: 25, mood: "culture", windowMinutes: 210,
  eventsOnly: true, categories: ["cinema"], taste: [{ interest: "film", weight: 0.9 }],
  budget: { kind: "max", maxCents: 2000, currency: "USD" },
};
const url = "https://www.ypl.org/event/movies-your-library-best-man-holiday-122449";

function picks(overrides: Record<string, unknown> = {}, at = "2026-12-27T13:25:00-05:00") {
  return RecommendationResponse.parse(search({ ...request, ...overrides }, new Date(at), [], policies, false)).items;
}

it("offers a specific Yonkers holiday film without implying free entry or seats", () => {
  const film = picks()[0]!;
  expect(film).toMatchObject({
    name: "Film: The Best Man Holiday", placeName: "Riverfront Library", status: "check_first",
    price: { kind: "unknown" }, ageLimit: null,
    event: { startsAt: "2026-12-27T19:00:00.000Z", endsAt: "2026-12-27T21:30:00.000Z", lateEntry: false },
    actions: { websiteUrl: url },
  });
  expect(film.copy.sentence).toContain("first-floor auditorium");
  expect(film.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(film.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect(picks({ company: "family", youngestAge: 16 })).toHaveLength(0);
  const teen = picks({ company: "family", youngestAge: 16, eventsOnly: false })[0]!;
  expect(teen.name).toBe(film.name);
  expect(teen.caveats.map(c => c.code)).toContain("FILM_GUARDIAN_REQUIRED");
});

it("leaves the screening out of free-only, short-window, late-arrival and other-date searches", () => {
  const names = (items: ReturnType<typeof picks>) => items.map(i => i.name);
  const excluded = [
    picks({ budget: { kind: "free" } }),
    picks({ backBy: "2026-12-27T21:25:00.000Z" }),
    picks({}, "2026-12-27T14:00:00-05:00"),
    picks({}, "2026-12-28T13:25:00-05:00"),
  ];
  for (const items of excluded) expect(names(items)).not.toContain("Film: The Best Man Holiday");
});
