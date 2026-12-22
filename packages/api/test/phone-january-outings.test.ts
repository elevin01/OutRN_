import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function outings(areaId: "bronxville" | "yonkers", time: string, youngestAge: number, free = false) {
  const origin = areaId === "bronxville" ? { lat: 40.941, lon: -73.835 } : { lat: 40.935, lon: -73.902 };
  return RecommendationResponse.parse(search({
    areaId, origin, windowMinutes: 180, eventsOnly: true, company: "friends", youngestAge,
    taste: [{ interest: "nightlife", weight: 1 }],
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 3000, currency: "USD" },
  }, new Date(time + "-05:00"), [], policies, false)).items;
}

it("offers Fleetwood karaoke only before the dated start, with cover and entry still unknown", () => {
  const karaoke = (time: string, free = false) =>
    outings("bronxville", time, 25, free).find(i => i.name.includes("karaoke"));
  const pick = karaoke("2027-01-01T20:20:00")!;
  expect(pick).toMatchObject({
    placeName: "The Bayou", status: "check_first",
    event: { startsAt: "2027-01-02T02:00:00.000Z", endsAt: null },
  });
  expect(pick.interests).not.toContain("live_music");
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
  expect(karaoke("2027-01-01T20:20:00", true)).toBeUndefined();
  expect(karaoke("2027-01-01T21:00:00")).toBeUndefined();
  expect(karaoke("2027-02-05T20:20:00")).toBeUndefined();
});

it("times the all-ages DJ brunch from the first record and asks for a table check", () => {
  const brunch = (free = false) =>
    outings("yonkers", "2027-01-10T11:20:00", 19, free).find(i => i.name.includes("Soul Minister"));
  const pick = brunch()!;
  expect(pick).toMatchObject({
    placeName: "Yonkers Brewing Co.", status: "check_first", callToAction: "book",
    event: { startsAt: "2027-01-10T17:00:00.000Z", endsAt: "2027-01-10T21:00:00.000Z" },
  });
  expect(pick.interests).not.toContain("live_music");
  expect(pick.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(brunch(true)).toBeUndefined();
});
