import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const name = "New Rochelle Public Library";
const policies = new Map(readPolicies());

async function page(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "new_rochelle", origin: { lat: 40.9115, lon: -73.783 }, travelMode: "walk",
      company: "alone", youngestAge: 25, mood: "culture", taste: [{ interest: "art", weight: 1 }],
      windowMinutes: 55, backBy: new Date(+now + 55 * 60_000).toISOString(),
      budget: { kind: "free" }, ...options,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it("offers a short, free, specific after-work art stop on foot when the library is open", async () => {
  const { items, request } = await page("2027-01-04T18:10");
  const item = items[0];
  expect(item).toMatchObject({
    name, status: "ready", price: { kind: "free" }, event: null,
    timing: { closesAt: "2027-01-05T01:00:00.000Z" },
  });
  expect(item?.copy.sentence).toContain("tile wall by the Ossie Davis Theater");
  expect(+new Date(item!.timing.finishBy)).toBeLessThan(+new Date(request.backBy!));
});

it("keeps the early holiday close, Wednesday close, expiry and supervision rule", async () => {
  const eve = await page("2026-12-31T12:20");
  expect(eve.items.find(item => item.name === name)?.timing.closesAt).toBe("2026-12-31T18:00:00.000Z");
  for (const at of ["2026-12-31T12:53", "2027-01-01T14:00", "2027-01-06T18:10", "2027-01-11T14:00"]) {
    expect((await page(at)).items.some(item => item.name === name), at).toBe(false);
  }
  const family = await page("2027-01-04T18:10", { company: "family", youngestAge: 8 });
  expect(family.items.find(item => item.name === name)).toMatchObject({
    status: "check_first", caveats: expect.arrayContaining([expect.objectContaining({ code: "ADMISSION_UNCONFIRMED" })]),
  });
  expect((await page("2027-01-04T18:10", { youngestAge: 8 })).items.some(item => item.name === name)).toBe(false);
});

it("keeps a matching family performance ahead of the self-guided stop at the same library", async () => {
  const { items } = await page("2026-12-28T10:15", {
    company: "family",
    youngestAge: 6,
    taste: [{ interest: "live_music", weight: 1 }],
    windowMinutes: 100,
    backBy: "2026-12-28T16:55:00.000Z",
    budget: { kind: "max", currency: "USD", maxCents: 3000 },
  });
  expect(items[0]?.name).toContain("Musiquita");
});
