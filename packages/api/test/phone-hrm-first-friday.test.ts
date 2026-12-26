import { expect, it } from "vitest";
import type { RecommendationRequest } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const museum = "Hudson River Museum";
const sound = "Explore Aquatic Sound Journey beneath Maya Lin’s sculpture";
const sketch = "Sketch the river and gallery art with Carolina Amarillo";

function evening(at: string, windowMinutes: number, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  return search({
    areaId: "yonkers", origin: { lat: 40.954, lon: -73.895 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "friends", youngestAge: 25, eventsOnly: true, budget: { kind: "free" }, ...options,
  }, now, [], policies, false);
}

it("fits the free gallery program into a short music outing without promising a set or entry", () => {
  const music: Partial<RecommendationRequest> = {
    categories: ["live_music"], taste: [{ interest: "live_music", weight: 1 }],
  };
  const [pick] = evening("2027-01-08T18:20", 75, music).items;
  expect(pick).toMatchObject({
    name: sound, placeName: museum, status: "check_first", ageLimit: null,
    price: { kind: "free", evidence: "published" },
    event: {
      startsAt: "2027-01-08T22:00:00.000Z", endsAt: "2027-01-09T01:00:00.000Z",
      entryCutoffAt: null, dropIn: true, lateEntry: true,
    },
    timing: { arriveAt: "2027-01-08T23:27:00.000Z", finishBy: "2027-01-09T00:28:00.000Z", usefulMinutes: 61 },
    actions: { websiteUrl: "https://www.hrm.org/events/free-first-fridays-aquatic-sound-journey/" },
  });
  expect(pick?.copy.sentence).toContain("Check last entry and Daniel Lauter’s set time.");
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(evening("2027-01-08T17:05", 65, { ...music, company: "alone" }).items[0]?.name).toBe(sound);
  expect(evening("2027-01-08T19:25", 60, music).items.some(item => item.name === sound)).toBe(false);
  expect(evening("2027-01-09T18:20", 75, music).items.some(item => item.name === sound)).toBe(false);
});

it("chooses the bilingual lobby workshop for a family who likes art and respects its earlier finish", () => {
  const art: Partial<RecommendationRequest> = {
    company: "family", youngestAge: 8, taste: [{ interest: "art", weight: 1 }],
  };
  const [pick] = evening("2027-01-08T18:20", 75, art).items;
  expect(pick).toMatchObject({
    name: sketch, placeName: museum, status: "check_first",
    price: { kind: "free", evidence: "published" },
    event: { startsAt: "2027-01-08T22:30:00.000Z", endsAt: "2027-01-09T00:30:00.000Z", dropIn: true },
    timing: { usefulMinutes: 61 },
    actions: { websiteUrl: "https://www.hrm.org/calendar/" },
  });
  expect(pick?.copy.sentence).toContain("English and Spanish");
  expect(evening("2027-01-08T19:05", 80, art).items.some(item => item.name === sketch)).toBe(false);
  expect(evening("2027-01-15T18:20", 75, art).items.some(item => item.name === sketch)).toBe(false);
});

it("offers one museum visit in the first broad results", () => {
  const nearby = evening("2027-01-08T18:20", 75, {
    taste: [{ interest: "art", weight: 1 }, { interest: "live_music", weight: 1 }],
  });
  const museumItems = nearby.items.filter(item => item.placeName === museum);
  expect(museumItems).toHaveLength(1);
  expect([sound, sketch]).toContain(museumItems[0]?.name);
});
