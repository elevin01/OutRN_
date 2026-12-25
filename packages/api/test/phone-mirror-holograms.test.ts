import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function walk(slot: string, company = "alone") {
  const now = new Date(`${slot}:00-05:00`);
  const result = search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
    windowMinutes: 75, backBy: new Date(+now + 75 * 60000).toISOString(),
    company, youngestAge: company === "family" ? 8 : 24, mood: "culture",
    taste: [{ interest: "art", weight: 1 }], budget: { kind: "free" },
  }, now, [], policies, false);
  const items = RecommendationResponse.parse(result).items;
  const gallery = items.find(i => i.name === "Holographic Studios NYC");
  if (gallery) expect(items.slice(0, 3)).toContain(gallery);
  return gallery;
}

it("fits a free hologram stop into a short LES round trip, with a prompt for the group", () => {
  for (const [company, idea] of [["alone", "Werstler"], ["family", "kids"], ["friends", "Swap spots"]]) {
    const item = walk("2026-12-26T14:15", company);
    expect(item).toMatchObject({ status: "ready", price: { kind: "free" } });
    expect(item?.copy.sentence).toContain(idea);
    expect(item?.copy.sentence).toContain("Fractured Memories");
  }
});

it("keeps the free exhibit available on rechecked January dates", () => {
  expect(walk("2026-12-30T16:50")?.timing.closesAt).toBe("2026-12-30T23:00:00.000Z");
  const familyVisit = walk("2027-01-02T14:15", "family");
  expect(familyVisit).toMatchObject({ status: "ready", price: { kind: "free" } });
  expect(familyVisit?.copy.sentence).toContain("kids");
  expect(walk("2027-01-07T16:50")?.timing.closesAt).toBe("2027-01-07T23:00:00.000Z");
  expect(walk("2027-01-09T14:15")?.status).toBe("ready");
});

it("skips unverified holidays, insufficient exhibit time, and dates past the guide check", () => {
  for (const slot of [
    "2026-12-24T14:15", "2026-12-25T14:15", "2026-12-26T17:40", "2026-12-26T18:10",
    "2026-12-27T14:15", "2026-12-29T12:00", "2026-12-31T14:15", "2027-01-01T14:15",
    "2027-01-02T18:10", "2027-01-12T14:15",
  ]) {
    expect(walk(slot), slot).toBeUndefined();
  }
});
