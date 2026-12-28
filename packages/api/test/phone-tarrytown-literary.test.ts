import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const shop = "Transom Bookshop";
const writersCenter = "Hudson Valley Writers Center";
const eventRequest = { travelMode: "drive", eventsOnly: true, windowMinutes: 220 } satisfies Partial<RecommendationRequest>;
const cap = (maxCents: number) => ({ kind: "max", maxCents, currency: "USD" } as const);

async function suggestions(at: string, extras: Partial<RecommendationRequest> = {}) {
  const now = new Date(at + ":00-05:00");
  const windowMinutes = extras.windowMinutes ?? 75;
  const serve = handler(policies, async () => [], () => now);
  const request: RecommendationRequest = {
    areaId: "irvington", origin: { lat: 41.0769, lon: -73.862 }, travelMode: "walk",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company: "alone", youngestAge: 25, taste: [{ interest: "books", weight: 1 }],
    budget: cap(1500), ...extras,
  };
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it.each([
  ["2026-12-28", "alone", "Sleepy Hollow folklore picks"],
  ["2027-01-02", "family", "pick a cover from the kids’ shelves"],
] as const)("offers a short after-dark browse on %s", async (day, company, copy) => {
  const [first] = await suggestions(day + "T17:05", { company, youngestAge: company === "family" ? 8 : 25 });
  expect(first).toMatchObject({
    name: shop, status: "check_first", price: { kind: "unknown" },
    timing: { travel: { mode: "walk" }, closesAt: day + "T23:00:00.000Z" },
  });
  expect(first?.copy.sentence).toContain(copy);
});

it.each(["2026-12-31T17:05", "2027-01-01T17:05", "2027-01-02T17:48", "2027-01-11T17:05"])(
  "omits the shop on unverified holidays, too close to closing and after the review window (%s)", async at => {
    expect((await suggestions(at)).map(item => item.name)).not.toContain(shop);
  },
);

it("offers the in-person Open Write ticket only when the full price fits", async () => {
  const [first] = await suggestions("2027-01-09T18:50", { ...eventRequest, company: "date", budget: cap(1025) });
  expect(first).toMatchObject({
    name: "Draft and swap stories at Open Write", placeName: writersCenter, status: "check_first",
    price: { kind: "paid", minCents: 1025, maxCents: 1025 },
    event: { startsAt: "2027-01-10T00:30:00.000Z", endsAt: "2027-01-10T02:30:00.000Z", lateEntry: false },
  });
  expect(first?.copy.sentence).toContain("former Philipse Manor station building east of the tracks");
  expect((await suggestions("2027-01-09T18:50", { ...eventRequest, budget: cap(1024) }))
    .map(item => item.placeName)).not.toContain(writersCenter);
});

it("offers the free open-mic audience ticket without promising a seat or late entry", async () => {
  const free = { ...eventRequest, budget: { kind: "free" }, company: "friends" } as const;
  const [first] = await suggestions("2027-01-15T18:55", free);
  expect(first).toMatchObject({
    name: "Hear local writers read in the old Philipse Manor station", placeName: writersCenter, status: "check_first",
    price: { kind: "free" },
    event: { startsAt: "2027-01-16T00:30:00.000Z", endsAt: "2027-01-16T03:00:00.000Z", lateEntry: false },
  });
  expect(first?.copy.sentence).toContain("in-person audience seat");
  for (const [time, windowMinutes] of [["2027-01-15T18:55", 170], ["2027-01-15T19:20", 220], ["2027-01-16T18:55", 220]] as const) {
    expect((await suggestions(time, { ...free, windowMinutes })).map(item => item.placeName)).not.toContain(writersCenter);
  }
});
