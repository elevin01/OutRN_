import { expect, it } from "vitest";
import { PlaceDetails, RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Tuck'd Away Bar and Grill";
const pickupUrl = "https://www.tuckdawaygrill.com/";

async function dinner(at: string, maxCents = 1200, windowMinutes = 100) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "bronxville", origin: { lat: 40.9505, lon: -73.8285 }, travelMode: "walk",
      company: "alone", youngestAge: 27, mood: "food", taste: [{ interest: "food", weight: 1 }],
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
    }),
  }));
  expect(response.status).toBe(200);
  const items = RecommendationResponse.parse(await response.json()).items;
  const item = items.find(result => result.name === name);
  const getDetails = async () => {
    const result = await serve(new Request("https://example.test/v1/places/" + item?.placeId));
    expect(result.status).toBe(200);
    return PlaceDetails.parse(await result.json());
  };
  return { item, lead: items[0], getDetails };
}

it("restores the short dinner walk with a pickup quote and updates the details under the same ID", async () => {
  const earlier = await dinner("2026-12-30T17:05");
  expect(earlier.item?.copy.sentence).toContain("$10 before tax");
  expect((await earlier.getDetails()).actions.links).toContainEqual(
    expect.objectContaining({ kind: "menu", url: "https://tuckedaway90.com/dinner/" }),
  );

  const current = await dinner("2027-01-06T17:05");
  expect(current.lead).toMatchObject({ name, placeId: earlier.item?.placeId, status: "check_first", price: { kind: "unknown" } });
  expect(current.item?.copy.sentence).toContain("$11 on the pickup menu before tax and fees");
  expect(current.item?.copy.sentence).toContain("Call for a table, dine-in prices and last orders");
  expect(current.item?.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  expect((await current.getDetails()).actions.links).toEqual([{ kind: "menu", label: "Menu", url: pickupUrl }]);
});

it("respects the pickup price examples, carryout cutoff and reviewed dates", async () => {
  const at = "2027-01-06T17:05";
  expect((await dinner(at, 1100)).item?.copy.sentence).toContain("$11 on the pickup menu");
  for (const cap of [900, 1099]) {
    const item = (await dinner(at, cap)).item;
    expect(item?.copy.sentence).toContain("$9 on the pickup menu before tax and fees");
    expect(item?.copy.sentence).not.toContain("$11");
  }
  expect((await dinner(at, 899)).item?.copy.sentence ?? "").not.toMatch(/\$(?:9|11)\b/);
  expect((await dinner(at, 0)).item).toBeUndefined();

  for (const [day, pickupCutoff] of [
    ["2027-01-06", "2027-01-07T02:15:00.000Z"], ["2027-01-08", "2027-01-09T03:15:00.000Z"],
  ]) {
    const dinnerTime = await dinner(day + "T18:30", 1500, 190);
    expect(dinnerTime.item?.timing.closesAt).toBeNull();
    expect(Date.parse(dinnerTime.item!.timing.finishBy)).toBeLessThanOrEqual(Date.parse(pickupCutoff));
    expect((await dinnerTime.getDetails()).hoursNow).toMatchObject({ state: "open", closesAt: null });
  }
  for (const stamp of ["2026-12-31T17:05", "2027-01-01T17:05", "2027-01-06T21:17", "2027-01-11T17:05"]) {
    expect((await dinner(stamp)).item, stamp).toBeUndefined();
  }
});
