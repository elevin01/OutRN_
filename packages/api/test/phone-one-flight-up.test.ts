import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function jazz(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 100;
  return search({
    areaId: "les", origin: { lat: 40.7086, lon: -74.0123 }, travelMode: "walk",
    company: "family", youngestAge: 8, windowMinutes,
    backBy: new Date(+now + windowMinutes * 60_000).toISOString(), eventsOnly: true, categories: ["live_music"],
    budget: { kind: "max", maxCents: 1500, currency: "USD" }, ...options,
  }, now, [], policies, false).items.find(i => i.placeName === "One Flight Up");
}

it.each(["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"])(
  "offers the dated jazz set on %s with parental supervision and a required drink",
  day => {
    const set = jazz(day + "T15:40");
    expect(set).toMatchObject({
      name: expect.stringContaining("KEYED UP!"), status: "check_first", callToAction: "check", ageLimit: null,
      price: { kind: "unknown" }, event: { startsAt: day + "T21:00:00.000Z", endsAt: day + "T23:00:00.000Z", lateEntry: null },
      timing: { usefulMinutes: 72 },
    });
    expect(set?.copy.sentence).toContain("One drink minimum");
    expect(set?.copy.sentence).toContain("Minors need a parent and cannot sit at the bar");
    expect(set?.caveats.map(note => note.code)).toEqual(expect.arrayContaining(["ADMISSION_UNCONFIRMED", "PRICE_UNKNOWN"]));
    expect(set?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
  },
);

it("honors supervision, strict free, return time, late arrival and the listed dates", () => {
  const at = "2026-12-29T15:40";
  expect(jazz(at, { company: "alone", youngestAge: 17 })).toBeUndefined();
  expect(jazz(at, { company: "alone", youngestAge: 18 })?.status).toBe("check_first");
  expect(jazz(at, { budget: { kind: "free" } })).toBeUndefined();
  expect(jazz(at, { windowMinutes: 60 })).toBeUndefined();
  expect(jazz("2026-12-29T16:02")).toBeUndefined();
  expect(jazz("2027-01-02T15:40")).toBeUndefined();
});

async function jam(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 115;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const query: RecommendationRequest = {
    areaId: "les", origin: { lat: 40.70848, lon: -74.01329 }, travelMode: "walk",
    company: "date", youngestAge: 28, windowMinutes, backBy, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "max", maxCents: 2000, currency: "USD" },
    ...options,
  };
  const response = await handler(policies, async () => [], () => now)(new Request("https://example.test/v1/recommendations", {
    method: "POST", body: JSON.stringify(query),
  }));
  expect(response.status).toBe(200);
  return { items: RecommendationResponse.parse(await response.json()).items, backBy };
}

it("offers the dated late jazz jam with a drink minimum and the published calendar window", async () => {
  const { items, backBy } = await jam("2027-01-09T21:35");
  const pick = items[0];
  expect(pick).toMatchObject({
    name: expect.stringContaining("Jacob Chung"), placeName: "One Flight Up", status: "check_first",
    price: { kind: "unknown" }, interests: ["live_music"],
    event: { startsAt: "2027-01-10T03:00:00.000Z", endsAt: "2027-01-10T04:30:00.000Z", lateEntry: true },
    actions: { websiteUrl: expect.stringContaining("https://www.oneflightupjazz.com/live-music-calendar/jam-session-") },
  });
  expect(pick?.copy.sentence).toContain("One drink minimum");
  expect(pick?.copy.sentence).toContain("Check space");
  expect(pick?.caveats.map(note => note.code)).toContain("PRICE_UNKNOWN");
  expect(pick?.reasons.map(note => note.code)).not.toContain("FITS_BUDGET");
  expect(Date.parse(pick!.timing.finishBy)).toBeLessThanOrEqual(Date.parse(backBy));

  const unrestricted = await jam("2027-01-09T21:35", { budget: { kind: "any" } });
  const walkIn = unrestricted.items[0];
  expect(walkIn).toMatchObject({ name: pick?.name, status: "ready", callToAction: "go", price: { kind: "unknown" } });
  expect(walkIn?.copy.sentence).toContain("Walk in. No cover. One drink minimum (nonalcoholic OK).");
  expect(walkIn?.copy.sentence).toContain("Minors need a parent and can’t sit at the bar. Check space and cost.");
});

it("supports a drop-in visit and excludes free-only, unaccompanied minors and unreachable dates or times", async () => {
  const at = "2027-01-09T21:35";
  const hasJam = async (time: string, options?: Partial<RecommendationRequest>) =>
    (await jam(time, options)).items.some(item => item.name.includes("Jacob Chung"));
  expect(await hasJam("2027-01-09T22:12")).toBe(true);
  expect(await hasJam(at, { company: "family", youngestAge: 17 })).toBe(true);
  expect(await hasJam(at, { company: "alone", youngestAge: 17 })).toBe(false);
  expect(await hasJam(at, { budget: { kind: "free" } })).toBe(false);
  expect(await hasJam(at, { windowMinutes: 45 })).toBe(false);
  expect(await hasJam("2027-01-09T23:05")).toBe(false);
  expect(await hasJam("2027-01-09T23:30")).toBe(false);
  expect(await hasJam("2027-01-10T21:35")).toBe(false);
});
