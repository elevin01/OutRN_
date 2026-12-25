import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Try country two-step at Wild Horses";

function dance(at: string, youngestAge = 24, windowMinutes = 180) {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.724, lon: -73.990 }, travelMode: "walk",
    eventsOnly: true, windowMinutes, company: "friends", youngestAge,
    budget: { kind: "free" }, taste: [{ interest: "nightlife", weight: 1 }],
  }, new Date(at + "-05:00"), [], policies, false)).items.find(item => item.name === title);
}

it("offers the dated free country dance with an age rule and no advertised finish", () => {
  const item = dance("2026-12-30T19:20");
  expect(item).toMatchObject({
    placeName: "Wild Horses", status: "check_first", price: { kind: "free" },
    ageLimit: { minAge: 21 },
    event: { startsAt: "2026-12-31T01:00:00.000Z", endsAt: null, lateEntry: null },
    actions: { websiteUrl: "https://wildhorsesnyc.com/tm-event/2-step-wednesday-5/" },
  });
  expect(item?.copy.sentence).toContain("Free entry, no ticket.");
  expect(item?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining([
    "HOURS_APPROXIMATE", "ADMISSION_UNKNOWN",
  ]));
});

it("keeps the dance out of tight windows, past its start, on other dates and for under-21 guests", () => {
  expect(dance("2026-12-30T19:20", 20)).toBeUndefined();
  expect(dance("2026-12-30T19:20", 24, 30)).toBeUndefined();
  expect(dance("2026-12-30T19:59")).toBeUndefined();
  expect(dance("2026-12-30T20:01")).toBeUndefined();
  expect(dance("2026-12-31T19:20")).toBeUndefined();
});
