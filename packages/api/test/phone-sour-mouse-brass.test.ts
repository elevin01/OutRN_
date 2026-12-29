import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Brass Meets World";

async function music(at: string, youngestAge = 21, windowMinutes = 95) {
  const now = new Date(at + ":00-05:00");
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const query: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7185, lon: -73.9876 }, travelMode: "walk",
    company: "friends", youngestAge, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "free" },
    windowMinutes, backBy,
  };
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(query),
  }));
  expect(response.status).toBe(200);
  return { items: RecommendationResponse.parse(await response.json()).items, backBy };
}

it("offers the reachable January 16 brass set and keeps entry a check", async () => {
  const { items, backBy } = await music("2027-01-16T21:40");
  const pick = items[0];
  expect(pick).toMatchObject({
    name: expect.stringContaining(name), placeName: "Sour Mouse", status: "check_first",
    price: { kind: "free", evidence: "published" }, ageLimit: { minAge: 21 }, interests: ["live_music"],
    event: { startsAt: "2027-01-17T03:00:00.000Z", endsAt: "2027-01-17T05:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://www.sourmousenyc.com/events" },
  });
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(pick?.copy.sentence).toContain("any drink minimum");
  expect(Date.parse(pick!.timing.finishBy)).toBeLessThanOrEqual(Date.parse(backBy));
});

it("keeps Brass out after the start, below age, without enough time, or on other dates", async () => {
  const { items: newYear } = await music("2027-01-01T21:40");
  expect(newYear.some(item => item.name.includes("Star69"))).toBe(true);
  expect(newYear.some(item => item.name.includes(name))).toBe(false);
  for (const [at, age, minutes] of [
    ["2027-01-16T21:40", 20, 95], ["2027-01-16T21:40", 21, 45], ["2027-01-16T22:01", 21, 95],
    ["2027-01-15T21:40", 21, 95], ["2027-01-17T21:40", 21, 95],
  ] as const) {
    const { items } = await music(at, age, minutes);
    expect(items.some(item => item.name.includes(name)), at).toBe(false);
  }
});
