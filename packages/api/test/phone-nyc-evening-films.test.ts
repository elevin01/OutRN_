import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const filmForum = { lat: 40.7284, lon: -74.0043 };
const metrograph = { lat: 40.7152, lon: -73.9910 };

async function movies(at: string, overrides: Record<string, unknown> = {}) {
  const now = new Date(at + ":00-05:00");
  const response = await handler(policies, async () => [], () => now)(new Request(
    "https://example.test/v1/recommendations", {
      method: "POST",
      body: JSON.stringify({
        areaId: "les", origin: filmForum, travelMode: "walk",
        company: "date", youngestAge: 30, windowMinutes: 150,
        backBy: new Date(+now + 150 * 60_000).toISOString(),
        eventsOnly: true, categories: ["cinema"], taste: [{ interest: "film", weight: 1 }],
        budget: { kind: "max", maxCents: 2000, currency: "USD" },
        ...overrides,
      }),
    },
  ));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("finds a $20-cap date movie at Film Forum and keeps the return and checkout costs visible", async () => {
  const [first] = await movies("2027-01-02T20:39");
  expect(first).toMatchObject({
    placeName: "Film Forum", name: "Film: Un Flic (4K restoration)", status: "check_first",
    event: { startsAt: "2027-01-03T02:00:00.000Z", endsAt: null },
    price: { kind: "paid", minCents: 1800, maxCents: 1950 },
    actions: { websiteUrl: "https://filmforum.org/film/un-flic" },
  });
  expect(first?.copy.sentence).toContain("English subtitles");
  expect(first?.copy.sentence).toContain("Check seats");
  expect(first?.plan).toContainEqual(expect.objectContaining({ kind: "back_by", at: "2027-01-03T04:09:00.000Z" }));
  const [boxOffice] = await movies("2027-01-02T20:48", {
    company: "alone", budget: { kind: "max", maxCents: 1800, currency: "USD" },
  });
  expect(boxOffice?.name).toBe("Film: Un Flic (4K restoration)");
  expect(boxOffice?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});

it("keeps the Film Forum screening out of below-base, shorter, passed and unlisted searches", async () => {
  const low = { kind: "max", maxCents: 1799, currency: "USD" };
  expect(await movies("2027-01-02T20:39", { budget: low })).toHaveLength(0);
  expect(await movies("2027-01-02T20:08")).toHaveLength(0);
  expect(await movies("2027-01-02T20:59")).toHaveLength(0);
  expect(await movies("2027-01-08T20:44")).toHaveLength(0);
});

it("offers Metrograph's short Saturday starts in sequence and respects a firm return", async () => {
  const near = { origin: metrograph };
  const [first] = await movies("2027-01-09T20:08", near);
  expect(first).toMatchObject({
    placeName: "The Metrograph", name: "Film: The Magnificent Ambersons (35mm)", status: "check_first",
    event: { startsAt: "2027-01-10T01:15:00.000Z", endsAt: null },
  });
  const [later] = await movies("2027-01-09T20:12", near);
  expect(later).toMatchObject({
    name: "Film: The Spider's Stratagem", status: "check_first",
    event: { startsAt: "2027-01-10T01:20:00.000Z", endsAt: null },
  });
  expect(await movies("2027-01-09T20:12", { ...near, backBy: "2027-01-10T03:25:00.000Z" })).toHaveLength(0);
});

it("uses the full runtime of the longer R-rated Jan 2 movie and keeps out an unaccompanied minor", async () => {
  const longer = { origin: metrograph, company: "alone", windowMinutes: 190, backBy: "2027-01-03T04:04:00.000Z" };
  const [first] = await movies("2027-01-02T19:54", longer);
  expect(first).toMatchObject({ name: "Film: Die Hard with a Vengeance", status: "check_first" });
  expect(first?.copy.sentence).toContain("128 min film");
  expect(await movies("2027-01-02T19:54", { ...longer, youngestAge: 16 })).toHaveLength(0);
  expect(await movies("2027-01-02T20:08", { origin: metrograph })).toHaveLength(0);
});
