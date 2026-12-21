import { describe, expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function venues(now: Date) {
  const plan = {
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, company: "friends", youngestAge: 23,
    mood: "culture", taste: [{ interest: "live_music", weight: 1 }], windowMinutes: 300,
    budget: { kind: "max", maxCents: 2500, currency: "USD" },
  };
  const page = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let result = page(plan);
  const items = [...result.items];
  while (result.page.nextCursor) {
    result = page({ cursor: result.page.nextCursor });
    items.push(...result.items);
  }
  return (name: string) => items.find(item => item.name === name)!;
}

describe("venue departure prompts", () => {
  it("waits for the trip itself to reach opening before saying Go now", () => {
    const now = new Date("2026-12-29T10:25:00-05:00");
    const find = venues(now);
    const booth = find("Autophoto");
    const departure = Date.parse(booth.timing.leaveAt);
    expect(departure).toBeGreaterThan(+now);
    expect(booth.copy.action).toBe("Leave later");
    expect(find("Astor Place Cube").copy.action).toBe("Go now");
    expect(venues(new Date(departure - 1))("Autophoto").copy.action).toBe("Leave later");
    // The plan includes five minutes for admission. Walking there takes only three.
    expect(venues(new Date(departure))("Autophoto").copy.action).toBe("Opens at 12pm");
    const walkAt = Date.parse(booth.timing.arriveAt) - booth.timing.travel.minutes * 60_000;
    expect(venues(new Date(walkAt - 1))("Autophoto").copy.action).toBe("Opens at 12pm");
    expect(venues(new Date(walkAt))("Autophoto").copy.action).toBe("Go now");
  });

  it("keeps booking and verification instructions for later departures", () => {
    const now = new Date("2026-12-23T09:15:00-05:00");
    const find = venues(now);
    for (const [name, action] of [["Brooklyn Charm", "Check first"], ["International Center of Photography", "Book"]] as const) {
      const venue = find(name);
      expect(Date.parse(venue.timing.leaveAt)).toBeGreaterThan(+now);
      expect(venue.copy.action).toBe(action);
    }
  });
});
