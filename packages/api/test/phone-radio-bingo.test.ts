import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function bingo(slot: string, windowMinutes = 180, youngestAge = 24) {
  const now = new Date("2026-12-" + slot + ":00-05:00");
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read({
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 },
    travelMode: "walk", eventsOnly: true, company: "friends", youngestAge, windowMinutes,
    budget: { kind: "free" }, taste: [{ interest: "games", weight: 1 }],
    categories: ["bowling", "arcade", "activity"],
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  const game = items.find(i => i.placeName === "Ron Blacks Beer Hall" && i.name.includes("Radio Bingo"));
  if (game) expect(items.slice(0, 3)).toContain(game);
  return game;
}

it("shows Christmas Eve Radio Bingo under Games & play with entry and holiday hours to check", () => {
  const game = bingo("24T19:15")!;
  expect(game).toMatchObject({
    status: "check_first", price: { kind: "free" }, ageLimit: { evidence: "estimate" },
    event: { startsAt: "2026-12-25T01:00:00.000Z", endsAt: "2026-12-25T03:00:00.000Z" },
  });
  expect(game.caveats.map(c => c.code)).toContain("ADMISSION_UNKNOWN");
  expect(game.interests).toContain("games");
  expect(game.interests).not.toContain("live_music");
  expect(game.copy.sentence).toContain("914-358-5811");
  expect(game.copy.sentence).toContain("Christmas Eve");
});

it("requires the whole dated game and avoids a late arrival or an inferred repeat", () => {
  expect(bingo("24T19:15", 180, 16)).toBeUndefined();
  expect(bingo("24T19:15", 120)).toBeUndefined();
  expect(bingo("24T19:59")).toBeUndefined();
  expect(bingo("24T22:00")).toBeUndefined();
  expect(bingo("31T19:15")).toBeUndefined();
});
