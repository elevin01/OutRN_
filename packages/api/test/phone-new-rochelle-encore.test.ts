import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const placeName = "Regal New Roc";
const budget = (maxCents: number) => ({ kind: "max", maxCents, currency: "USD" }) as const;

function outings(at: string, preferences: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "new_rochelle", travelMode: "walk", company: "family", youngestAge: 7,
    taste: [{ interest: "film", weight: 1 }], budget: budget(2000),
    windowMinutes: 180, backBy: new Date(+now + 180 * 60_000).toISOString(), ...preferences,
  }, now, [], policies, false)).items;
}

it.each([
  ["2027-01-02", "10:35", "16:05", "The Land Before Time", "G, 69 min"],
  ["2027-01-03", "10:35", "16:05", "The Land Before Time", "G, 69 min"],
  ["2027-01-09", "10:55", "16:35", "The Iron Giant", "PG, 86 min"],
  ["2027-01-10", "10:55", "16:35", "The Iron Giant", "PG, 86 min"],
])("surfaces the dated New Roc Encore matinee on %s in a mixed family search", (day, time, start, title, runtime) => {
  const movie = outings(`${day}T${time}`).slice(0, 3).find(item => item.placeName === placeName);
  expect(movie).toMatchObject({
    name: `Film: ${title}`, status: "check_first", ageLimit: null,
    event: { startsAt: `${day}T${start}:00.000Z`, endsAt: null, lateEntry: false },
    price: { kind: "paid", minCents: 799, maxCents: null, currency: "USD" },
    actions: { websiteUrl: `https://www.fandango.com/regal-new-roc-4dx-imax-and-rpx-aanlc/theater-page?date=${day}` },
  });
  expect(movie!.copy.sentence).toContain(runtime);
  expect(movie!.copy.sentence).toContain("check fees and seats");
  expect(movie!.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining([
    "ADMISSION_UNCONFIRMED", "HOURS_APPROXIMATE", "PRICE_UNKNOWN",
  ]));
  expect(movie!.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
});

it("omits matinees a walker cannot reach, afford, or finish before their return", () => {
  const movie = (at: string, preferences: Partial<RecommendationRequest> = {}) =>
    outings(at, { categories: ["cinema"], ...preferences }).find(item => item.placeName === placeName);
  const at = "2027-01-09T10:55";
  expect(movie(at)).toBeDefined();
  expect(movie(at, { budget: { kind: "free" } })).toBeUndefined();
  expect(movie(at, { budget: budget(798) })).toBeUndefined();
  expect(movie(at, { backBy: "2027-01-09T18:15:00.000Z" })).toBeUndefined();
  expect(movie("2027-01-09T11:33")).toBeUndefined();
  expect(movie("2027-01-09T19:00")).toBeUndefined();
  expect(movie("2027-01-16T10:55")).toBeUndefined();
});
