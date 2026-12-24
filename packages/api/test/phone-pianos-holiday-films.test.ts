import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function movies(day: number, time = "19:30", youngestAge = 24, returnTime = "23:00") {
  const at = new Date(`2026-12-${day}T${time}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.721, lon: -73.988 }, travelMode: "walk",
    company: "friends", youngestAge, mood: "culture", categories: ["cinema"], eventsOnly: true, windowMinutes: 210,
    budget: { kind: "free" }, taste: [{ interest: "film", weight: 1 }],
    backBy: new Date(`2026-12-${day}T${returnTime}:00-05:00`).toISOString(),
  }, at, [], policies, false)).items;
}

it.each([
  [24, "Watch Die Hard at Pianos", "die-hard-xmas-screening-free", 132],
  [25, "Watch Die Hard 2 at Pianos", "die-hard-xmas-day-movie-screening-free", 124],
] as const)("names the Dec %i screening while preserving free entry pricing and the 21+ check", (day, name, slug, runtime) => {
  const item = movies(day)[0];
  expect(item).toMatchObject({
    name, status: "check_first", price: { kind: "free" }, ageLimit: { minAge: 21 },
    actions: { websiteUrl: `https://posh.vip/e/${slug}` },
    event: { startsAt: `2026-12-${day + 1}T01:00:00.000Z`, endsAt: null, lateEntry: false },
  });
  expect(item?.copy.sentence).toContain(`${runtime} min film`);
  expect(item?.copy.sentence).toContain("Bring physical ID");
  expect(item?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["ADMISSION_UNCONFIRMED", "HOURS_APPROXIMATE"]));
  expect(movies(day, "19:30", 20).map(item => item.name)).not.toContain(name);
  expect(movies(day, "19:30", 24, "22:15").map(item => item.name)).not.toContain(name);
  expect(movies(day, "20:01").map(item => item.name)).not.toContain(name);
});
