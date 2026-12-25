import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function outings(at: string, options: { eventsOnly?: boolean; maxCents?: number; youngestAge?: number; windowMinutes?: number; company?: "alone" | "friends" | "family" } = {}) {
  const { eventsOnly = true, maxCents = 2000, youngestAge = 61, windowMinutes = 150, company = "alone" } = options;
  return search({
    areaId: "bronxville", origin: { lat: 40.955, lon: -73.821 }, windowMinutes, eventsOnly, company,
    youngestAge, taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date(at + ":00-05:00"), [], policies, false).items;
}

it("shows the advertised $18 J-Singers session with registration and eligibility to check", () => {
  const singAlong = outings("2027-01-07T15:12").find((item) => item.name.includes("J-Singers"));
  expect(singAlong).toMatchObject({
    status: "check_first", placeName: "JCC Mid-Westchester", callToAction: "book",
    event: { startsAt: "2027-01-07T21:00:00.000Z", endsAt: "2027-01-07T22:30:00.000Z" },
    price: { kind: "paid", minCents: 1800, maxCents: 1800, per: "person", evidence: "published" },
  });
  expect(singAlong?.caveats.map((caveat) => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(singAlong?.copy.sentence).toContain("55+");
  const withFriends = outings("2027-01-07T15:25", { company: "friends", youngestAge: 62, maxCents: 1800, eventsOnly: false });
  expect(withFriends.slice(0, 3).some((item) => item.name.includes("J-Singers"))).toBe(true);
});

it("omits the session when the price, age, timing or date rules it out", () => {
  for (const items of [
    outings("2027-01-07T15:12", { maxCents: 1799 }),
    outings("2027-01-07T15:12", { company: "family", youngestAge: 12 }),
    outings("2027-01-07T15:12", { windowMinutes: 100 }),
    outings("2027-01-07T15:58"),
    outings("2027-01-08T15:12"),
  ]) {
    expect(items.some((item) => item.name.includes("J-Singers"))).toBe(false);
  }
});
