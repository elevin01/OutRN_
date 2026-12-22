import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());

function comedy(slot: string, maxCents = 3500, youngestAge = 18) {
  const now = new Date(`2026-12-${slot}:00-05:00`);
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read({
    areaId: "les", origin: { lat: 40.719, lon: -73.988 }, travelMode: "walk",
    windowMinutes: 180, company: "friends", youngestAge, eventsOnly: true,
    mood: "culture", taste: [{ interest: "comedy", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  const show = items.find(i => i.placeName === "St. Marks Comedy Club");
  if (show) expect(items.slice(0, 3)).toContain(show);
  return show;
}

it("shows the Christmas stand-up ticket floor and leaves the two-drink total to check", () => {
  const show = comedy("25T17:45");
  expect(show).toMatchObject({
    status: "check_first", ageLimit: { minAge: 18 },
    price: { kind: "paid", minCents: 1500, maxCents: null, per: "person" },
    event: { startsAt: "2026-12-25T23:30:00.000Z", endsAt: null, lateEntry: null },
  });
  expect(show!.copy.sentence).toContain("two drinks per person");
  expect(show!.caveats.map(c => c.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(show!.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
});

it("respects the fee, age rule, walk to St. Marks and single advertised date", () => {
  expect(comedy("25T17:45", 1499)).toBeUndefined();
  const atTicketPrice = comedy("25T17:45", 1500);
  if (atTicketPrice) {
    expect(atTicketPrice.caveats.map(c => c.code)).toContain("PRICE_UNKNOWN");
    expect(atTicketPrice.reasons.map(r => r.code)).not.toContain("FITS_BUDGET");
  }
  expect(comedy("25T17:45", 0)).toBeUndefined();
  expect(comedy("25T17:45", 3500, 17)).toBeUndefined();
  expect(comedy("25T18:20")).toBeUndefined();
  expect(comedy("26T17:45")).toBeUndefined();
});
