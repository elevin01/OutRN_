import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Count down to a 2 pm New Year’s Eve keg drop with the kids";

function family({ at = "2026-12-31T11:45", minutes = 210 } = {}) {
  const now = new Date(at + ":00-05:00");
  const result = search({
    areaId: "yonkers", origin: { lat: 40.935, lon: -73.901 }, travelMode: "walk",
    company: "family", youngestAge: 7, windowMinutes: minutes, eventsOnly: true, budget: { kind: "free" },
    backBy: new Date(+now + minutes * 60_000).toISOString(), taste: [{ interest: "festivals", weight: 1 }],
  }, now, [], policies, false);
  return RecommendationResponse.parse(result).items;
}

it("offers the free family countdown with a required table check and the cancellation terms", () => {
  const [item] = family();
  expect(item).toMatchObject({
    name: title, status: "check_first", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2026-12-31T17:00:00.000Z", endsAt: "2026-12-31T20:00:00.000Z", lateEntry: null },
    timing: { usefulMinutes: 180 },
  });
  expect(item?.copy.sentence).toContain("Cancellations within 24 hours and no-shows cost $20 per guest.");
  expect(item?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("omits the countdown for short, late, and different-day searches", () => {
  for (const options of [
    { minutes: 110 }, { at: "2026-12-31T11:58" }, { at: "2027-01-01T11:45" },
  ]) {
    expect(family(options).some(item => item.name === title), JSON.stringify(options)).toBe(false);
  }
});
