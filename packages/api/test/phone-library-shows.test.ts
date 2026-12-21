import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function family(at: string, freeOnly = false, windowMinutes = 180, youngestAge = 5) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, travelMode: "drive", windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), company: "family", youngestAge,
    mood: "culture", taste: [{ interest: "live_music", weight: 1 }], eventsOnly: true,
    budget: freeOnly ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
  }, now, [], policies, false)).items;
}

const libraryShow = expect.objectContaining({
  placeName: "White Plains Public Library", name: expect.stringMatching(/Mr\. Kurt|Turtle Dance/),
});

it.each([
  ["2026-12-28", "Mr. Kurt", "Ages 2+", "16:45"],
  ["2026-12-29", "Turtle Dance", "Ages 1–8", "17:00"],
])("shows the dated White Plains library performance on %s without assuming free entry", (date, act, ages, end) => {
  const pick = family(date + "T10:25").slice(0, 3).find(i => i.name.includes(act))!;
  expect(pick).toMatchObject({
    placeName: "White Plains Public Library", status: "check_first", ageLimit: null, price: { kind: "unknown" },
    event: { startsAt: date + "T16:00:00.000Z", endsAt: date + "T" + end + ":00.000Z", lateEntry: false },
  });
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(pick.copy.sentence).toContain(ages);
  expect(family(date + "T10:25", true)).not.toContainEqual(libraryShow);
  expect(family(date + "T10:25", false, 75)).not.toContainEqual(libraryShow);
  expect(family(date + "T10:59")).not.toContainEqual(libraryShow);
});

it("does not repeat the school break shows the following week", () => {
  expect(family("2027-01-04T10:25")).not.toContainEqual(libraryShow);
  expect(family("2027-01-05T10:25")).not.toContainEqual(libraryShow);
});

it("keeps the bubble show for possible sibling matches and skips it when everyone is older than eight", () => {
  const shows = (age: number) => family("2026-12-29T10:25", false, 180, age);
  for (const age of [0, 1, 8]) expect(shows(age)).toContainEqual(libraryShow);
  for (const age of [9, 16, 24]) expect(shows(age)).not.toContainEqual(libraryShow);
});
