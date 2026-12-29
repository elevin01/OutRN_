import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Meditate under stars and abstract patterns in the planetarium";
const max = (maxCents: number) => ({ kind: "max", maxCents, currency: "USD" } as const);

async function search(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = options.windowMinutes ?? 95;
  const backBy = new Date(+now + windowMinutes * 60_000).toISOString();
  const body: RecommendationRequest = {
    areaId: "yonkers", origin: { lat: 40.951, lon: -73.892 }, travelMode: "walk", company: "date",
    youngestAge: 27, mood: "culture", taste: [{ interest: "museums", weight: 1 }], budget: max(1500),
    windowMinutes, backBy, ...options,
  };
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each([
  ["2027-01-02", "date", 27],
  ["2027-01-03", "family", 13],
] as const)("offers the 10:30 am meditation on %s for a nearby %s outing", async (day, company, youngestAge) => {
  const { items, request } = await search(day + "T10:05", { company, youngestAge });
  const pick = items.slice(0, 3).find(item => item.name === title);
  expect(pick).toMatchObject({
    placeName: "Hudson River Museum",
    status: "check_first",
    ageLimit: null,
    price: { kind: "paid", minCents: 1500, maxCents: 1500, evidence: "published", per: "person" },
    event: { startsAt: day + "T15:30:00.000Z", endsAt: day + "T16:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: "https://www.hrm.org/events/exquisite-patterns-meditation-under-the-dome/" },
  });
  expect(pick?.copy.sentence).toContain("adults and teens");
  expect(pick?.copy.sentence).toContain("Museum entry covers it ($8 ages 13–18 at standard rate).");
  expect(pick?.copy.sentence).toContain("Register ahead and confirm early entry.");
  expect(pick?.caveats).toContainEqual(expect.objectContaining({ code: "ADMISSION_UNCONFIRMED", required: true }));
  expect(Date.parse(pick!.timing.finishBy) + pick!.timing.travel.minutes * 60_000)
    .toBeLessThanOrEqual(Date.parse(request.backBy!));
});

it("matches the published audience and uses the youth rate for a solo teen", async () => {
  const at = "2027-01-02T10:05";
  const meditation = async (options: Partial<RecommendationRequest>) =>
    (await search(at, options)).items.find(item => item.name === title);
  for (const youngestAge of [6, 12]) {
    expect(await meditation({ company: "family", youngestAge })).toBeUndefined();
  }
  expect(await meditation({ company: "family", youngestAge: undefined })).toBeUndefined();
  expect((await meditation({ company: "friends", youngestAge: undefined }))?.copy.sentence).toContain("For adults and teens.");
  expect(await meditation({ company: "alone", youngestAge: 18, budget: max(800) })).toMatchObject({
    ageLimit: null, price: { kind: "paid", minCents: 800, maxCents: 800, evidence: "published", per: "person" },
  });
  expect(await meditation({ company: "alone", youngestAge: 18, budget: max(799) })).toBeUndefined();
});

it("omits the meditation after departure closes or when the schedule, return or budget cannot fit", async () => {
  const hasMeditation = async (at: string, options?: Partial<RecommendationRequest>) =>
    (await search(at, options)).items.some(item => item.name === title);
  for (const at of ["2027-01-01T10:05", "2027-01-02T10:27", "2027-01-03T10:35", "2027-01-09T10:05"]) {
    expect(await hasMeditation(at), at).toBe(false);
  }
  const at = "2027-01-02T10:05";
  expect(await hasMeditation(at, { windowMinutes: 50 })).toBe(false);
  expect(await hasMeditation(at, { budget: { kind: "free" } })).toBe(false);
  expect(await hasMeditation(at, { budget: max(1499) })).toBe(false);
  expect(await hasMeditation(at, { categories: ["live_music"] })).toBe(false);
});
