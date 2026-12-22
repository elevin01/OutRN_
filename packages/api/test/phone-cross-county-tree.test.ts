import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function tree(start: string, company = "family") {
  const now = new Date(start + ":00-05:00");
  const result = search({
    areaId: "yonkers", origin: { lat: 40.927, lon: -73.856 }, travelMode: "walk",
    company, youngestAge: company === "family" ? 6 : 23, budget: { kind: "free" },
    windowMinutes: 45, backBy: new Date(+now + 45 * 60_000).toISOString(),
  }, now, [], policies, false);
  return RecommendationResponse.parse(result).items.find(i => i.name === "Cross County walk-through tree");
}

it("offers a free photo walk even when the rink is closed, with an idea for the group", () => {
  for (const [company, idea] of [["family", "I Spy"], ["date", "portraits"], ["friends", "album cover"], ["alone", "straight up"]]) {
    const item = tree("2026-12-29T18:30", company);
    expect(item).toMatchObject({ kind: "venue", status: "ready", price: { kind: "free" } });
    expect(item?.copy.sentence).toContain("Center Court");
    expect(item?.copy.sentence).toContain(idea);
  }
});

it("uses the center's holiday hours and stops after the display's last Sunday", () => {
  for (const [time, close] of [
    ["2026-12-23T21:15", "2026-12-24T03:00:00.000Z"],
    ["2026-12-24T08:15", "2026-12-24T22:00:00.000Z"],
    ["2026-12-26T20:00", "2026-12-27T02:00:00.000Z"],
    ["2026-12-27T11:00", "2026-12-28T00:00:00.000Z"],
    ["2026-12-31T18:00", "2027-01-01T00:00:00.000Z"],
    ["2027-01-01T12:00", "2027-01-02T02:00:00.000Z"],
    ["2027-01-03T18:15", "2027-01-04T00:00:00.000Z"],
  ]) expect(tree(time)?.timing.closesAt, time).toBe(close);
  for (const time of ["2026-12-20T12:00", "2026-12-25T12:00", "2026-12-27T09:00", "2026-12-31T19:00", "2027-01-04T12:00"]) {
    expect(tree(time), time).toBeUndefined();
  }
});

it("leaves ten minutes for the walk-through before the 5pm Christmas Eve close", () => {
  expect(tree("2026-12-24T16:40")?.timing.arriveAt).toBe("2026-12-24T21:50:00.000Z");
  expect(tree("2026-12-24T16:41")).toBeUndefined();
});
