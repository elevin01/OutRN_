import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function dining(time: string, cap: number, company = "alone") {
  const breakfast = time.startsWith("20T");
  const now = new Date("2026-12-" + time + ":00-05:00");
  const read = (input: unknown) => RecommendationResponse.parse(search(input, now, [], policies, false));
  let page = read({
    areaId: breakfast ? "white_plains" : "bronxville",
    origin: breakfast ? { lat: 41.034, lon: -73.764 } : { lat: 40.9413763, lon: -73.8373709 },
    windowMinutes: breakfast ? 120 : 90, company, youngestAge: company === "family" ? 7 : 23,
    ...(breakfast && { backBy: new Date(+now + 120 * 60_000).toISOString() }),
    mood: "food", categories: ["restaurant"], budget: { kind: "max", maxCents: cap, currency: "USD" },
  });
  // A new nearby counter can move a restaurant off page one. Check
  // the actual dish and caveats wherever the restaurant appears.
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
    expect(items.length).toBeLessThanOrEqual(90);
  }
  return items;
}

it("respects the price of the suggested dish without treating it as a meal quote", () => {
  const tavern = (cap: number) => dining("21T18:00", cap).find(i => i.name === "Whitebird Tavern")!;
  expect(dining("21T18:00", 1199).map(i => i.copy.sentence).join(" ")).not.toMatch(/shishito|crudo/i);
  for (const cap of [1200, 1500, 2799]) {
    const item = tavern(cap);
    expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
    expect(item.copy.sentence).toContain("shishito");
    expect(item.copy.sentence).not.toMatch(/crudo/i);
  }
  expect(tavern(2800).copy.sentence).toContain("crudo");
});

it("does not quote a superseded dinner menu during lunch or dinner", () => {
  for (const time of ["21T12:30", "21T18:00"]) {
    const bistro = dining(time, 1500).find(i => i.name.startsWith("Rosie's"))!;
    expect(bistro.copy.sentence).toContain("lunch");
    expect(bistro.copy.sentence).not.toMatch(/ravioli/i);
  }
});

it("keeps a morning breakfast within a family's or friends' 10 am return deadline", () => {
  for (const group of ["family", "friends"]) {
    const lounge = dining("20T08:00", 2500, group).find(i => i.name === "The Opus Lobby Lounge")!;
    expect(lounge.status).toBe("check_first");
    expect(lounge.copy.sentence).toMatch(/breakfast/i);
    expect(lounge.copy.sentence).not.toMatch(/date|gallery|noon/i);
  }
});
