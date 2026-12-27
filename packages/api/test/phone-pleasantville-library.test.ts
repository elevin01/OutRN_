import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const library = "Mount Pleasant Public Library";
const mahjong = "Play mahjong with a group at Mount Pleasant Library";
const gameNight = "Play Rummikub or try adult coloring at Mount Pleasant Library";
const playdate = "Play with blocks and puppets at a library playdate";
const crafts = "Make a seasonal craft with the kids at Crafterday";

async function visit(at: string, windowMinutes: number, request: Partial<RecommendationRequest>) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.org/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "pleasantville", origin: { lat: 41.136, lon: -73.788 },
      travelMode: "walk", eventsOnly: true, budget: { kind: "free" },
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      ...request,
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("fits both adult game nights into short walks with a firm return and leaves entry unconfirmed", async () => {
  const request = { company: "friends", youngestAge: 27, taste: [{ interest: "games", weight: 1 }] };
  const [first] = await visit("2026-12-28T17:55", 95, { ...request, categories: ["activity"] });
  expect(first).toMatchObject({
    name: mahjong, placeName: library, status: "check_first", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2026-12-28T23:15:00.000Z", endsAt: "2026-12-29T01:30:00.000Z", lateEntry: null },
    timing: { usefulMinutes: 66, finishBy: "2026-12-29T00:21:00.000Z" },
  });
  expect(first?.copy.sentence).toContain("Bring a current mahjong card.");
  expect(first?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");

  const [second] = await visit("2026-12-29T18:18", 80, request);
  expect(second).toMatchObject({
    name: gameNight, placeName: library, status: "check_first", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2026-12-29T23:30:00.000Z", endsAt: "2026-12-30T01:30:00.000Z", lateEntry: null },
    timing: { usefulMinutes: 59, finishBy: "2026-12-30T00:29:00.000Z" },
  });
  expect(second?.copy.sentence).toContain("Coloring supplies provided.");
  expect(second?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");

  const family = await visit("2026-12-28T17:55", 95, { company: "family", youngestAge: 6 });
  expect(family.some(item => item.name === mahjong)).toBe(false);
  const late = await visit("2026-12-29T20:05", 110, request);
  expect(late.some(item => item.name === gameNight)).toBe(false);
});

it("finds the free toddler playdate within its published age range with a caregiver", async () => {
  const [first] = await visit("2027-01-08T11:08", 72, { company: "family", youngestAge: 3 });
  expect(first).toMatchObject({
    name: playdate, placeName: library, status: "ready", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2027-01-08T16:00:00.000Z", endsAt: "2027-01-08T17:00:00.000Z", dropIn: true, lateEntry: true },
    timing: { usefulMinutes: 43, finishBy: "2027-01-08T17:00:00.000Z" },
  });
  expect(first?.copy.sentence).toContain("Ages 1–5 with a caregiver");
  for (const age of [0, 6]) {
    const items = await visit("2027-01-08T11:08", 72, { company: "family", youngestAge: age });
    expect(items.some(item => item.name === playdate)).toBe(false);
  }
  const alone = await visit("2027-01-08T11:08", 72, { company: "alone", youngestAge: 4 });
  expect(alone.some(item => item.name === playdate)).toBe(false);
});

it("offers the January family craft drop-in inside its listing and return window", async () => {
  const request = { company: "family", youngestAge: 7, categories: ["activity"], taste: [{ interest: "art", weight: 1 }] };
  const [first] = await visit("2027-01-09T14:12", 73, request);
  expect(first).toMatchObject({
    name: crafts, placeName: library, status: "ready", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2027-01-09T19:00:00.000Z", endsAt: "2027-01-09T21:00:00.000Z", dropIn: true, lateEntry: true },
    timing: { usefulMinutes: 55, finishBy: "2027-01-09T20:16:00.000Z" },
  });
  expect(first?.copy.sentence).toContain("supplies and books provided");
  expect(first?.copy.sentence).toContain("Keep children who need supervision with a caregiver.");
  for (const at of ["2027-01-09T15:45", "2027-01-09T16:00", "2027-01-16T14:12"]) {
    const items = await visit(at, 73, request);
    expect(items.some(item => item.name === crafts)).toBe(false);
  }
  // The library advises against leaving elementary-age children alone; the solo guard is not an admission age.
  for (const age of [0, 4, 7, 11]) {
    const alone = await visit("2027-01-09T14:12", 73, { company: "alone", youngestAge: age });
    expect(alone.some(item => item.name === crafts)).toBe(false);
  }
  const teen = await visit("2027-01-09T14:12", 73, { company: "alone", youngestAge: 14 });
  expect(teen.some(item => item.name === crafts)).toBe(true);
  const date = await visit("2027-01-09T14:12", 73, { company: "date", youngestAge: 27 });
  expect(date.some(item => item.name === crafts)).toBe(false);
});
