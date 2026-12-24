import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Take a free Santa photo at Stew Leonard’s";

function yonkers(at: string, company = "family", eventsOnly = false) {
  const result = search({
    areaId: "yonkers", origin: { lat: 40.9652, lon: -73.8687 }, travelMode: "drive",
    windowMinutes: 90, company, youngestAge: company === "family" ? 6 : 23,
    budget: { kind: "free" }, eventsOnly,
  }, new Date(at), [], policies, false);
  return RecommendationResponse.parse(result).items;
}

it("offers the dated Christmas Eve photo as Check First in a free family search", () => {
  const pick = yonkers("2026-12-24T09:30:00-05:00").find((item) => item.name === title);
  expect(pick).toMatchObject({
    name: title, placeName: "Stew Leonard’s, 1 Stew Leonard Drive", status: "check_first", callToAction: "check",
    price: { kind: "free", evidence: "published" }, ageLimit: null,
    location: { lat: 40.9737483, lon: -73.8645107 },
    event: { startsAt: "2026-12-24T15:00:00.000Z", endsAt: "2026-12-24T20:00:00.000Z", entryCutoffAt: null },
    actions: { websiteUrl: "https://stewleonards.com/press-releases/visual-composer-39733/" },
  });
  expect(pick!.copy.sentence).toContain("Call 914-375-4700 to confirm the session and when the line closes.");
});

it("filters the photo for adult-only parties and searches that cannot reach the published start", () => {
  const events = (at: string, company?: string) => yonkers(at, company, true).map((item) => item.name);
  expect(events("2026-12-24T09:40:00-05:00")).toContain(title);
  expect(events("2026-12-24T09:45:00-05:00")).not.toContain(title);
  expect(events("2026-12-24T09:30:00-05:00", "date")).not.toContain(title);
  expect(events("2026-12-25T09:30:00-05:00")).not.toContain(title);
});
