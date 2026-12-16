import { describe, expect, it } from "vitest";
import { readCalendar, type CalendarEvent, type CalendarReadOptions } from "@outrn/sources";
import { CALENDAR_FEEDS, calendarEventInput } from "./calendars.js";

const from = new Date("2026-10-15T16:00:00Z");
const until = new Date("2026-10-30T16:00:00Z");

describe("local performances and workshops", () => {
  it("reads each village's combined calendar only when permitted and keeps the time, location and link of a park gig", async () => {
    const towns = [
      ["village-of-mamaroneck", "www.villageofmamaroneckny.gov", "Harbor Island Park"],
      ["sleepy-hollow", "www.sleepyhollowny.gov", "DeVries Park"],
      ["pleasantville", "www.pleasantville-ny.gov", "Memorial Plaza"],
    ] as const;
    for (const [id, host, place] of towns) {
      const feeds = CALENDAR_FEEDS.filter((f) => new URL(f.url).host === host);
      expect(feeds).toHaveLength(1);
      const feed = feeds[0]!;
      expect(feed).toMatchObject({ id, format: "civicplus", places: { radiusM: expect.any(Number) } });
      const link = `https://${host}/Calendar.aspx?EID=42`;
      const requests: string[] = [];
      const get: NonNullable<CalendarReadOptions["get"]> = async (url, options) => {
        expect(await options.gate(new URL(url))).toMatchObject({ throttleKey: "calendars:civicplus", minIntervalMs: 10_000 });
        requests.push(url);
        return `<rss version="2.0" xmlns:calendarEvent="https://${host}/Calendar.aspx"><channel><item>
          <title>Pop-up Brass Band</title><link>${link}</link><guid>42</guid>
          <calendarEvent:EventDates>October 18, 2026</calendarEvent:EventDates>
          <calendarEvent:EventTimes>06:30 PM - 08:00 PM</calendarEvent:EventTimes>
          <calendarEvent:Location>${place}</calendarEvent:Location>
        </item></channel></rss>`;
      };
      const opts = { from, until, timeZone: "America/New_York", get };
      const denied = await readCalendar(feed, { ...opts, robots: new Map(), robotsFor: async () => ({ status: "ok", rules: [{ allow: false, path: "/RSSFeed.aspx" }], crawlDelayS: null }) });
      expect(denied).toMatchObject({ status: "robots", complete: false });
      expect(requests).toEqual([]);
      const read = await readCalendar(feed, { ...opts, robots: new Map(), robotsFor: async () => ({ status: "ok", rules: [], crawlDelayS: null }) });
      expect(requests).toEqual([`https://${host}/RSSFeed.aspx?ModID=58&CID=All-calendar.xml`]);
      expect(read.events).toHaveLength(1);
      const event = read.events[0]!;
      expect(event.location).toEqual([place]);
      const input = calendarEventInput(feed, event, from, until);
      expect(input).toMatchObject({ title: "Pop-up Brass Band", start: "2026-10-18T22:30:00.000Z", end: "2026-10-19T00:00:00.000Z", url: link });
      expect(input).not.toHaveProperty("kinds");
    }
  });

  it("uses source categories even at a café and avoids guessing a genre from a title or an ambiguous category", () => {
    const gig: CalendarEvent = {
      uid: "1", title: "The Brass Band", location: ["Corner Café"], start: "2026-10-17T23:00:00Z",
      end: null, allDay: false, recurring: false, cancelled: false, url: null, categories: [], cost: null, text: "",
    };
    const tagged = (...categories: string[]) => calendarEventInput({ id: "local" }, { ...gig, categories }, from, until);
    expect(tagged("Live Bands", "Jam Sessions", "Street Fair")).toMatchObject({ kinds: ["live_music", "festivals"] });
    expect(tagged("Pottery", "Ceramics", "Pop-up Shops")).toMatchObject({ kinds: ["art", "markets"] });
    expect(tagged("Archery")).toMatchObject({ kinds: ["sports"] });
    expect(tagged("Resistance Bands", "Open Mic", "Pop-up")).not.toHaveProperty("kinds");
  });
});
