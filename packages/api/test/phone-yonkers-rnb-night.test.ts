import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Dance to DJ Zacrichh’s R&B set";
const date = "2027-01-22";

async function choices(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 105;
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
  return RecommendationResponse.parse(await response.json());
}

it("offers the free DJ set with a separate seating check and a firm return", async () => {
  const page = await choices(`${date}T19:20`);
  const item = page.items.slice(0, 3).find(choice => choice.name === title);
  expect(item).toMatchObject({
    placeName: "Yonkers Brewing Co.", status: "check_first", price: { kind: "free", evidence: "published" },
    ageLimit: { evidence: "estimate" },
    caveats: expect.arrayContaining([expect.objectContaining({ code: "ADMISSION_UNCONFIRMED", required: true })]),
    event: { startsAt: "2027-01-23T01:00:00.000Z", endsAt: "2027-01-23T04:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://www.yonkersbrewing.com/event-details-registration/r-b-night-ii-with-dj-zacrichh" },
  });
  expect(item?.copy.sentence).toContain("Doors at 7, DJ at 8");
  expect(item?.copy.sentence).toContain("Seating is booked separately");
  expect(item?.copy.sentence).toContain("check age rules");
  expect(Date.parse(item!.timing.finishBy) + item!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(page.request.backBy!));
});

it("keeps a brewery event with unverified age rules out of family searches", async () => {
  const page = await choices(`${date}T19:10`, { company: "family", youngestAge: 14, windowMinutes: 150 });
  expect(page.items.some(choice => choice.name === title)).toBe(false);
});

it("omits the set for late arrivals, short returns and other dates", async () => {
  const scenarios: [string, Partial<RecommendationRequest>?][] = [
    [`${date}T19:59`],
    [`${date}T20:10`],
    [`${date}T22:00`],
    [`${date}T23:00`],
    [`${date}T19:35`, { windowMinutes: 45 }],
    ["2027-01-15T19:20"],
    ["2027-01-23T19:20"],
    ["2027-01-29T19:20"],
  ];
  for (const [time, options] of scenarios) {
    const page = await choices(time, options);
    expect(page.items.some(choice => choice.name === title), time).toBe(false);
  }
});
