import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const ridgeHill = { areaId: "yonkers", origin: { lat: 40.9669, lon: -73.8583 }, travelMode: "walk" };
const alamo = { areaId: "scarsdale", origin: { lat: 40.9825, lon: -73.8242 }, travelMode: "walk" };

async function films(slot: string, windowMinutes: number, overrides: Record<string, unknown> = {}) {
  const now = new Date(`${slot}:00-05:00`);
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const body = {
    ...ridgeHill, windowMinutes, backBy, company: "date", youngestAge: 25,
    budget: { kind: "max", maxCents: 2000, currency: "USD" }, eventsOnly: true,
    categories: ["cinema"], taste: [{ interest: "film", weight: 1 }], ...overrides,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://phone.example/v1/recommendations", {
    method: "POST", body: JSON.stringify(body),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it.each([
  ["2026-12-31T20:15", 176, "2027-01-01T01:45:00.000Z"],
  ["2027-01-01T18:38", 205, "2027-01-02T00:20:00.000Z"],
  ["2027-01-02T21:47", 157, "2027-01-03T03:05:00.000Z"],
] as const)("suggests the dated Ridge Hill thriller from %s with time to get home", async (slot, minutes, startsAt) => {
  const [pick] = await films(slot, minutes);
  expect(pick).toMatchObject({
    name: "Film: Pendulum", placeName: "Showcase Cinema de Lux Ridge Hill", status: "check_first",
    price: { kind: "unknown" }, event: { startsAt, endsAt: null, lateEntry: false },
  });
  expect(pick?.copy.sentence).toContain("R, 109 min");
  expect(pick?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(pick?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining([
    "ADMISSION_UNCONFIRMED", "PRICE_UNKNOWN", "HOURS_APPROXIMATE",
  ]));
  const backBy = pick?.plan.find(step => step.kind === "back_by")?.at;
  expect(Date.parse(backBy!)).toBeLessThanOrEqual(+new Date(`${slot}:00-05:00`) + minutes * 60_000);
});

it("offers the right Alamo film on each dated night and checks the theater’s entry policy", async () => {
  const [warriors] = await films("2027-01-01T22:07", 150, alamo);
  expect(warriors).toMatchObject({
    name: "Film: The Warriors", status: "check_first", ageLimit: { minAge: 6 },
    event: { startsAt: "2027-01-02T03:30:00.000Z", endsAt: null, lateEntry: false },
  });
  const [streets] = await films("2027-01-02T22:06", 155, alamo);
  expect(streets).toMatchObject({
    name: "Film: Streets of Fire", status: "check_first", ageLimit: { minAge: 6 },
    event: { startsAt: "2027-01-03T03:30:00.000Z", endsAt: null, lateEntry: false },
    actions: { websiteUrl: "https://drafthouse.com/ticketing/0901/122615" },
  });
  expect(streets?.copy.sentence).toContain("PG, 93 min");
  const [family] = await films("2027-01-06T18:42", 165, { ...alamo, company: "family", youngestAge: 9 });
  expect(family).toMatchObject({ name: "Film: Streets of Fire", event: { startsAt: "2027-01-07T00:15:00.000Z" } });
  expect(family?.copy.sentence).toContain("under 18 with an adult");
});

it("keeps screenings out of tight returns, strict-free searches, and ineligible arrivals or parties", async () => {
  for (const [slot, minutes, overrides] of [
    ["2026-12-31T20:15", 160, {}],
    ["2027-01-02T20:08", 150, {}],
    ["2027-01-02T22:06", 155, { ...alamo, budget: { kind: "free" } }],
    ["2027-01-02T22:29", 180, alamo],
    ["2027-01-06T18:42", 165, { ...alamo, company: "family", youngestAge: 5 }],
    ["2027-01-06T18:42", 165, { ...alamo, company: "alone", youngestAge: 17 }],
    ["2027-01-07T18:42", 165, alamo],
  ] as const) {
    expect(await films(slot, minutes, overrides), slot).toEqual([]);
  }
});
