import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Hear Kush Abadey lead a jazz quartet at Close Up";

function jazz(at: string, { maxCents = 6000, company = "date", youngestAge = 28, windowMinutes = 120 } = {}) {
  const now = new Date(`${at}:00-05:00`);
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let page = read({
    areaId: "les", origin: { lat: 40.7185, lon: -73.9876 }, travelMode: "walk",
    windowMinutes, company, youngestAge, eventsOnly: true,
    categories: ["live_music"], taste: [{ interest: "live_music", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  });
  const items = [...page.items];
  while (page.page.nextCursor) {
    page = read({ cursor: page.page.nextCursor });
    items.push(...page.items);
  }
  return items;
}

it.each([
  ["19:20", "family", 13, 120, "01", "02"],
  ["21:25", "friends", 26, 120, "03", "04"],
  ["19:20", "date", 28, 240, "01", "02"],
])("offers one reachable Jan 2 set to a %s search with %s", (time, company, youngestAge, windowMinutes, start, end) => {
  const items = jazz(`2027-01-02T${time}`, { company, youngestAge, windowMinutes });
  const show = items.find((item) => item.name === name);
  expect(items.slice(0, 3)).toContain(show);
  expect(items.filter((item) => item.name === name)).toHaveLength(1);
  expect(show).toMatchObject({
    placeName: "Close Up", status: "check_first",
    price: { kind: "paid", minCents: 3749, maxCents: null, per: "person" },
    actions: { websiteUrl: "https://www.viewcy.com/event/kush_abadey_1" },
    event: {
      startsAt: `2027-01-03T${start}:00:00.000Z`,
      endsAt: `2027-01-03T${end}:00:00.000Z`,
      lateEntry: null,
    },
  });
  expect(show?.copy.sentence).toContain("$37.49 with fees plus one drink");
  expect(show?.caveats.map((caveat) => caveat.code)).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNCONFIRMED"]));
  expect(show?.reasons.map((reason) => reason.code)).not.toContain("FITS_BUDGET");
});

it("omits the quartet when there is no time to go, the price cannot fit, or the date differs", () => {
  for (const maxCents of [0, 3748, 3749]) {
    expect(jazz("2027-01-02T19:20", { maxCents }).map((item) => item.name)).not.toContain(name);
  }
  expect(jazz("2027-01-02T19:20", { windowMinutes: 65 }).map((item) => item.name)).not.toContain(name);
  for (const at of ["2027-01-01T19:20", "2027-01-02T19:58", "2027-01-02T21:58", "2027-01-03T19:20"]) {
    expect(jazz(at).map((item) => item.name)).not.toContain(name);
  }
});
