import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const performances = [
  { day: "07", branch: "Riverfront Library", title: "Zev", end: "17:00", lat: 40.9357, lon: -73.9004 },
  { day: "08", branch: "Grinton I. Will Library", title: "Robert", end: "16:45", lat: 40.951, lon: -73.842 },
];

it.each(performances)("only suggests the dated $title performance for a reachable family plan", async show => {
  const request = async ({
    day = show.day, time = "10:58", company = "family", youngestAge = 2, free = false, minutes = 85,
  } = {}) => {
    const now = new Date(`2027-01-${day}T${time}:00-05:00`);
    const serve = handler(policies, async () => [], () => now);
    const response = await serve(new Request("http://localhost/v1/recommendations", {
      method: "POST",
      body: JSON.stringify({
        areaId: "yonkers", origin: { lat: show.lat, lon: show.lon }, travelMode: "walk",
        company, youngestAge, windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000).toISOString(),
        categories: ["live_music"], eventsOnly: true, taste: [{ interest: "live_music", weight: 1 }],
        budget: free ? { kind: "free" } : { kind: "max", maxCents: 1500, currency: "USD" },
      }),
    }));
    expect(response.status).toBe(200);
    return RecommendationResponse.parse(await response.json()).items.find(item => item.name.includes(show.title));
  };

  const pick = await request();
  expect(pick).toMatchObject({
    placeName: show.branch, status: "check_first", price: { kind: "unknown" },
    event: {
      startsAt: `2027-01-${show.day}T16:15:00.000Z`,
      endsAt: `2027-01-${show.day}T${show.end}:00.000Z`, lateEntry: false,
    },
  });
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("PRICE_UNKNOWN");
  for (const options of [
    { minutes: 35 }, { time: "11:16" }, { company: "date", youngestAge: 26 },
    { youngestAge: 13 }, { free: true }, { day: "09" },
  ]) {
    expect(await request(options), JSON.stringify(options)).toBeUndefined();
  }
});
