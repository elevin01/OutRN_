import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { stableId } from "../../../deploy/beta/catalog.mjs";

const policies = new Map(readPolicies());
const name = "Build a wind-powered car with iCamp";

function outings(at = "2026-12-28T13:20", preferences: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  return RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.9528, lon: -73.846 }, travelMode: "walk",
    company: "family", youngestAge: 8, windowMinutes: 150,
    eventsOnly: true, taste: [{ interest: "games", weight: 1 }],
    budget: { kind: "max", maxCents: 1500, currency: "USD" },
    dismissedIds: [stableId("local_guide/will-winter-station:" + at.slice(0, 10))], ...preferences,
  }, now, [], policies, false)).items;
}

it("surfaces the wind-car workshop with the first-session registration cutoff and unconfirmed price", () => {
  // Without dismissing the free drop-in, the same library appears once, as Ready.
  expect(outings(undefined, { dismissedIds: [] })).toMatchObject([{
    name: "Play a winter seek-and-find and make a craft at Will Library", status: "ready", price: { kind: "free" },
  }]);
  const item = outings().slice(0, 3).find(pick => pick.name === name);
  expect(item).toMatchObject({
    placeName: "Grinton I. Will Library", status: "check_first", ageLimit: { minAge: 7 },
    event: { startsAt: "2026-12-28T19:00:00.000Z", endsAt: "2026-12-28T20:30:00.000Z", lateEntry: null },
    price: { kind: "unknown" },
    actions: { websiteUrl: "https://www.ypl.org/event/stem-workshops-kids-icamp-123003" },
  });
  expect(item!.copy.sentence).toContain("Register for the series by 2pm");
  expect(item!.copy.sentence).toContain("Under 9s need a caregiver aged 13+");
  expect(item!.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
});

it("omits the workshop for the wrong ages, missed starts, later series dates and a confirmed-free search", () => {
  const hasWorkshop = (items: ReturnType<typeof outings>) => items.some(pick => pick.name === name);
  expect(hasWorkshop(outings(undefined, { youngestAge: 6 }))).toBe(false);
  expect(hasWorkshop(outings(undefined, { youngestAge: 13 }))).toBe(false);
  expect(hasWorkshop(outings(undefined, { company: "alone" }))).toBe(false);
  expect(hasWorkshop(outings("2026-12-28T13:59"))).toBe(false);
  expect(hasWorkshop(outings("2026-12-29T13:20"))).toBe(false);
  expect(hasWorkshop(outings(undefined, { budget: { kind: "free" } }))).toBe(false);
});
