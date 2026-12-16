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

  it("keeps an explicit cancellation even when an updated listing now looks online or postponed", () => {
    const listed = show(door);
    const id = selected(listed)[0]!.id;
    for (const update of [
      { ...show(door, "EventPostponed"), title: "POSTPONED: The Horn Section" },
      { ...show(door, "EventPostponed"), title: "The Horn Section postponed until spring" },
      { ...show(door, "EventMovedOnline"), title: "Moved online: The Horn Section" },
      { ...show(door, "EventMovedOnline"), location: ["Virtual on Zoom"] },
    ]) {
      for (const rows of [[update], [update, listed], [listed, update]]) {
        expect(selected(...rows)).toMatchObject([{ id, status: "cancelled" }]);
      }
    }
    expect(read({ ...listed, title: "Online concert" })).toEqual({ skip: "online" });
    expect(read({ ...listed, location: ["Virtual on Zoom"] })).toEqual({ skip: "online" });
    expect(read({ ...listed, title: "Postponed from April" })).toEqual({ skip: "not_an_outing" });
    expect(read({ ...listed, title: "POSTPONED: Planning Board" })).toEqual({ skip: "not_an_outing" });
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
    for (const [name, status] of [
      ["Lia & Co.", undefined],
      ["Lia & Co. (Sold Out)", "sold_out"],
      ["[SOLD OUT] Lia & Co.", "sold_out"],
      ["Cancelled: Lia & Co.", "cancelled"],
      ["POSTPONED: Lia & Co.", "cancelled"],
      ["Lia & Co. (Postponed)", "cancelled"],
      ["[Moved online] Lia & Co.", "cancelled"],
      ["Lia & Co. – Moved online", "cancelled"],
    ] as const) {
      const data = { "@type": "MusicEvent", name, startDate: "2026-12-18T20:00:00-05:00" };
      const page = extractPage('<script type="application/ld+json">' + JSON.stringify(data) + "</script>", "https://club.example/", now);
      const event = calendarEventsOf(page.events)[0]!;
      expect(event.uid).toBe("Lia & Co.@2026-12-19T01:00:00.000Z");
      const rows = selected(event);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.status).toBe(status);
    }
  });
});

describe("calendar admission", () => {
  it.each([
    ["Drop-in Art", "Advance registration is required.", "reservation"],
    ["Drop-in Art", "Tickets required at the door.", "reservation"],
    ["Gallery Talk", "No registration required. Please register for a timed slot.", "reservation"],
    ["Gallery Talk", "No registration required for members. Tickets required for others.", "reservation"],
    ["Gallery Talk", "No registration fee.", undefined],
    ["Gallery Talk", "No registration slots remain.", undefined],
    ["Gallery Talk", "No registration required for members.", undefined],
    ["Drop-in Art", "No drop-ins allowed.", undefined],
    ["Gallery Talk", "No drop-in allowed.", undefined],
    ["Gallery Talk", "Registration not required.", "walk_in"],
    ["Gallery Talk", "No registration required. Space is limited.", "walk_in"],
    ["Gallery Talk", "No registration", "walk_in"],
    ["Drop-in Art", "No tickets required. No sign-up required.", "walk_in"],
    ["Gallery Talk", "No registration required. No RSVP needed.", "walk_in"],
    ["Gallery Talk", "No registration required. Reservations required.", "reservation"],
    ["Drop-in Art", "Members only.", undefined],
    ["Drop-in Art", "No preregistration required.", "walk_in"],
    ["Drop-in Art", "No walk-ins.", undefined],
    ["Drop-in Art", "Registration is full.", undefined],
    ["Drop-in Art", "Bring a sketchbook.", "walk_in"],
  ] as const)("reads %s / %s the same live and from a minimal capture", (title, text, admission) => {
    const event = { ...show([]), title, text };
    const input = read(event);
    expect(input).not.toHaveProperty("skip");
    expect("admission" in input ? input.admission : undefined).toBe(admission);
    const replay = reviveCalendarEvents(JSON.parse(JSON.stringify([captureCalendarEvent(event)])))!;
    expect(read(replay[0]!)).toEqual(input);
  });

  it("keeps a required booking across duplicate copies in either order without losing a cancellation", () => {
    const walk = { ...show([]), text: "No registration required." };
    const book = { ...walk, text: "Please register." };
    for (const pair of [[walk, book], [book, walk]]) {
      expect(selected(...pair)).toMatchObject([{ admission: "reservation" }]);
      expect(selected(...pair, { ...walk, cancelled: true })).toMatchObject([{ status: "cancelled" }]);
    }
  });
});
