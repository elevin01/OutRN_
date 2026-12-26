import { places, scenarios } from "@outrn/contracts/fixtures";
import { describe, expect, it } from "vitest";
import { isDepartureDeferred, outingStatus, outingTip, unavailable } from "./outing";
import { clock, eventVisitHours, travelLabel } from "./presentation";

const response = scenarios.find((s) => s.id === "afternoon")!.pages[0]!;
const item = response.items[0]!;
const place = places[item.placeId]!;

describe("Go Now", () => {
  it("distinguishes ticketed visit windows from drop-ins and fixed starts", () => {
    const event = { startsAt: "2027-01-02T17:00:00Z", endsAt: "2027-01-02T22:00:00Z", entryCutoffAt: null, lateEntry: true };
    const withCutoff = { ...event, dropIn: true, entryCutoffAt: "2027-01-02T21:30:00Z" };
    expect(eventVisitHours(event, response.area.timezone, "book")).toBeNull();
    expect(eventVisitHours({ ...event, dropIn: true }, response.area.timezone, "go")).toBe("Drop in 12:00 PM–5:00 PM");
    expect(eventVisitHours(withCutoff, response.area.timezone, "check"))
      .toBe("Drop in 12:00 PM–5:00 PM · Last entry 4:30 PM");
    expect(eventVisitHours(withCutoff, response.area.timezone, "book"))
      .toBe("Admission required · 12:00 PM–5:00 PM · Last entry 4:30 PM");
  });

  it("preserves full venue instructions and leaves required notes to RequiredNotes", () => {
    const text =
      "Paint a mug in the studio. Check with the desk for a start between 2 and 3 PM. Pick up next week.";
    const tip = { code: "OUTING_IDEA", required: false, text: "OutRN idea · " + text, params: {} };
    expect(outingTip({ ...item, reasons: [tip] })).toBe(text);
    expect(outingTip({ ...item, reasons: [{ ...tip, required: true }] })).toBeUndefined();
  });

  it("waits for venue details and keeps the existing chip text", () => {
    expect(outingStatus(item, response)).toBeUndefined();
    const status = outingStatus(item, response, place);
    expect(status).toBe("Ready now");
    expect(isDepartureDeferred(status)).toBe(false);
    expect(travelLabel(item)).toBe("~8 min walk");
    expect(clock(item.timing.closesAt!, response.area.timezone)).toBe("1:00 AM");
  });

  it("retains an admission check even if the other field is ready", () => {
    expect(outingStatus({ ...item, callToAction: "book" }, response, place)).toBe("Book first");
    expect(outingStatus({ ...item, callToAction: "check" }, response, place)).toBe("Check first");
    expect(outingStatus({ ...item, status: "check_first" }, response, place)).toBe("Check first");
  });

  it("does not prompt immediate departure for a planned time or later opening", () => {
    const planned = { ...response, request: { ...response.request, atIsExplicit: true } };
    expect(outingStatus(item, planned, place)).toBe("Planned");
    const later = { ...item, timing: { ...item.timing, leaveAt: item.timing.arriveAt } };
    const wait = { code: "WAIT_FOR_OPENING", required: false, text: "Opens later", params: {} };
    const delayed = {
      ...item, reasons: [wait],
      plan: [{ kind: "leave", at: item.timing.leaveAt, text: "Ready now", isEstimate: false }],
    };
    for (const venue of [later, { ...item, reasons: [wait] }, delayed]) {
      const status = outingStatus(venue, response, place);
      expect(status).toBe("Leave later");
      expect(isDepartureDeferred(status)).toBe(true);
    }
    expect(outingStatus(delayed, planned, place)).toBe("Planned");
  });

  it("respects a current closure and a suspended listing", () => {
    expect(
      outingStatus(item, response, { ...place, hoursNow: { ...place.hoursNow, state: "closed" } }),
    ).toBe("Closed now");
    for (const status of ["closed_temporarily", "closed_permanently"] as const) {
      const closed = { ...place, status };
      expect(unavailable(closed)).toBe(true);
      expect(outingStatus(item, response, closed)).toBe("Closed");
    }
  });
});
