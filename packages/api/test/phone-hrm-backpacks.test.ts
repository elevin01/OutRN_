import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Try gallery bingo with a Hudson River Museum family backpack";

function searchMuseum(at: string, maxCents = 2000, eventsOnly = true, company: "family" | "date" = "family") {
  return search({
    areaId: "yonkers", origin: { lat: 40.950, lon: -73.895 }, travelMode: "walk",
    company, youngestAge: company === "family" ? 8 : 24, windowMinutes: 120, mood: "culture", eventsOnly,
    taste: [{ interest: "museums", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(at + "-05:00"), [], policies, false).items;
}

it("surfaces gallery bingo for a nearby family without promising a backpack", () => {
  const picks = searchMuseum("2026-12-28T13:05", 2000, false);
  const pick = picks.find(item => item.name === title);
  expect(pick).toMatchObject({
    status: "check_first", price: { kind: "paid", minCents: 1500 },
    event: { dropIn: true, entryCutoffAt: "2026-12-28T20:00:00.000Z", endsAt: "2026-12-28T21:00:00.000Z" },
  });
  expect(picks.filter(item => item.placeName === "Hudson River Museum")).toHaveLength(1);
  expect(pick?.copy.sentence).toContain("Check backpack stock before going.");
  expect(pick?.plan.find(step => step.kind === "entry_by")?.text).toBe("Get in by 3pm");
  expect(searchMuseum("2027-01-23T13:20")[0]?.name).toBe(title);
  expect(searchMuseum("2026-12-28T13:05", 2000, false, "date").some(item => item.name === title)).toBe(false);
});

it("honors the latest checkout, the paid admission and the dates reviewed", () => {
  const atCutoff = searchMuseum("2026-12-29T14:47").find(item => item.name === title);
  expect(atCutoff?.timing.arriveAt).toBe("2026-12-29T20:00:00.000Z");
  expect(atCutoff?.event?.arrivalExpiresAt).toBe("2026-12-29T20:00:00.001Z");
  for (const at of ["2026-12-29T14:48", "2027-01-01T13:20", "2027-01-24T13:20"]) {
    expect(searchMuseum(at).some(item => item.name === title), at).toBe(false);
  }
  for (const cap of [0, 1499]) {
    expect(searchMuseum("2026-12-28T13:05", cap).some(item => item.name === title)).toBe(false);
  }
});
