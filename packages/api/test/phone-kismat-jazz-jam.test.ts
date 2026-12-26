import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Drop in for the Jazz WaHi jam at Kismat";

function music(at: string, windowMinutes = 105, company = "friends") {
  const now = new Date(at + "-05:00");
  return search({
    areaId: "yonkers", origin: { lat: 40.923, lon: -73.900 }, travelMode: "drive",
    windowMinutes, backBy: new Date(+now + windowMinutes * 60_000).toISOString(),
    company, youngestAge: 25, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }], budget: { kind: "free" },
  }, now, [], policies, false).items;
}

it.each([
  ["2026-12-29", "2026-12-30"], ["2027-01-05", "2027-01-06"],
  ["2027-01-12", "2027-01-13"], ["2027-01-19", "2027-01-20"], ["2027-01-26", "2027-01-27"],
])("fits the documented %s free jam after it starts with time to drive back", (day, utcDay) => {
  const [pick] = music(day + "T20:00");
  expect(pick).toMatchObject({
    name, placeName: "Kismat Indian Restaurant", status: "check_first",
    price: { kind: "free", evidence: "published" },
    event: { startsAt: utcDay + "T00:30:00.000Z", endsAt: utcDay + "T03:00:00.000Z", dropIn: true, lateEntry: true },
    timing: { arriveAt: utcDay + "T01:29:00.000Z", finishBy: utcDay + "T02:16:00.000Z", usefulMinutes: 47 },
    actions: { websiteUrl: "https://www.jazzwahi.org/jazz-jam" },
  });
  expect(pick?.copy.sentence).toContain("No cover or minimum. Call 212-795-8633 to check space.");
  expect(pick?.caveats.some(caveat => caveat.code === "ADMISSION_UNKNOWN")).toBe(true);
});

it("omits the jam when useful listening time and the return no longer fit or no date is verified", () => {
  expect(music("2026-12-29T20:00", 102).some(item => item.name === name)).toBe(false);
  for (const at of ["2026-12-29T21:30", "2026-12-30T20:00", "2027-02-02T20:00"]) {
    expect(music(at).some(item => item.name === name), at).toBe(false);
  }
  expect(music("2027-01-05T20:00", 105, "alone")[0]?.name).toBe(name);
});
