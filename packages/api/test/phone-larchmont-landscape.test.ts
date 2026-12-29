import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const gallery = "Mamaroneck Artists Guild";
const culture: RecommendationRequest["categories"] = ["museum", "gallery", "arts_centre", "attraction", "library"];

async function localArt(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 75;
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    areaId: "new_rochelle", origin: { lat: 40.931, lon: -73.762 }, travelMode: "walk",
    company: "date", youngestAge: 26, windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    budget: { kind: "free" }, taste: [{ interest: "art", weight: 1 }], categories: culture, ...options,
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["2027-01-05", "alone", 25],
  ["2027-01-09", "date", 26],
  ["2027-01-23", "family", 9],
] as const)("finds a timed, free Larchmont gallery visit under Art & culture on %s", async (day, company, youngestAge) => {
  const { items, request } = await localArt(day + "T14:00", { company, youngestAge });
  const card = items.slice(0, 3).find(item => item.placeName === gallery);
  expect(card).toMatchObject({
    status: "check_first", price: { kind: "free", evidence: "published" },
    event: { startsAt: day + "T17:00:00.000Z", endsAt: day + "T22:00:00.000Z", dropIn: true, lateEntry: true },
    location: { lat: 40.931134, lon: -73.761033 },
  });
  expect(card?.copy.sentence).toContain("1987 Palmer Ave");
  expect(card?.copy.sentence).toContain("abstract");
  expect(card?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(Date.parse(card!.timing.finishBy) + card!.timing.travel.minutes * 60_000).toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("omits the exhibit on closed days, after the run and when a visit would overrun", async () => {
  for (const at of ["2027-01-04T14:00", "2027-01-10T14:00", "2027-01-11T14:00",
    "2027-01-14T16:50", "2027-01-26T14:00"]) {
    const { items } = await localArt(at, { eventsOnly: true });
    expect(items.some(item => item.placeName === gallery), at).toBe(false);
  }
  const { items } = await localArt("2027-01-05T14:00", { windowMinutes: 30, origin: { lat: 40.9115, lon: -73.783 } });
  expect(items.some(item => item.placeName === gallery)).toBe(false);
});

it("matches the exhibit under Gallery and Culture without treating it as a museum or play session", async () => {
  const at = "2027-01-09T14:00";
  const includesGallery = (page: Awaited<ReturnType<typeof localArt>>) => page.items.some(item => item.placeName === gallery);
  expect(includesGallery(await localArt(at, { categories: ["gallery"], eventsOnly: true }))).toBe(true);
  expect(includesGallery(await localArt(at, { categories: [], mood: "culture" }))).toBe(true);
  expect(includesGallery(await localArt(at, { categories: ["museum", "activity"] }))).toBe(false);
});
