import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Film: The Angry Birds Movie 3";

async function page(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const windowMinutes = options.windowMinutes ?? 180;
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "new_rochelle", origin: { lat: 40.9115, lon: -73.783 }, travelMode: "walk",
      company: "family", youngestAge: 7, taste: [{ interest: "film", weight: 1 }],
      budget: { kind: "max", maxCents: 2000, currency: "USD" },
      windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(), ...options,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json());
}

it.each(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"])("offers the reachable Regal evening film on %s", async day => {
  const { items, request } = await page(`${day}T18:45`);
  const movie = items.slice(0, 3).find(item => item.name === title);
  const startsAt = new Date(`${day}T19:10:00-05:00`).toISOString();
  expect(movie).toMatchObject({
    placeName: "Regal New Roc", status: "check_first", price: { kind: "unknown" },
    event: { startsAt, endsAt: null, lateEntry: false },
    actions: { websiteUrl: `https://www.fandango.com/regal-new-roc-4dx-imax-and-rpx-aanlc/theater-page?date=${day}` },
  });
  expect(movie?.caveats.map(caveat => caveat.code)).toEqual(expect.arrayContaining([
    "ADMISSION_UNCONFIRMED", "HOURS_APPROXIMATE", "PRICE_UNKNOWN",
  ]));
  expect(movie?.reasons.map(reason => reason.code)).not.toContain("FITS_BUDGET");
  expect(movie?.copy.sentence).toContain("PG, 98 min");
  expect(+new Date(movie!.timing.finishBy)).toBeLessThan(+new Date(request.backBy!));
});

it("leaves just enough time for the 7 pm downtown walk and its entry allowance", async () => {
  const { items } = await page("2026-12-29T19:00");
  expect(items.slice(0, 3).find(item => item.name === title)).toMatchObject({
    timing: { arriveAt: "2026-12-30T00:10:00.000Z", finishBy: "2026-12-30T02:08:00.000Z" },
  });
});

it("keeps too-late starts, short returns, free searches and unlisted dates out", async () => {
  const cases = [
    ["2026-12-29T19:01", {}],
    ["2026-12-29T18:45", { windowMinutes: 150 }],
    ["2026-12-29T18:45", { budget: { kind: "free" } }],
    ["2027-01-01T18:45", {}],
    ["2027-01-02T18:45", {}],
  ] satisfies Array<[string, Partial<RecommendationRequest>]>;
  for (const [at, options] of cases) {
    expect((await page(at, options)).items.some(item => item.name === title), at).toBe(false);
  }
});
