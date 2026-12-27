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
  it("keeps saved food picks for Any, and restricts all Active pages to participation", async () => {
    expect((await page(plan)).items[0]?.name).toBe("East Harbor Seafood Restaurant");
    // A person who already passed on the evening walk should still see other activities across pages.
    const events = await page({ ...plan, mood: "active", eventsOnly: true });
    const walk = events.items.find(i => i.name.includes("Walled Garden"))!;
    const remaining = { ...plan, mood: "active", dismissedIds: [walk.id] };
    const first = await page(remaining);
    expect(first.items.map(i => i.name)).toEqual(expect.arrayContaining([
      "Esplanade Park", "Monster Mini Golf Yonkers", "GOLFZON Social Scarsdale",
    ]));
    expect(first.page.nextCursor).toBeTruthy();
    const next = await page({ cursor: first.page.nextCursor });
    expect(next.items.map(i => i.name)).toEqual(expect.arrayContaining([
      "Skate on Cross County’s pop-up synthetic rink", "The Rock Club", "Westchester Table Tennis Center",
    ]));
    expect(next.items.find(i => i.name.includes("synthetic rink"))?.status).toBe("check_first");
    const third = await page({ cursor: next.page.nextCursor });
    // A variable walk-in rate is not Ready now; keep it available after ready activities.
    expect(third.items.find(i => i.name === "Bowlero White Plains")).toMatchObject({
      status: "check_first", caveats: expect.arrayContaining([expect.objectContaining({ code: "GAME_RATE_UNCONFIRMED" })]),
    });
    for (const item of third.items) expect(item.name).toMatch(/Bowlero|HAPIK|GolfCave|Archery/);
    const ids = [...first.items, ...next.items, ...third.items].map(i => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    const remainingEvents = await page({ ...remaining, eventsOnly: true });
    expect(remainingEvents.items.map(i => i.name)).toEqual(["Skate on Cross County’s pop-up synthetic rink"]);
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

describe("Saturday night in Yonkers", () => {
  const plan = { areaId: "yonkers", windowMinutes: 180, travelMode: "drive" };
  async function picks(time: string, body: unknown, day = 19) {
    const at = new Date("2026-12-" + day + "T" + time + ":00-05:00");
    const respond = handler(new Map(readPolicies()), async () => [], () => at);
    const r = await respond(new Request("https://example.org/v1/recommendations", {
      method: "POST", body: JSON.stringify(body),
    }));
    expect(r.status).toBe(200);
    return RecommendationResponse.parse(await r.json());
  }

  it("shows three different full outings, preserving checks on later pages", async () => {
    let result = await picks("21:52", plan);
    expect(result.items.map(i => i.name)).toEqual([
      "Homefield Bowl", "The Corner Pocket", "GOLFZON Social Scarsdale",
    ]);
    expect(result.items.every(i => i.status === "ready" && i.timing.usefulMinutes >= 60)).toBe(true);
    const items = [...result.items];
    while (result.page.nextCursor) {
      result = await picks("21:52", { cursor: result.page.nextCursor });
      items.push(...result.items);
      expect(items.length).toBeLessThanOrEqual(90);
    }
    expect(new Set(items.map(i => i.id)).size).toBe(items.length);
    expect(items.some(i => i.name === "NYCE Gourmet Deli")).toBe(false); // Before the current review.
    expect(items.find(i => i.name.includes("Pelham Manor"))).toMatchObject({ status: "check_first" });
  });

  it("keeps the refreshed counter stop after ready full outings and moves the variable-rate lane to a later page", async () => {
    let result = await picks("21:52", plan, 26);
    const items = [...result.items];
    while (result.page.nextCursor) {
      result = await picks("21:52", { cursor: result.page.nextCursor }, 26);
      items.push(...result.items);
      expect(items.length).toBeLessThanOrEqual(90);
    }
    // The late sit-down meal and the second bowling alley fit before the quick counter stop.
    expect(items.slice(0, 5).map(i => i.name)).toEqual([
      "Homefield Bowl", "The Corner Pocket", "GOLFZON Social Scarsdale", "Crosstown Diner", "Bowlerland",
    ]);
    expect(items.slice(0, 5).every(i => i.status === "ready" && i.timing.usefulMinutes >= 60)).toBe(true);
    expect(items[5]).toMatchObject({ name: "NYCE Gourmet Deli" });
    expect(items.findIndex(i => i.name === "Bowlero White Plains")).toBeGreaterThanOrEqual(3);
    expect(items.find(i => i.name === "Bowlero White Plains")).toMatchObject({ status: "check_first" });
    expect(new Set(items.map(i => i.id)).size).toBe(items.length);
  });

  it.each([24, 25, 31])("avoids unverified deli hours on Dec %i", async day => {
    const result = await picks("21:52", { ...plan, mood: "food" }, day);
    expect(result.items.some(i => i.name === "NYCE Gourmet Deli")).toBe(false);
  });

  it("quotes the local online menu and gives a way to check the actual price", async () => {
    for (const [maxCents, dish] of [[1000, "The Bronx"], [1500, "chicken over rice"]] as const) {
      const result = await picks("17:30", {
        ...plan, origin: { lat: 40.9347, lon: -73.8999 }, mood: "food", windowMinutes: 75, company: "alone",
        taste: [{ interest: "food", weight: 1 }], budget: { kind: "max", maxCents, currency: "USD" },
      }, 28);
      const first = result.items[0]!;
      expect(first).toMatchObject({ name: "NYCE Gourmet Deli", status: "check_first", actions: { phone: "+1 914-410-4014" } });
      expect(first.copy.sentence).toContain(dish);
      expect(first.copy.sentence).toMatch(/Uber Eats.*counter price/);
      expect(first.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
    }
  });

  it("preserves intent, saved preferences, brief breaks and dismissals", async () => {
    const favorite = await picks("21:52", { ...plan, taste: [{ interest: "food", weight: 1 }] }, 26);
    expect(favorite.items.slice(0, 2).map(item => item.name)).toEqual(["Crosstown Diner", "NYCE Gourmet Deli"]);
    expect(favorite.items[0]?.reasons.map(r => r.code)).toContain("TASTE_MATCH");
    for (const extra of [{ mood: "food" }, { windowMinutes: 60 }, { categories: ["restaurant"] }]) {
      expect((await picks("21:52", { ...plan, ...extra }, 26)).items[0]?.name).toBe("NYCE Gourmet Deli");
    }
    const active = await picks("21:52", { ...plan, mood: "active", taste: [{ interest: "food", weight: 1 }] });
    expect(active.items.map(i => i.name)).toEqual(["Homefield Bowl", "GOLFZON Social Scarsdale", "Bowlero White Plains"]);
    const dismissedIds = active.items.map(i => i.id);
    const more = await picks("21:52", { ...plan, mood: "active", dismissedIds });
    expect(more.items).toMatchObject([{ name: "Block Golf East Village", status: "check_first" }]);
    expect(more.items[0]!.timing.usefulMinutes).toBeGreaterThanOrEqual(60);
    expect((await picks("21:52", { ...plan, mood: "active", dismissedIds, backBy: "2026-12-19T23:42:00-05:00" })).items).toEqual([]);
    dismissedIds.push(more.items[0]!.id);
    expect((await picks("21:52", { ...plan, mood: "active", dismissedIds })).items).toEqual([]);
  });

  it("drops a late simulator session and offers karaoke with the door check intact", async () => {
    const later = await picks("23:00", plan);
    expect(later.items.some(i => i.name.includes("GOLFZON"))).toBe(false);
    expect(later.items[2]).toMatchObject({ name: "Saturday karaoke at Olibar", status: "check_first",
      caveats: [expect.objectContaining({ code: "ADMISSION_UNKNOWN" })] });
    const family = await picks("23:00", { ...plan, company: "family", youngestAge: 9 });
    expect(family.items.every(i => i.category.id !== "bar")).toBe(true);
  });
});
