import { describe, expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const now = new Date("2026-12-19T15:10:00-05:00");
const serve = handler(new Map(readPolicies()), async () => [], () => now);
const plan = {
  areaId: "bronxville", origin: { lat: 40.953, lon: -73.844 }, travelMode: "drive",
  windowMinutes: 180, taste: [{ interest: "food", weight: 0.8 }],
};

async function page(body: unknown) {
  const result = await serve(new Request("https://example.org/v1/recommendations", {
    method: "POST", body: JSON.stringify(body),
  }));
  expect(result.status).toBe(200);
  return RecommendationResponse.parse(await result.json());
}

describe("phone mood priority near Tuckahoe Road", () => {
  it("keeps saved food picks for Any, and restricts both Active pages to participation", async () => {
    expect((await page(plan)).items[0]?.name).toBe("East Harbor Seafood Restaurant");
    const first = await page({ ...plan, mood: "active" });
    expect(first.items.map(i => i.name)).toEqual(expect.arrayContaining([
      "Skate on Cross County’s pop-up synthetic rink", "Monster Mini Golf Yonkers", "Bowlero White Plains",
    ]));
    expect(first.page.nextCursor).toBeTruthy();
    const next = await page({ cursor: first.page.nextCursor });
    expect(next.items.length).toBeGreaterThan(0);
    for (const item of next.items) expect(item.name).toMatch(/Rock Club|HAPIK|GolfCave/);
    const events = await page({ ...plan, mood: "active", eventsOnly: true });
    expect(events.items.map(i => i.name)).toEqual(["Skate on Cross County’s pop-up synthetic rink"]);
  });

  it("keeps time, mode, categories and availability caveats when few or no matches fit", async () => {
    const request = { ...plan, mood: "active", travelMode: "walk" };
    const onFoot = await page(request);
    expect(onFoot.items).toHaveLength(1);
    expect(onFoot.items[0]).toMatchObject({ name: "HAPIK Ridge Hill", status: "check_first" });
    expect((await page({ ...request, windowMinutes: 60 })).items).toEqual([]);
    expect((await page({ ...request, categories: ["restaurant"] })).items).toEqual([]);
  });

  it.each([
    ["relaxed", "food", ["outdoors", "cafes", "markets", "books"]],
    ["culture", "food", ["art", "museums", "theatre", "film", "live_music", "comedy"]],
    ["food", "sports", ["food", "cafes"]],
  ] as const)("requires %s even against a max-weight favorite", async (mood, interest, matches) => {
    const result = await page({ ...plan, mood, taste: [{ interest, weight: 1 }] });
    expect(result.items).toHaveLength(3);
    for (const item of result.items) expect(item.interests.some(i => matches.some(m => m === i))).toBe(true);
  });
});
