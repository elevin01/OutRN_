import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function quartet(time: string, maxCents = 3500) {
  const response = search({
    areaId: "white_plains", origin: { lat: 41.044, lon: -73.79 }, windowMinutes: 150,
    eventsOnly: true, company: "date", youngestAge: 23, taste: [{ interest: "live_music", weight: 1 }],
    budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date("2027-01-10T" + time + ":00-05:00"), [], policies, false);
  return RecommendationResponse.parse(response).items.find(i => i.name.includes("Minnozzi"));
}

it("requires the Jazz Forum ticket and per-set minimum without promising a seat or a final price", () => {
  expect(quartet("15:00", 3499)).toBeUndefined();
  const first = quartet("15:00")!;
  expect(first).toMatchObject({
    status: "check_first", placeName: "Jazz Forum, Tarrytown",
    event: { startsAt: "2027-01-10T21:00:00.000Z", endsAt: "2027-01-10T22:00:00.000Z" },
  });
  expect(first.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["ADMISSION_UNCONFIRMED", "PRICE_UNKNOWN"]));
  expect(first.copy.sentence).toContain("$10");
});

it("offers the later set separately and drops each once the drive can no longer reach it", () => {
  expect(quartet("15:55")).toBeUndefined();
  const second = quartet("17:00")!;
  expect(second).toMatchObject({
    status: "check_first", event: { startsAt: "2027-01-10T23:00:00.000Z", endsAt: "2027-01-11T00:00:00.000Z" },
  });
  expect(second.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(quartet("17:55")).toBeUndefined();
});
