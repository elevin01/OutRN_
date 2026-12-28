import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "East Harbor Seafood Restaurant";

async function page(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "bronxville", origin: { lat: 40.953, lon: -73.844 }, travelMode: "walk",
      company: "alone", youngestAge: 25, mood: "food", budget: { kind: "max", currency: "USD", maxCents: 1200 },
      windowMinutes: 85, backBy: new Date(+now + 85 * 60_000).toISOString(),
      taste: [{ interest: "food", weight: 1 }], ...options,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it("offers the priced online-menu suggestion with a table and total-cost check", async () => {
  const { items } = await page("2027-01-04T18:05");
  const item = items.slice(0, 3).find(place => place.name === name);
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "unknown" },
    actions: { phone: "+1 914-961-0100" },
  });
  expect(item?.copy.sentence).toContain("small chicken lo mein");
  expect(item?.copy.sentence).toContain("$8.50 before tax");
  expect(item?.copy.sentence).toContain("pickup menu");
  expect(item?.reasons.some(reason => reason.code === "FITS_BUDGET")).toBe(false);
  expect(item?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "PRICE_UNKNOWN"]));
  const cheaper = await page("2027-01-04T18:05", { budget: { kind: "max", currency: "USD", maxCents: 849 } });
  expect(cheaper.items.find(place => place.name === name)?.copy.sentence ?? "").not.toContain("$8.50");
});

it("respects the later opening, earlier Sunday close, holiday gap, expiry and current mood", async () => {
  const opening = await page("2027-01-04T11:15");
  expect(opening.items.find(item => item.name === name)?.timing.arriveAt).toBe("2027-01-04T16:30:00.000Z");
  for (const at of ["2026-12-31T18:05", "2027-01-01T18:05", "2027-01-03T21:17", "2027-01-11T18:05"]) {
    expect((await page(at)).items.some(item => item.name === name), at).toBe(false);
  }
  for (const options of [{ budget: { kind: "free" } }, { mood: "active" }] as const) {
    expect((await page("2027-01-04T18:05", options)).items.some(item => item.name === name)).toBe(false);
  }
});
