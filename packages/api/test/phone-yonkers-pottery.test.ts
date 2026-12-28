import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const studio = "Yonkers Pottery Studio";

async function classOptions(time: string, {
  company = "date", youngestAge = 26, maxCents = 14000, windowMinutes = 205,
} = {}) {
  const now = new Date(`${time}:00-05:00`);
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const search = handler(policies, async () => [], () => now);
  const response = await search(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "yonkers", origin: { lat: 40.911, lon: -73.889 }, travelMode: "walk",
      windowMinutes, backBy, company, youngestAge, eventsOnly: true, mood: "culture",
      taste: [{ interest: "art", weight: 1 }],
      budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items.filter((item) => item.placeName === studio);
}

it.each([
  ["2027-01-05T11:33", "alone", 25, "2027-01-05T17:00:00.000Z", "2027-01-05T19:30:00.000Z"],
  ["2027-01-05T17:34", "family", 17, "2027-01-05T23:00:00.000Z", "2027-01-06T01:30:00.000Z"],
  ["2027-01-07T10:34", "friends", 26, "2027-01-07T16:00:00.000Z", "2027-01-07T18:30:00.000Z"],
] as const)("offers the single-session pottery class from %s for %s", async (at, company, youngestAge, startsAt, endsAt) => {
  const [item] = await classOptions(at, { company, youngestAge });
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "paid", minCents: 8500, maxCents: null, per: "person" },
    timing: { visit: { typicalMinutes: 150 } }, event: { startsAt, endsAt, lateEntry: false },
    actions: { websiteUrl: "https://yonkerspottery.com/classes/class-payment/#!/Drop-In-Pottery-Class/p/76142290" },
  });
  expect(item?.copy.sentence).toContain("$85 plus clay and firing");
  expect(item?.caveats.map((caveat) => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(item?.reasons.map((reason) => reason.code)).not.toContain("FITS_BUDGET");
});

it("skips term-only sessions, missed starts and plans that cannot cover the drop-in", async () => {
  const evening = "2027-01-05T17:34";
  for (const maxCents of [0, 8499, 8500]) expect(await classOptions(evening, { maxCents })).toEqual([]);
  expect(await classOptions(evening, { youngestAge: 15, company: "family" })).toEqual([]);
  expect(await classOptions(evening, { windowMinutes: 168 })).toEqual([]);
  for (const at of ["2027-01-05T18:00", "2027-01-06T17:34", "2027-01-07T17:54", "2027-01-12T17:34"]) {
    expect(await classOptions(at)).toEqual([]);
  }
});
