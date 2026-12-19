import { describe, expect, it } from "vitest";
import { scenarios } from "@outrn/contracts/fixtures";
import { RecommendationRequest, type RecommendationItem, type RecommendationResponse } from "@outrn/contracts";
import { eventCards, nextEventPage, eventFilter, foodOnly, happeningRequest, happeningSoon, SOON_MINUTES } from "./happening";

const events = scenarios.find((s) => s.id === "events")!.pages[0]!;
const asOf = Date.parse(events.asOf);
const show = events.items.find((i) => i.kind === "event")!;

const withItems = (items: RecommendationItem[]): RecommendationResponse => ({ ...events, items });
const startingIn = (item: RecommendationItem, minutes: number, love = false): RecommendationItem => ({
  ...item,
  id: `${item.id}-${minutes}-${love}`,
  event: { ...item.event!, startsAt: new Date(asOf + minutes * 60_000).toISOString() },
  reasons: love ? [{ code: "TASTE_MATCH", text: "matches your taste for theatre & dance", required: false, params: { interest: "theatre" } }, ...item.reasons] : item.reasons,
});

describe("happening soon", () => {
  it("nudges an event starting within two hours, never a place", () => {
    expect(happeningSoon(events, asOf)?.name).toBe("The Tenement Follies");
    expect(happeningSoon(withItems(events.items.filter((i) => i.kind === "venue")), asOf)).toBeNull();
    expect(happeningSoon(withItems([startingIn(show, SOON_MINUTES + 30)]), asOf)).toBeNull();
    expect(happeningSoon(undefined, asOf)).toBeNull();
  });

  it("prefers one this person loves over the engine's first", () => {
    // The API's journey to this show includes 32 minutes for travel and admission.
    const first = startingIn(show, 40);
    const loved = startingIn(show, 90, true);
    expect(happeningSoon(withItems([first, loved]), asOf)?.id).toBe(loved.id);
    expect(happeningSoon(withItems([first, startingIn(show, 90)]), asOf)?.id).toBe(first.id);
  });

  it("keeps one on now that the engine still offers (a walk-in pop-up joined late)", () => {
    const popUp: RecommendationItem = {
      ...startingIn(show, -20),
      category: { id: "event_site", label: "Happening" },
      callToAction: "go",
      status: "ready",
      caveats: [],
    };
    expect(happeningSoon(withItems([popUp]), asOf)).toBe(popUp);
    const expired = { ...popUp, event: { ...popUp.event!, departureExpiresAt: events.asOf } };
    expect(happeningSoon(withItems([expired]), asOf)).toBeNull();
  });

  it("stops nudging expired searches and events that have ended", () => {
    expect(happeningSoon(events, Date.parse(events.expiresAt))).toBeNull();
    const ended = {
      ...startingIn(show, -20),
      event: { ...show.event!, departureExpiresAt: undefined, lateEntry: true,
        startsAt: new Date(asOf - 20 * 60_000).toISOString(), endsAt: new Date(asOf).toISOString() },
    };
    expect(happeningSoon(withItems([ended]), asOf)).toBeNull();
  });
});

describe("event search requirements", () => {
  const plan = { areaId: "les", windowMinutes: 120, features: ["wheelchair", "wifi"], youngestAge: 8 };
  it("keeps the whole plan when switching to events and back, with no duplicate nudge", () => {
    const original: RecommendationRequest = {
      ...plan, categories: ["live_music"], travelMode: "transit",
      origin: { lat: 40.72, lon: -73.99 }, budget: { kind: "free" },
      company: "family", dismissedIds: ["00000000-0000-4000-8000-000000000001"],
      taste: [{ interest: "live_music", weight: 0.8 }],
    };
    const only = eventFilter(original, true);
    expect(RecommendationRequest.parse(only)).toEqual({ ...original, eventsOnly: true });
    expect(happeningRequest(only)).toBeNull();
    const mixed = eventFilter(only, false);
    expect(mixed).toEqual(original);
    expect(mixed).not.toHaveProperty("eventsOnly");
    expect(happeningRequest(mixed)?.eventsOnly).toBe(true);
  });
  it("identifies food-only plans without clearing a single requirement", () => {
    expect(foodOnly(plan)).toBe(false);
    for (const constraint of [{ diets: ["vegan"] }, { cuisines: ["thai"] }, { visitStyle: "takeout" as const }]) {
      const search = { ...plan, ...constraint };
      expect(foodOnly(search)).toBe(true);
      expect(eventFilter(eventFilter(search, true), false)).toEqual(search);
    }
  });
  it("preserves accessibility, party and other requirements when dropping a category shortcut", () => {
    expect(happeningRequest({ ...plan, categories: ["bar"], seenIds: [show.id] }))
      .toEqual({ ...plan, eventsOnly: true });
  });
  it("does not send an unrelated event search for a specific food need", () => {
    expect(happeningRequest({ ...plan, diets: ["vegan"] })).toBeNull();
    expect(happeningRequest({ ...plan, cuisines: ["thai"] })).toBeNull();
    expect(happeningRequest({ ...plan, visitStyle: "takeout" })).toBeNull();
  });
});

describe("continuing after a Happening card", () => {
  const cards = [40, 50, 60, 70, 80].map((m) => startingIn(show, m));
  const page = (offset: number, nextCursor: string | null, count: number) => ({
    ...withItems(cards.slice(offset, offset + count)),
    page: { ...events.page, offset, nextCursor },
  });
  const first = page(0, "second", 3);
  const last = page(3, null, 2);

  it("opens the tapped event and keeps every other card reachable in rank order", () => {
    expect(eventCards([first, last], cards[2]!.id)).toEqual([
      cards[2], cards[0], cards[1], cards[3], cards[4],
    ]);
    expect(first.items).toEqual(cards.slice(0, 3));
    expect(eventCards([first, last], "missing")).toEqual(cards);
  });

  it("loads card four only when offered and stops at the end", async () => {
    const calls: string[] = [];
    const load = async (cursor: string) => { calls.push(cursor); return last; };
    expect(await nextEventPage(first, new Set(), load)).toBe(last);
    expect(await nextEventPage(last, new Set(), load)).toBeNull();
    expect(calls).toEqual(["second"]);
  });

  it("steps past dismissed pages, including an entirely dismissed tail", async () => {
    const load = async (cursor: string) => cursor === "second" ? page(3, "third", 1) : page(4, null, 1);
    const dismissed = new Set([cards[3]!.id]);
    expect((await nextEventPage(first, dismissed, load))?.items).toEqual([cards[4]]);
    dismissed.add(cards[4]!.id);
    expect(await nextEventPage(first, dismissed, load)).toBeNull();
  });

  it("rejects a repeated page or another snapshot and propagates network errors", async () => {
    for (const bad of [first, { ...last, requestId: "other" }]) {
      await expect(nextEventPage(first, new Set(), async () => bad)).rejects.toThrow("changed");
    }
    await expect(nextEventPage(first, new Set(), async () => { throw Error("offline"); }))
      .rejects.toThrow("offline");
  });
});
