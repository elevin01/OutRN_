import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const gallery = "Ki Smith Gallery";
const reading = "Hear Gerard Malanga read poetry at Ki Smith Gallery";

async function picks({
  at = "2027-01-02T15:42", maxCents = 2563, windowMinutes = 120, eventsOnly = false,
  company = "alone", categories,
}: {
  at?: string; maxCents?: number; windowMinutes?: number; eventsOnly?: boolean;
  company?: "alone" | "date"; categories?: ["gallery"];
} = {}) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  async function page(body: object) {
    const response = await serve(new Request("http://localhost/v1/recommendations", {
      method: "POST", body: JSON.stringify(body),
    }));
    expect(response.status).toBe(200);
    return RecommendationResponse.parse(await response.json());
  }
  let result = await page({
    areaId: "les", origin: { lat: 40.72131, lon: -73.99134 },
    travelMode: "walk", company, youngestAge: 26, mood: "culture", eventsOnly, categories,
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    taste: [{ interest: "books", weight: 1 }, { interest: "art", weight: 0.35 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  });
  const items = [...result.items];
  while (result.page.nextCursor) {
    result = await page({ cursor: result.page.nextCursor });
    items.push(...result.items);
  }
  return items;
}

it("puts the dated reading in the first three with its published fee and a ticket check", async () => {
  const items = await picks();
  const pick = items.slice(0, 3).find(item => item.name === reading);
  expect(pick).toMatchObject({
    placeName: gallery, status: "check_first",
    price: { kind: "paid", minCents: 2563, maxCents: 2563, per: "person" },
    event: { startsAt: "2027-01-02T21:00:00.000Z", endsAt: "2027-01-02T22:30:00.000Z", lateEntry: null },
    timing: { finishBy: "2027-01-02T22:30:00.000Z" },
  });
  expect(pick?.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(pick?.actions.websiteUrl).toBe("https://www.kismithgallery.com/event-details/poetry-reading-with-gerard-malanga-2");
  expect(items.filter(item => item.placeName === gallery).map(item => item.name)).toEqual([reading]);
});

it("omits the reading if the ticket exceeds budget, the window is short or arrival misses the start", async () => {
  for (const request of [
    { maxCents: 2562 }, { maxCents: 0 }, { windowMinutes: 100 }, { at: "2027-01-02T15:59" },
    { at: "2027-01-03T15:42" },
  ]) {
    expect((await picks({ eventsOnly: true, ...request })).some(item => item.name === reading), JSON.stringify(request)).toBe(false);
  }
});

it("keeps regular gallery visits outside the ticketed afternoon and the unverified holiday", async () => {
  async function galleryVisit(at: string) {
    return (await picks({ at, categories: ["gallery"], company: "date", windowMinutes: 80, maxCents: 2400 }))
      .find(item => item.name === gallery);
  }
  expect(await galleryVisit("2027-01-02T14:00")).toMatchObject({ status: "check_first" });
  expect(await galleryVisit("2027-01-03T14:00")).toBeDefined();
  for (const at of ["2027-01-01T14:00", "2027-01-02T16:10", "2027-01-06T14:00"]) {
    expect(await galleryVisit(at), at).toBeUndefined();
  }
});
