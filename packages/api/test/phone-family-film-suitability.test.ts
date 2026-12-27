import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const now = new Date("2026-12-28T12:15:00-05:00");
const holidayRomance = "Film: Carol (DCP)";

function films(youngestAge: number | undefined, categories?: string[]) {
  function read(body: unknown) {
    return RecommendationResponse.parse(search(body, now, [], policies, false));
  }
  let page = read({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
    company: "family", youngestAge, categories, mood: "culture", windowMinutes: 200,
    taste: [{ interest: "film", weight: 1 }],
    budget: { kind: "max", maxCents: 3000, currency: "USD" },
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  return items.filter((item) => item.name === holidayRomance);
}

it("keeps R-rated films off every page of mixed suggestions for young children", () => {
  expect(films(7)).toHaveLength(0);
  expect(films(12, ["cinema", "activity"])).toHaveLength(0);
});

it("keeps the guardian caveat when a film is requested directly or a child's age is older or unknown", () => {
  for (const picks of [films(7, ["cinema"]), films(7, ["cinema", "cinema"]), films(13), films(undefined)]) {
    expect(picks).toHaveLength(1);
    expect(picks[0]).toMatchObject({ status: "check_first", ageLimit: null });
    expect(picks[0]!.caveats).toContainEqual(expect.objectContaining({ code: "FILM_GUARDIAN_REQUIRED" }));
  }
});
