import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const placeName = "Caveat";

function outings(at = "2027-01-02T21:12", preferences: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let response = read({
    areaId: "les", origin: { lat: 40.72004, lon: -73.98534 }, travelMode: "walk",
    company: "date", youngestAge: 24, windowMinutes: 120,
    backBy: new Date(+now + 120 * 60_000).toISOString(),
    eventsOnly: true, mood: "culture", taste: [{ interest: "comedy", weight: 1 }],
    budget: { kind: "max", maxCents: 2500, currency: "USD" }, ...preferences,
  });
  const items = [...response.items];
  while (response.page.nextCursor) {
    response = read({ cursor: response.page.nextCursor });
    items.push(...response.items);
  }
  return items;
}

it("surfaces the specific 90-minute Caveat show for a two-hour Lower East Side date", () => {
  const show = outings().slice(0, 3).find(item => item.placeName === placeName);
  expect(show).toMatchObject({
    status: "check_first", ageLimit: { minAge: 21 },
    price: { kind: "paid", minCents: 1876, maxCents: 2000, per: "person", evidence: "published" },
    event: { startsAt: "2027-01-03T02:30:00.000Z", endsAt: "2027-01-03T04:00:00.000Z", lateEntry: null },
  });
  expect(show?.name).toContain("Un-Topical Comedy");
  expect(show?.copy.sentence).toContain("$18.76 with fees in advance, $20 at the door if space");
  expect(show?.copy.sentence).toContain("No drink minimum");
  expect(show?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("checks cheaper ticket availability, age, travel, return deadline and the listed date", () => {
  const pick = (items: ReturnType<typeof outings>) => items.find(item => item.placeName === placeName);
  const cap = (maxCents: number) => ({ kind: "max", maxCents, currency: "USD" } as const);
  const eitherPrice = pick(outings(undefined, { company: "friends", budget: cap(2000) }));
  expect(eitherPrice?.reasons.map(reason => reason.code)).toContain("FITS_BUDGET");
  expect(eitherPrice?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  const advanceOnly = pick(outings(undefined, { budget: cap(1876) }));
  expect(advanceOnly?.caveats.map(caveat => caveat.code)).toContain("PRICE_UNKNOWN");
  expect(advanceOnly?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(pick(outings(undefined, { budget: cap(1875) }))).toBeUndefined();
  expect(pick(outings(undefined, { budget: { kind: "free" } }))).toBeUndefined();
  expect(pick(outings(undefined, { company: "friends", youngestAge: 20 }))).toBeUndefined();
  expect(pick(outings(undefined, { backBy: "2027-01-03T04:00:00.000Z" }))).toBeUndefined();
  expect(pick(outings("2027-01-02T21:28"))).toBeUndefined();
  expect(pick(outings("2027-01-03T21:12"))).toBeUndefined();
});
