import { describe, expect, it } from "vitest";
import { extractPage, type CalendarEvent } from "@outrn/sources";
import { calendarEventInput, captureCalendarEvent } from "./calendars.js";
import { calendarEventsOf, reviveCalendarEvents } from "./site-events.js";

const now = new Date("2026-12-18T23:00:00Z");
const start = "2026-12-19T01:00:00Z";
const read = (event: CalendarEvent) => {
  const input = calendarEventInput({ id: "concerts" }, event, now, new Date(start));
  if ("skip" in input) throw new Error(input.skip);
  return input;
};
const cost = (cost: string) => read({ uid: "set", title: "Winter Quartet", start, end: null, allDay: false, location: [],
  categories: ["Concerts"], url: null, cancelled: false, recurring: false, cost, text: "" }).price;
const starting = { min: 29.99, max: null, currency: "USD" };

describe("admission prices from event calendars", () => {
  it("preserves a lower bound without inventing a maximum", () => {
    for (const label of ["From $29.99", "$29.99+", "Tickets starting at $29.99", "$29.99 and up", "Admission starts at $29.99", "$29.99 + fees"]) {
      expect(cost(label), label).toEqual(starting);
    }
    expect(cost("$29.99 general / VIP from $65")).toEqual(starting);
  });

  it("distinguishes fixed prices, published ranges and tiers", () => {
    expect(cost("$29.99")).toEqual({ min: 29.99, currency: "USD" });
    for (const label of ["$10 – $25", "$10–25", "From $10 to $25", "$10 members / $25 non-members"]) {
      expect(cost(label), label).toEqual({ min: 10, max: 25, currency: "USD" });
    }
    expect(cost("Free admission")).toEqual({ free: true });
  });

  it("never treats a group total, conditional free entry or an upper bound as the price of one ticket", () => {
    for (const label of ["From $80 per group", "$70 for two", "Family pass $45", "$99/table", "Free for kids, $20 adults", "Up to $25", "$20 + $5 fee", "$1,000", "$9.999"]) {
      expect(cost(label), label).toBeUndefined();
    }
  });
});

const aggregate = { "@type": "AggregateOffer", lowPrice: "29.99", priceCurrency: "USD" };
const fixed = { "@type": "Offer", price: "40", priceCurrency: "USD" };
function listing(offers: unknown) {
  const data = { "@type": "MusicEvent", name: "Winter Quartet", startDate: start, offers };
  const html = '<script type="application/ld+json">' + JSON.stringify(data) + "</script>";
  return calendarEventsOf(extractPage(html, "https://club.example/", now).events)[0]!;
}

describe("venue JSON-LD ticket offers", () => {
  it("keeps a starting price through capture and replay and respects a published upper bound", () => {
    const event = listing(aggregate);
    expect(read(event).price).toEqual(starting);
    const replay = reviveCalendarEvents(JSON.parse(JSON.stringify([captureCalendarEvent(event)])))!;
    expect(read(replay[0]!).price).toEqual(starting);
    expect(read(listing({ ...aggregate, highPrice: "65" })).price).toEqual({ min: 29.99, max: 65, currency: "USD" });
    expect(read(listing(fixed)).price).toEqual({ min: 40, currency: "USD" });
    expect(read(listing([fixed, aggregate])).price).toEqual(starting);
  });

  it("discards unavailable tiers before pricing, and keeps an all-sold-out show unavailable", () => {
    const sold = { ...aggregate, availability: "https://schema.org/SoldOut" };
    expect(read(listing([sold, fixed])).price).toEqual({ min: 40, currency: "USD" });
    expect(read(listing([aggregate, { ...fixed, price: 10, availability: "SoldOut" }])).price).toEqual(starting);
    expect(read(listing(sold)).status).toBe("sold_out");
    expect(read(listing([fixed, { ...aggregate, priceCurrency: "CAD" }])).price).toBeUndefined();
    expect(read(listing({ ...aggregate, highPrice: 5 })).price).toBeUndefined();
  });
});
