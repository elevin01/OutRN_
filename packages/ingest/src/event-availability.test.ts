import { describe, expect, it } from "vitest";
import { extractPage, type CalendarEvent } from "@outrn/sources";
import { calendarEventInput, captureCalendarEvent } from "./calendars.js";
import { calendarEventsOf, reviveCalendarEvents, siteEventWindow } from "./site-events.js";

const now = new Date("2026-12-18T23:00Z");
const until = new Date("2026-12-19T02:00Z");
const feed = { id: "club" };
const offer = (price: number, availability: string) =>
  ({ "@type": "Offer", price, priceCurrency: "USD", availability: "https://schema.org/" + availability });
const sold = offer(10, "SoldOut");
const door = offer(25, "InStock");
function show(offers: unknown, eventStatus = "EventScheduled", isAccessibleForFree = false) {
  const data = { "@type": "MusicEvent", name: "The Horn Section", startDate: "2026-12-18T20:00:00-05:00",
    url: "https://club.example/show", offers, eventStatus: "https://schema.org/" + eventStatus, isAccessibleForFree };
  const html = '<script type="application/ld+json">' + JSON.stringify(data) + "</script>";
  return calendarEventsOf(extractPage(html, "https://club.example/", now).events)[0]!;
}
const read = (event: CalendarEvent) => calendarEventInput(feed, event, now, until);
const selected = (...rows: CalendarEvent[]) => siteEventWindow(feed, rows, now, until).soonest.map((e) => e.input);

describe("venue ticket availability", () => {
  it("carries a sold-out show through the calendar and a saved replay", () => {
    for (const offers of [sold, [sold, offer(35, "OutOfStock")]]) {
      const event = show(offers);
      expect(read(event)).toMatchObject({ status: "sold_out" });
      const replay = reviveCalendarEvents(JSON.parse(JSON.stringify([captureCalendarEvent(event)])))!;
      expect(read(replay[0]!)).toEqual(read(event));
    }
  });

  it("keeps a show with another tier, but never quotes the sold-out advance price", () => {
    for (const offers of [[sold, door], [door, sold], [offer(0, "SoldOut"), door]]) {
      const input = read(show(offers));
      expect(input).not.toHaveProperty("status");
      expect(input).toMatchObject({ price: { min: 25, currency: "USD" } });
    }
    expect(read(show([]))).not.toHaveProperty("status");
    expect(read(show([offer(0, "SoldOut"), door], "EventScheduled", true))).toMatchObject({ price: { min: 25 } });
    expect(read(show([], "EventScheduled", true))).toMatchObject({ price: { free: true } });
    expect(read(show({ price: "15" }))).toMatchObject({ price: { min: 15 } });
  });

  it("does not offer an in-person start after cancellation, postponement, or a move online", () => {
    for (const status of ["EventCancelled", "EventPostponed", "EventMovedOnline", "EventCancelled/", "EventPostponed "]) {
      expect(read(show([sold], status))).toMatchObject({ status: "cancelled" });
    }
  });

  it("prefers an explicit stop over duplicate listings regardless of their order", () => {
    const listed = show(door);
    const full = show(sold);
    const cancelled = show(door, "EventCancelled");
    for (const pair of [[listed, full], [full, listed]]) {
      expect(selected(...pair)).toMatchObject([{ status: "sold_out" }]);
      expect(selected(...pair, cancelled)).toMatchObject([{ status: "cancelled" }]);
      expect(selected(cancelled, ...pair)).toMatchObject([{ status: "cancelled" }]);
    }
    expect(selected({ ...listed, uid: "ical" }, full)[0]).toMatchObject({ status: "sold_out" });
    expect(selected(listed)[0]).not.toHaveProperty("status");
  });

  it("reads explicit calendar labels without interpreting incidental words as a sellout", () => {
    const gig = show(door);
    for (const title of ["SOLD OUT: The Horn Section", "The Horn Section (Sold Out)", "The Horn Section – SOLD OUT"]) {
      expect(read({ ...gig, title })).toMatchObject({ status: "sold_out" });
    }
    expect(read({ ...gig, title: "The Horn Section (Cancelled)" })).toMatchObject({ status: "cancelled" });
    for (const title of ["Sold Out Records Showcase", "Not Sold Out", "Sold Out Last Year", "VIP sold out, general tickets remain"]) {
      expect(read({ ...gig, title })).not.toHaveProperty("status");
    }
  });

  it("updates the same show when a page without a URL adds a status to its title", () => {
    const ids = ["Lia & Co.", "Lia & Co. (Sold Out)", "[SOLD OUT] Lia & Co.", "Cancelled: Lia & Co."].map((name) => {
      const data = { "@type": "MusicEvent", name, startDate: "2026-12-18T20:00:00-05:00" };
      const page = extractPage('<script type="application/ld+json">' + JSON.stringify(data) + "</script>", "https://club.example/", now);
      return calendarEventsOf(page.events)[0]!.uid;
    });
    expect(new Set(ids)).toEqual(new Set(["Lia & Co.@2026-12-19T01:00:00.000Z"]));
  });
});
