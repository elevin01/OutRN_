import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Join Angel Elektra and Shay D’Pines for a Drag Race watch party";
const at = "2027-01-08T18:30";

async function choices(time: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(time + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 125;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const request: RecommendationRequest = {
    areaId: "yonkers", origin: { lat: 40.9363, lon: -73.9023 }, travelMode: "walk",
    company: "friends", youngestAge: 26, windowMinutes, backBy, eventsOnly: true,
    taste: [{ interest: "nightlife", weight: 1 }], budget: { kind: "free" }, ...options,
  };
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("offers the dated watch party to downtown walkers with a firm return and an honest reservation check", async () => {
  const item = (await choices(at)).slice(0, 3).find(choice => choice.name === title);
  expect(item).toMatchObject({
    placeName: "Yonkers Brewing Co.", status: "check_first", price: { kind: "free", evidence: "published" },
    ageLimit: { evidence: "estimate" },
    caveats: expect.arrayContaining([expect.objectContaining({ code: "ADMISSION_UNCONFIRMED", required: true })]),
    event: { startsAt: "2027-01-09T00:00:00.000Z", endsAt: "2027-01-09T04:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://toast.app/r/yonkersbrewing/experiences/drag-show-with-angel-elektra-shay-d-pines" },
  });
  expect(item?.copy.sentence).toContain("$20 per guest for no-show or cancellation within 24h");
  expect(item?.copy.sentence).toContain("about age rules");
  expect(Date.parse(item!.timing.finishBy)).toBeLessThan(Date.parse("2027-01-09T01:35:00.000Z"));
});

it("omits the watch party for missed arrivals, short returns and unlisted days", async () => {
  const contains = (items: Awaited<ReturnType<typeof choices>>) => items.some(item => item.name === title);
  expect(contains(await choices("2027-01-08T18:59"))).toBe(false);
  expect(contains(await choices("2027-01-08T19:30"))).toBe(false);
  expect(contains(await choices(at, { windowMinutes: 42 }))).toBe(false);
  expect(contains(await choices(at, { categories: ["live_music"] }))).toBe(false);
  expect(contains(await choices("2027-01-07T18:30"))).toBe(false);
  expect(contains(await choices("2027-01-15T18:30"))).toBe(false);
});
