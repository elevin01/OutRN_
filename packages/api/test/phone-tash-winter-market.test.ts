import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { guideEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
const title = "Browse the indoor TaSH winter market";
const source = "https://tashfarmersmarket.org/hours-directions-parking-winter-2";

async function market(at: string, { company = "family", youngestAge = 8, minutes = 95, free = false } = {}) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "irvington", origin: { lat: 41.077, lon: -73.8595 }, travelMode: "walk",
      windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000).toISOString(),
      company, youngestAge, taste: [{ interest: "markets", weight: 1 }], eventsOnly: true,
      budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items.slice(0, 3).find(item => item.name === title);
}

it("offers a short indoor market visit at the winter location in Tarrytown", async () => {
  for (const options of [{}, { company: "date", youngestAge: 25 }]) {
    const item = await market("2027-01-09T10:00", options);
    expect(item).toMatchObject({
      placeName: "John Paulding School",
      status: "check_first",
      price: { kind: "unknown" },
      event: {
        startsAt: "2027-01-09T14:00:00.000Z", endsAt: "2027-01-09T17:30:00.000Z",
        dropIn: true, lateEntry: true,
      },
      actions: { websiteUrl: source },
      copy: { sentence: expect.stringContaining("154 N Broadway") },
    });
    expect(item?.caveats.map(caveat => caveat.code)).toContain("PRICE_UNKNOWN");
    expect(Date.parse(item!.timing.finishBy)).toBeLessThanOrEqual(Date.parse("2027-01-09T16:35:00.000Z"));
  }
});

it("requires a listed date, time to browse and a budget that allows unknown prices", async () => {
  expect(await market("2027-01-09T10:00", { free: true })).toBeUndefined();
  expect(await market("2027-01-09T10:00", { minutes: 30 })).toBeUndefined();
  for (const at of ["2027-01-02T10:00", "2027-01-09T12:20", "2027-01-10T10:00", "2027-02-06T10:00"]) {
    expect(await market(at), at).toBeUndefined();
  }
});

it("pins the four January dates to the school and retires each one at close", () => {
  const dates = (at: string, area = "white_plains") => guideEvents(new Date(at), area)
    .filter(event => event.id.startsWith("show:tash-winter-market:"));
  const first = dates("2026-12-29T15:00:00.000Z");
  expect(first.map(event => event.start)).toEqual(
    ["09", "16", "23", "30"].map(day => "2027-01-" + day + "T14:00:00.000Z"),
  );
  expect(first[0]?.place).toEqual({ name: "John Paulding School", lat: 41.08198, lon: -73.8575 });
  expect(dates("2027-01-09T17:30:00.000Z")).toHaveLength(3);
  expect(dates("2027-01-30T17:30:00.000Z")).toEqual([]);
  expect(dates("2026-12-29T15:00:00.000Z", "yonkers")).toEqual([]);
});
