import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Dobbs Ferry Waterfront Park";
const plaque = { lat: 41.012986, lon: -73.880194 };
const downtown = { lat: 41.0134, lon: -73.8769 };

async function waterfront(at: string, overrides: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = overrides.windowMinutes ?? 65;
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "irvington", origin: downtown, travelMode: "walk", windowMinutes,
      backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
      mood: "active", taste: [{ interest: "outdoors", weight: 1 }],
      company: "alone", youngestAge: 24, budget: { kind: "free" }, ...overrides,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["alone", "the history plaque"],
  ["friends", "Groups of 12+ need a permit"],
] as const)("offers the late Hudson walk with a usable map pin for %s", async (company, personalTip) => {
  const page = await waterfront("2027-01-02T21:50", { company });
  const item = page.items.slice(0, 3).find(pick => pick.placeName === name);
  expect(item).toMatchObject({
    status: "ready", kind: "venue", location: plaque, parking: null,
    price: { kind: "free", evidence: "published" },
    timing: { closesAt: "2027-01-03T04:00:00.000Z", travel: { mode: "walk" } },
    actions: { websiteUrl: "https://ecode360.com/50023523" },
  });
  const directions = new URL(item!.actions.directionsUrl);
  expect(directions.searchParams.get("destination")).toBe("41.012986,-73.880194");
  expect(directions.searchParams.get("travelmode")).toBe("walking");
  expect(item!.copy.sentence).toContain("High Street bridge");
  expect(item!.copy.sentence).toContain(personalTip);
  expect(item!.copy.sentence).toContain("icy or flooded");
  const returnAt = Date.parse(item!.timing.finishBy) + item!.timing.travel.minutes * 60_000;
  expect(returnAt).toBeLessThanOrEqual(Date.parse(page.request.backBy!));
});

it("keeps the published adult supervision rule for parties with children", async () => {
  const page = await waterfront("2027-01-02T21:50", { company: "family", youngestAge: 12 });
  const item = page.items.find(pick => pick.placeName === name);
  expect(item).toMatchObject({
    status: "check_first", copy: { sentence: expect.stringContaining("Adults supervise under-18s") },
  });
  expect(item?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
});

it("offers the walk through the last reviewed evening", async () => {
  expect((await waterfront("2027-01-07T21:50")).items.map(item => item.placeName)).toContain(name);
});

it("does not suggest an impractical late walk or carry the reviewed hours forward", async () => {
  const checks: [string, Partial<RecommendationRequest>?][] = [
    ["2026-12-28T21:50"],
    ["2027-01-02T21:50", { youngestAge: 16 }],
    ["2027-01-02T21:50", { origin: { lat: 41.039, lon: -73.868 } }],
    ["2027-01-02T21:50", { windowMinutes: 30 }],
    ["2027-01-02T22:50"],
    ["2027-01-02T23:01"],
    ["2027-01-08T21:50"],
  ];
  for (const [at, overrides] of checks) {
    expect((await waterfront(at, overrides)).items.map(item => item.placeName), at).not.toContain(name);
  }
});
