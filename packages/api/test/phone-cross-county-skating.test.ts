import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { combine } from "../../../deploy/beta/catalog.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";
import { guideEvents } from "../../ingest/src/seasonal.js";

const policies = new Map(readPolicies());
const rink = "Skate on Cross County’s pop-up synthetic rink";
const request = {
  areaId: "yonkers", origin: { lat: 40.928, lon: -73.852 }, travelMode: "walk",
  company: "family", youngestAge: 7, windowMinutes: 180, eventsOnly: true,
  mood: "active", budget: { kind: "max", maxCents: 1500, currency: "USD" },
};

it("keeps Christmas Eve skating out of phone results even when a stale feed still lists it", () => {
  const now = new Date("2026-12-24T11:30:00-05:00");
  const cancelled = guideEvents(now, "yonkers").filter(e => e.id.startsWith("cross-rink:2026-12-24:"));
  expect(cancelled).toHaveLength(4);
  const staleEvents = cancelled.map(e => ({ ...e, id: `calendar-${e.id}`, status: "scheduled" }));
  const feeds = [{ source: "calendars", time: +now, events: staleEvents }];
  expect(combine([], feeds, now)).toHaveLength(4);
  const items = RecommendationResponse.parse(search(request, now, feeds, policies, false)).items;
  expect(items.map(item => item.name)).not.toContain(rink);
});

it("keeps the organizer's next published skate date available to the same family search", () => {
  const now = new Date("2026-12-26T12:30:00-05:00");
  const items = RecommendationResponse.parse(search(request, now, [], policies, false)).items;
  expect(items.find(item => item.name === rink)).toMatchObject({
    status: "check_first",
    event: { startsAt: "2026-12-26T18:00:00.000Z", endsAt: "2026-12-26T18:50:00.000Z", lateEntry: false },
    price: { kind: "paid", minCents: 1200 },
    caveats: [{ code: "HOURS_APPROXIMATE", text: "check with the organizer for weather-related schedule changes" }],
  });
});

it("requires the whole timed skate session to fit a firm return deadline", () => {
  const now = new Date("2026-12-26T12:35:00-05:00");
  const skateWithReturn = (backBy: string) => search({ ...request, backBy }, now, [], policies, false)
    .items.find(item => item.name === rink);

  expect(skateWithReturn("2026-12-26T18:40:00.000Z")).toBeUndefined();
  expect(skateWithReturn("2026-12-26T19:10:00.000Z")).toMatchObject({
    event: { startsAt: "2026-12-26T18:00:00.000Z", endsAt: "2026-12-26T18:50:00.000Z" },
    timing: { finishBy: "2026-12-26T18:50:00.000Z" },
  });
});
