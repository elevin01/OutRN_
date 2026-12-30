import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const crepes = "T-swirl Crêpe";
const max = (maxCents: number) => ({ kind: "max", maxCents, currency: "USD" } as const);

async function downtown(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 60;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const body: RecommendationRequest = {
    areaId: "white_plains", origin: { lat: 41.0302, lon: -73.7651 }, travelMode: "walk",
    company: "date", youngestAge: 29, mood: "food", taste: [{ interest: "food", weight: 1 }],
    budget: max(1700), windowMinutes, backBy, ...options,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it("restores a short January dessert walk alongside a distinct dinner option", async () => {
  const { items, request } = await downtown("2027-01-02T19:45");
  expect(items.slice(0, 3).map(item => item.name)).toEqual(["Mario's Pizza & Restaurant", crepes]);
  const card = items[1]!;
  expect(card.actions.phone).toBe("+1 914-358-9295");
  expect(card.timing.travel).toMatchObject({ mode: "walk", minutes: 2 });
  expect(card.copy.sentence).toContain("$26 together on Toast before tax");
  expect(card.copy.sentence).toContain("Check the counter price.");
  expect(Date.parse(card.timing.finishBy) + card.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it.each([
  [950, "Mini Banana Chocolate crêpe", "$9.50"],
  [325, "gelato", "$3.25"],
  [250, "T-swirl Cookie Collection", "$2.50"],
] as const)("checks the counter total for a %i cent cap", async (cap, itemName, listed) => {
  const [card] = (await downtown("2027-01-02T19:45", {
    company: "family", youngestAge: 8, categories: ["dessert"], budget: max(cap),
  })).items;
  expect(card).toMatchObject({
    name: crepes, status: "check_first",
    price: { kind: "paid", minCents: null, maxCents: null, evidence: "published" },
  });
  expect(card?.copy.sentence).toContain(itemName);
  expect(card?.copy.sentence).toContain(`${listed} on Toast before tax`);
  expect(card?.caveats.map(note => note.code)).toContain("PRICE_UNKNOWN");
  expect(card?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
});

it("uses the earlier order cutoff and omits uncertain holidays, short trips and below-menu caps", async () => {
  const at = "2027-01-02T19:45";
  const fetch = (time: string, opts: Partial<RecommendationRequest> = {}) => downtown(time, { categories: ["dessert"], ...opts });
  const saturday = (await fetch("2027-01-02T21:55")).items.find(item => item.name === crepes);
  const sunday = (await fetch("2027-01-03T21:10")).items.find(item => item.name === crepes);
  expect(saturday?.timing.finishBy).toBe("2027-01-03T03:30:00.000Z");
  expect(sunday?.timing.finishBy).toBe("2027-01-04T02:45:00.000Z");
  expect(saturday?.timing.closesAt).toBeNull();
  expect(sunday?.timing.closesAt).toBeNull();
  for (const time of ["2026-12-31T19:45", "2027-01-01T19:45", "2027-01-02T22:15", "2027-01-03T21:35", "2027-01-11T19:45"]) {
    expect((await fetch(time)).items.some(item => item.name === crepes), time).toBe(false);
  }
  for (const options of [{ budget: max(249) }, { budget: { kind: "free" } }, { windowMinutes: 30 }] as const) {
    expect((await fetch(at, options)).items.some(item => item.name === crepes), JSON.stringify(options)).toBe(false);
  }
});
