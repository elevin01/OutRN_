import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const venue = "Encore Esports";
const policies = new Map(readPolicies());

async function page(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const windowMinutes = options.windowMinutes ?? 70;
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "new_rochelle", origin: { lat: 40.9115, lon: -73.783 }, travelMode: "walk",
      company: "friends", youngestAge: 23, taste: [{ interest: "games", weight: 1 }],
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      budget: { kind: "max", maxCents: 1500, currency: "USD" }, ...options,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it("offers a priced walk-in idea downtown with a station check and time to get back", async () => {
  const { items, request } = await page("2026-12-29T21:25");
  const item = items[0];
  expect(item).toMatchObject({
    name: venue, kind: "venue", event: null, status: "check_first", callToAction: "check",
    price: { kind: "paid", minCents: 1500, maxCents: 1500, per: "person" },
    caveats: expect.arrayContaining([expect.objectContaining({ code: "ADMISSION_UNKNOWN", required: true })]),
    actions: { phone: "646-203-8087", websiteUrl: "https://encoregaming.us/encore_contact.html" },
  });
  expect(item?.copy.sentence).toContain("Race a Mario Kart cup");
  expect(item?.copy.sentence).toContain("Call about stations and age rules. Division St stairs.");
  expect(item?.timing.usefulMinutes).toBeGreaterThanOrEqual(30);
  expect(+new Date(item!.timing.finishBy)).toBeLessThan(+new Date(request.backBy!));

  const late = await page("2027-01-08T23:45", { company: "date", windowMinutes: 85 });
  const date = late.items.find(i => i.name === venue);
  expect(date?.timing.closesAt).toBe("2027-01-09T07:00:00.000Z");
  expect(date?.copy.sentence).toContain("Nintendo Switch Sports");
});

it("keeps a family or teen lead conditional on age and station checks", async () => {
  const family = await page("2026-12-29T17:45", { company: "family", youngestAge: 11 });
  const together = family.items.find(i => i.name === venue);
  expect(together).toMatchObject({ status: "check_first", ageLimit: null });
  expect(together?.copy.sentence).toContain("Call about minors, guardians and available stations");

  const teen = await page("2026-12-29T17:45", { company: "alone", youngestAge: 15 });
  const solo = teen.items.find(i => i.name === venue);
  expect(solo).toMatchObject({ status: "check_first", ageLimit: null });
  expect(solo?.copy.sentence).toContain("Call about stations and age rules");
});

it("omits Encore when the trip, price, request or open-play evidence does not support it", async () => {
  const filtered: Partial<RecommendationRequest>[] = [
    { windowMinutes: 34 }, { budget: { kind: "max", maxCents: 1499, currency: "USD" } },
    { budget: { kind: "free" } }, { features: ["wheelchair"] }, { eventsOnly: true }, { mood: "active" },
  ];
  for (const options of filtered) {
    expect((await page("2026-12-29T21:25", options)).items.some(i => i.name === venue), JSON.stringify(options)).toBe(false);
  }
  for (const at of [
    "2026-12-30T20:00", "2026-12-31T00:20", "2026-12-31T21:25", "2027-01-01T21:25", "2027-01-02T00:25",
    "2027-01-09T19:30", "2027-01-04T20:00", "2027-01-12T21:25",
  ]) {
    expect((await page(at)).items.some(i => i.name === venue), at).toBe(false);
  }
});
