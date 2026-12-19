import { describe, expect, it } from "vitest";
import { AreasResponse, RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const base = "https://example.org/v1/";
const now = new Date("2026-12-19T12:15:00-05:00");
const serve = handler(new Map(readPolicies()), async () => [], () => now);
const post = (body: unknown) => serve(new Request(base + "recommendations", { method: "POST", body: JSON.stringify(body) }));
const page = async (body: unknown) => RecommendationResponse.parse(await (await post(body)).json());

describe("Smithtown phone searches without a calendar connection", () => {
  it("offers each hour from one through ten and returns local options beyond the first three", async () => {
    const data = AreasResponse.parse(await (await serve(new Request(base + "areas"))).json());
    expect(data.areas.find(a => a.id === "smithtown")).toMatchObject({ name: "Smithtown", defaultTravelMode: "drive" });
    const windows = data.filters.windows.map(w => w.minutes);
    expect(windows).toEqual(Array.from({ length: 10 }, (_, n) => 60 * (n + 1)));
    expect(data.limits.windowMinutes.max).toBe(600);
    for (const windowMinutes of windows) {
      const first = await page({ areaId: "smithtown", windowMinutes });
      expect(first.items).toHaveLength(3);
      expect(first.page.nextCursor).toBeTruthy();
      const more = await page({ cursor: first.page.nextCursor });
      const items = [...first.items, ...more.items];
      expect(new Set(items.map(i => i.id)).size).toBe(6);
      for (const i of items) {
        expect(i.location.lon).toBeGreaterThan(-73.45);
        expect(Date.parse(i.timing.finishBy)).toBeLessThanOrEqual(+now + windowMinutes * 60000);
        expect(i.timing.usefulMinutes).toBeGreaterThanOrEqual(i.timing.visit.minMinutes);
      }
    }
    expect((await post({ areaId: "smithtown", windowMinutes: 601 })).status).toBe(400);
  });
  it("accepts an in-town phone location and protects a short trip from distant picks", async () => {
    const request = { areaId: "smithtown", windowMinutes: 60, origin: { lat: 40.855, lon: -73.196 } };
    const result = await page(request);
    expect(result.items).toHaveLength(3);
    expect(result.items.every(i => i.timing.travel.minutes <= 30)).toBe(true);
    expect((await post({ ...request, origin: { lat: 40.936, lon: -73.878 } })).status).toBe(400);
    const long = await page({ areaId: "smithtown", windowMinutes: 300, categories: ["museum"] });
    expect(long.items.some(i => i.name === "Vanderbilt Museum")).toBe(true);
  });
  it("keeps the three o'clock games out of a lunch break and removes expired exhibits", async () => {
    const request = { areaId: "smithtown", eventsOnly: true, windowMinutes: 60 };
    const lunch = await page(request);
    expect(lunch.items.some(i => i.name.includes("Mighty"))).toBe(true);
    expect(lunch.items.some(i => i.name.includes("Tabletop"))).toBe(false);
    const evening = await page({ ...request, at: "2026-12-19T18:00:00-05:00" });
    expect(evening.items.some(i => i.name.includes("Mighty"))).toBe(false);
    expect(evening.items.find(i => i.name.includes("Tabletop"))?.event?.endsAt).toBe("2026-12-20T04:00:00.000Z");
    const music = await page({ ...request, windowMinutes: 600, categories: ["live_music"] });
    expect(music.items).toHaveLength(3);
    expect(music.items.every(i => i.status === "check_first")).toBe(true);
  });
});
