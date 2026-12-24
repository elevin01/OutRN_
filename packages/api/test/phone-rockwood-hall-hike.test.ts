import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Hike to Rockwood Hall’s mansion ruins with a park historian";

function outings(at = "2027-01-02T09:05", preferences: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "white_plains", origin: { lat: 41.045, lon: -73.775 }, travelMode: "drive",
    eventsOnly: true, mood: "active", taste: [{ interest: "outdoors", weight: 1 }],
    company: "friends", youngestAge: 26, windowMinutes: 240,
    backBy: new Date(+now + 240 * 60_000).toISOString(),
    budget: { kind: "max", maxCents: 1000, currency: "USD" }, ...preferences,
  }, now, [], policies, false)).items;
}

it.each(["friends", "family"] as const)("ranks the hike first for %s without promising ticket availability or fees", (company) => {
  const [pick] = outings(undefined, { company, youngestAge: company === "family" ? 14 : 26 });
  expect(pick).toMatchObject({
    name: title, placeName: "Rockwood Hall trailhead", status: "check_first", callToAction: "book",
    price: { kind: "paid", minCents: 400, maxCents: null },
    event: { startsAt: "2027-01-02T15:00:00.000Z", endsAt: "2027-01-02T17:00:00.000Z", lateEntry: false },
  });
  expect(pick?.copy.sentence).toContain("kiosk uphill from Kendal Way");
  expect(pick?.copy.sentence).toContain("check fees and spots");
  expect(pick?.caveats.map((caveat) => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(pick?.reasons.map((reason) => reason.code)).not.toContain("FITS_BUDGET");
});

it("rejects free, below-floor, late, short-return and unlisted-date alternatives", () => {
  const cases = [
    outings(undefined, { budget: { kind: "free" } }),
    outings(undefined, { budget: { kind: "max", maxCents: 399, currency: "USD" } }),
    outings("2027-01-02T09:45"),
    outings(undefined, { backBy: "2027-01-02T17:00:00.000Z" }),
    outings("2027-01-03T09:05"),
  ];
  for (const items of cases) expect(items.map((item) => item.name)).not.toContain(title);
});
