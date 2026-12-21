import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function findOuting(at: string, name: string, plan: object, maxCents: number) {
  const now = new Date(at);
  const page = (body: object) => RecommendationResponse.parse(search(body, now, [], policies, false));
  return (company: string, youngestAge?: number) => {
    let result = page({ ...plan, company, youngestAge, windowMinutes: 180, budget: { kind: "max", maxCents, currency: "USD" } });
    // A disallowed visit must not simply move to a later page.
    for (;;) {
      const item = result.items.find(i => i.name.includes(name));
      if (item || !result.page.nextCursor) return item;
      result = page({ cursor: result.page.nextCursor });
    }
  };
}

const check = {
  status: "check_first",
  caveats: expect.arrayContaining([expect.objectContaining({ code: "ADMISSION_UNCONFIRMED" })]),
};

it("keeps Gotham's age floor distinct from the guardian rule for minors", () => {
  const archery = findOuting("2026-12-22T16:15:00-05:00", "Gotham Archery Manhattan", {
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, mood: "active",
  }, 5000);
  expect(archery("family", 9)).toBeUndefined();
  expect(archery("alone", 10)).toBeUndefined();
  expect(archery("alone", 17)).toBeUndefined();
  expect(archery("alone", 18)).toMatchObject(check);
  expect(archery("alone")).toMatchObject(check);
  const group = archery("friends", 10);
  expect(group).toMatchObject(check);
  expect(group?.reasons.find(r => r.code === "OUTING_IDEA")?.text).toContain("parent or guardian");
});

it.each([["09", "Bob Marley"], ["30", "Grateful Dead"]])("requires a caregiver at the Jan %s kids' show", (day, artist) => {
  const show = findOuting(`2027-01-${day}T11:30:00-05:00`, artist, {
    areaId: "white_plains", origin: { lat: 41.034, lon: -73.764 }, mood: "culture", eventsOnly: true,
  }, 3000);
  expect(show("alone", 9)).toBeUndefined();
  expect(show("alone", 17)).toBeUndefined();
  expect(show("alone", 18)).toMatchObject(check);
  expect(show("alone")).toMatchObject(check);
  const family = show("family", 9);
  expect(family).toMatchObject(check);
  expect(family?.reasons.find(r => r.code === "OUTING_IDEA")?.text).toContain("parent or adult caregiver");
});
