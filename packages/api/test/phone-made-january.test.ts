import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const studio = "MADE – My Art + Design Experience";

function plans(date: string, time = "15:20", maxCents = 4500) {
  const now = new Date(`${date}T${time}:00-05:00`);
  const read = (request: unknown) => search(request, now, [], policies, false);
  const first = read({
    areaId: "white_plains", origin: { lat: 41, lon: -73.752 }, travelMode: "drive",
    windowMinutes: 150, company: "family", youngestAge: 8, mood: "culture", categories: ["activity"],
    taste: [{ interest: "art", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  });
  return { first, read };
}

it("offers a family pottery project on the first page without claiming an available table or fixed price", () => {
  for (const date of ["2027-01-02", "2027-01-05", "2027-01-10"]) {
    const item = plans(date).first.items.find(place => place.name === studio);
    expect(item).toMatchObject({
      status: "check_first", price: { kind: "unknown" },
      timing: { closesAt: `${date}T23:00:00.000Z`, visit: { typicalMinutes: 90, isEstimate: true } },
    });
    expect(item?.copy.sentence).toContain("Paint a family plate.");
    expect(item?.copy.sentence).toContain("Reserve for nonpainters too.");
    expect(item?.reasons.some(reason => reason.code === "FITS_BUDGET")).toBe(false);
  }
});

it("withholds the studio on unverified holidays, Mondays, after recheck expiry and too close to closing", () => {
  for (const [date, time, maxCents] of [
    ["2026-12-31"], ["2027-01-01"], ["2027-01-04"], ["2027-01-12"],
    ["2027-01-02", "16:10"], ["2027-01-02", "15:20", 0],
  ] as const) {
    const { first, read } = plans(date, time, maxCents);
    let page = first;
    for (;;) {
      expect(page.items.some(place => place.name === studio), `${date} ${time ?? ""}`).toBe(false);
      if (!page.page.nextCursor) break;
      page = read({ cursor: page.page.nextCursor });
    }
  }
});
