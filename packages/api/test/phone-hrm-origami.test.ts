import { expect, it } from "vitest";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Fold a gift box from paper at a family origami workshop";

function family(at: string, free = false) {
  return search({
    areaId: "yonkers", origin: { lat: 40.950, lon: -73.895 }, travelMode: "walk",
    company: "family", youngestAge: 8, windowMinutes: 110, eventsOnly: true,
    budget: free ? { kind: "free" } : { kind: "max", maxCents: 2500, currency: "USD" },
  }, new Date(at + "-05:00"), [], policies, false).items;
}

it.each(["2026-12-26", "2026-12-27"])("offers museum origami as a paid drop-in on %s", (day) => {
  const pick = family(day + "T12:50").find(item => item.name === title);
  expect(pick).toMatchObject({
    status: "check_first", callToAction: "book", price: { kind: "paid", minCents: 1500 },
    timing: { visit: { minMinutes: 45, typicalMinutes: 45, isEstimate: true } },
    event: { startsAt: day + "T17:00:00.000Z", endsAt: day + "T21:00:00.000Z", lateEntry: true, dropIn: true },
  });
  expect(pick?.copy.sentence).toContain("Drop in at the Greene Education Center.");
  expect(pick?.copy.summary).toContain("12pm–4pm, admission required");
  expect(pick?.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
  expect(pick?.caveats.map(c => c.code)).not.toContain("LATE_ENTRY_UNCERTAIN");
  expect(pick?.plan.find(s => s.kind === "arrive")?.text).not.toContain("joining late");
  expect(family(day + "T15:30").some(item => item.name === title)).toBe(false);
  expect(family(day + "T12:50", true).some(item => item.name === title)).toBe(false);
});

it("plans to reach the drop-in as it opens and leaves immediately once the trip slots in", () => {
  const early = family("2026-12-27T11:30").find(item => item.name === title);
  expect(early).toMatchObject({
    status: "check_first",
    timing: { leaveAt: "2026-12-27T16:47:00.000Z", arriveAt: "2026-12-27T17:00:00.000Z" },
  });
  expect(early?.plan.find(step => step.kind === "event_starts")?.text).toBe("Opens at 12pm");
  expect(early?.caveats.map(c => c.code)).toContain("ADMISSION_UNCONFIRMED");
  const onTime = family("2026-12-27T11:50").find(item => item.name === title);
  expect(onTime?.timing).toMatchObject({
    leaveAt: "2026-12-27T16:50:00.000Z", arriveAt: "2026-12-27T17:03:00.000Z",
  });
});
