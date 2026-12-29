import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Hear Greg Maryland play an acoustic set at Book Club Bar";
const januaryName = "Hear Patty Keough play an acoustic set at Book Club Bar";
const adamCordero = "Hear Adam Cordero play an acoustic set at Book Club Bar";

function music(at: string, company: "alone" | "date" | "family", youngestAge: number, windowMinutes = 180) {
  const now = new Date(at + ":00-05:00");
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7216, lon: -73.987 }, travelMode: "walk",
    windowMinutes, company, youngestAge, eventsOnly: true,
    categories: ["cinema", "theatre", "live_music"], taste: [{ interest: "live_music", weight: 1 }],
    budget: { kind: "free" },
  }, now, [], policies, false)).items;
}

it.each(["alone", "date"] as const)("surfaces the free Sunday acoustic set for %s", (company) => {
  const item = music("2026-12-27T19:15", company, 24)[0];
  expect(item).toMatchObject({
    name, placeName: "Book Club Bar", status: "check_first", price: { kind: "free" }, ageLimit: { evidence: "estimate" },
    event: { startsAt: "2026-12-28T01:00:00.000Z", endsAt: "2026-12-28T03:00:00.000Z", lateEntry: false },
  });
  expect(item.caveats.map((caveat) => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(item.copy.sentence).toContain("Arrive early for a seat.");
});

it("omits the set after an on-time arrival becomes impossible and on the following Sunday", () => {
  for (const at of ["2026-12-27T19:58", "2027-01-03T19:15"]) {
    expect(music(at, "date", 24).map((item) => item.name)).not.toContain(name);
  }
  expect(music("2026-12-27T19:15", "family", 12).map((item) => item.name)).not.toContain(name);
});

it("offers Patty Keough on the verified January night with free admission and seat uncertainty", () => {
  const item = music("2027-01-03T19:15", "date", 28)[0];
  expect(item).toMatchObject({
    name: januaryName, placeName: "Book Club Bar", status: "check_first", price: { kind: "free" },
    event: { startsAt: "2027-01-04T01:00:00.000Z", endsAt: "2027-01-04T03:00:00.000Z", lateEntry: false },
    actions: { websiteUrl: "https://www.bookclubbar.com/events/6819320270103" },
  });
  expect(item.caveats.map((caveat) => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(item.copy.sentence).toContain("Browse the shelves before the acoustic set at the back.");
});

it("leaves out the January set when too late, too short, or outside the verified date", () => {
  for (const at of ["2027-01-02T19:15", "2027-01-03T19:58", "2027-01-10T19:15"]) {
    expect(music(at, "alone", 23).map((item) => item.name)).not.toContain(januaryName);
  }
  expect(music("2027-01-03T19:15", "alone", 23, 70).map((item) => item.name)).not.toContain(januaryName);
  expect(music("2027-01-03T19:15", "family", 12).map((item) => item.name)).not.toContain(januaryName);
});

async function januaryMusic(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 90;
  const request: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.7238, lon: -73.9834 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "date", youngestAge: 26, eventsOnly: true,
    categories: ["live_music"], taste: [{ interest: "live_music", weight: 1 }],
    budget: { kind: "free" }, ...options,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it("offers the updated Jan 10 performer for a partial free outing with a firm return", async () => {
  const { items, request } = await januaryMusic("2027-01-10T19:43");
  const card = items[0];
  expect(card).toMatchObject({
    name: adamCordero, placeName: "Book Club Bar", status: "check_first", price: { kind: "free", evidence: "published" },
    event: { startsAt: "2027-01-11T01:00:00.000Z", endsAt: "2027-01-11T03:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://www.bookclubbar.com/events/6819820270110" },
  });
  expect(card?.event?.dropIn).toBeUndefined();
  expect(card?.copy.sentence).toContain("No ticket. Check space, age rules and any drink minimum before leaving.");
  expect(card?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
  expect(Date.parse(card!.timing.finishBy)).toBeLessThan(Date.parse(card!.event!.endsAt!));
});

it("omits the Jan 10 set when travel, age policy, or the date is unsuitable", async () => {
  const scenarios: [string, Partial<RecommendationRequest>?][] = [
    ["2027-01-09T19:43"],
    ["2027-01-10T19:43", { company: "family", youngestAge: 12 }],
    ["2027-01-10T19:54"],
    ["2027-01-10T20:15"],
    ["2027-01-11T19:43"],
    ["2027-01-17T19:43"],
  ];
  for (const [at, options] of scenarios) {
    const { items } = await januaryMusic(at, options);
    expect(items.some(item => item.name === adamCordero), at).toBe(false);
  }
});
