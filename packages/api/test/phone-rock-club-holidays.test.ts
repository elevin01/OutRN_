import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { catalogue, details } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const name = "The Rock Club";
const policies = new Map(readPolicies());

function climbing(time: string, youngestAge = 24, maxCents = 3000) {
  return search({
    areaId: "bronxville", origin: { lat: 40.936, lon: -73.813 }, travelMode: "drive",
    company: youngestAge < 18 ? "family" : "date", youngestAge, windowMinutes: 150,
    mood: "active", categories: ["activity"], budget: { kind: "max", maxCents, currency: "USD" },
  }, new Date(time + "-05:00"), [], policies, false).items.find(item => item.name === name);
}

it("shows closed on the weather cancellation and Christmas Day", () => {
  for (const day of ["2026-12-24", "2026-12-25"]) {
    expect(climbing(day + "T13:00")).toBeUndefined();
    const now = new Date(day + "T13:00:00-05:00");
    const club = catalogue(now, now, []).find(item => item.name === name)!;
    expect(details(club, now).hoursNow.state).toBe("closed");
  }
});

it("uses the verified New Year schedule, the regular weekend and the unguided age rule", () => {
  expect(climbing("2026-12-26T14:20")).toMatchObject({ status: "ready" });
  expect(climbing("2026-12-31T14:00")?.timing.closesAt).toBe("2026-12-31T22:00:00.000Z");
  expect(climbing("2026-12-31T16:30")).toBeUndefined();
  expect(climbing("2027-01-01T11:00")).toBeUndefined();

  const holiday = climbing("2027-01-01T14:30")!;
  expect(holiday).toMatchObject({
    status: "ready", timing: { closesAt: "2027-01-02T01:00:00.000Z" },
    price: { kind: "paid", minCents: 2200 }, ageLimit: { minAge: 14 },
  });
  expect(holiday.copy.sentence).toContain("renting shoes adds $12");
  expect(climbing("2027-01-01T14:30", 13)).toBeUndefined();
  expect(climbing("2027-01-01T14:30", 24, 2199)).toBeUndefined();
});
