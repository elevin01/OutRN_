import { describe, expect, it } from "vitest";
import { haversineMetres, interestsOf, isInterest, websiteUrl } from "@outrn/core";
import { ingestExtentFor } from "./pipeline.js";
import { localShows } from "./local-shows.js";
import { eventInputSchema } from "./events.js";
import { guideEvents, seasonalEvents } from "./seasonal.js";
import { guideReview } from "./guide-review.js";

const areas = ["white_plains", "bronxville", "yonkers", "les", "smithtown", "bronx", "new_rochelle", "irvington"];
const now = new Date("2026-12-15T19:00:00Z");
const oneFlightUpJam = "show:one-flight-up-late-jam:2027-01-09:1320";
const irvingtonTabletop = "winter:irvington-tabletop:2027-01-05:1110";

describe("dated local programs", () => {
  it("accepts a gallery classification with an art kind and source evidence", () => {
    const exhibition = localShows(now, "new_rochelle").find(event => event.id.startsWith("show:mag-chasing-horizons:"));
    expect(eventInputSchema.parse(exhibition).programCategory).toBe("gallery");
    for (const missing of [{ kinds: ["games"] }, { evidence: undefined }, { url: undefined }]) {
      expect(eventInputSchema.safeParse({ ...exhibition, ...missing }).success).toBe(false);
    }
  });

  it("keeps each event in one area and imports it alongside that area's existing sessions", () => {
    const records = areas.flatMap((area) => guideEvents(now, area));
    expect(records).toHaveLength(localShows(now).length + areas.flatMap((a) => seasonalEvents(now, a)).length);
    expect(new Set(records.map((r) => r.id)).size).toBe(records.length);
    for (const e of localShows(now)) {
      expect(websiteUrl(e.url!)).toBeTruthy();
      expect(e.evidence).toBeTruthy();
      expect(e.kinds?.every(isInterest)).toBe(true);
      expect(e.tip!.length).toBeLessThanOrEqual(125);
      if (e.id !== oneFlightUpJam && e.id !== irvingtonTabletop &&
          !/^show:(will-winter-wonderland|will-hibernation-station|mppl-playdate|mppl-crafterday|tash-winter-market):/.test(e.id)) {
        expect(e.admission).not.toBe("walk_in");
      }
      const expiry = new Date(e.end ?? e.start);
      expect(localShows(new Date(+expiry - 1)).some((r) => r.id === e.id)).toBe(true);
      expect(localShows(expiry).some((r) => r.id === e.id)).toBe(false);
    }
  });

  it("keeps the free adult Irvington game night to its verified date", () => {
    const games = guideEvents(now, "irvington").filter(event => event.id.startsWith("winter:irvington-tabletop:"));
    expect(games.map(event => eventInputSchema.parse(event))).toMatchObject([{
      id: irvingtonTabletop, start: "2027-01-05T23:30:00.000Z", end: "2027-01-06T01:45:00.000Z",
      kinds: ["games"], forAdults: true, selfPaced: true, admission: "walk_in", price: { free: true },
      place: { name: "Irvington Public Library", lat: 41.0396, lon: -73.8727 },
      url: "https://irvingtonlibrary.libcal.com/event/15876532",
    }]);
  });

  it("lists only the January 9 One Flight Up jam as a walk-in with a required drink and no known total", () => {
    const gigs = guideEvents(now, "les").filter(event => event.id.startsWith("show:one-flight-up-late-jam:"));
    expect(gigs).toMatchObject([{
      id: oneFlightUpJam, start: "2027-01-10T03:00:00.000Z", end: "2027-01-10T04:30:00.000Z",
      kinds: ["live_music"], admission: "walk_in", selfPaced: true, lateEntry: true,
      minAge: 0, requiresAdultCompanion: { underAge: 18 },
      tip: expect.stringContaining("One drink minimum"),
    }]);
    const jam = eventInputSchema.parse(gigs[0]);
    expect(jam.price).toBeUndefined();
  });

  it("lists the January TaSH market as an indoor drop-in with no published price", () => {
    const market = localShows(now, "white_plains").filter(e => e.id.startsWith("show:tash-winter-market:"));
    expect(market).toMatchObject(["09", "16", "23", "30"].map(day => ({
      start: `2027-01-${day}T14:00:00.000Z`, end: `2027-01-${day}T17:30:00.000Z`,
      place: { name: "John Paulding School", lat: 41.08198, lon: -73.8575 },
      admission: "walk_in", lateEntry: true, selfPaced: true, kinds: ["markets", "food"],
      url: "https://tashfarmersmarket.org/hours-directions-parking-winter-2",
    })));
    for (const event of market) {
      expect(event.price).toBeUndefined();
      expect(event.outdoors).toBeUndefined();
      expect(eventInputSchema.safeParse(event).success).toBe(true);
    }
  });

  it("bounds the two Will Library activity stations to published branch hours and holidays", () => {
    const events = localShows(new Date("2026-12-27T13:00:00Z"), "yonkers").filter(row =>
      row.id.startsWith("show:will-winter-wonderland:") || row.id.startsWith("show:will-hibernation-station:"));
    expect(events).toHaveLength(34);
    expect(events.map(row => row.start.slice(0, 10))).not.toContain("2027-01-18");
    expect(events.find(row => row.start.startsWith("2026-12-31"))).toMatchObject({
      start: "2026-12-31T15:00:00.000Z", end: "2026-12-31T22:00:00.000Z",
    });
    expect(events.at(-1)).toMatchObject({
      start: "2027-01-31T17:00:00.000Z", end: "2027-01-31T22:00:00.000Z",
    });
    expect(events.every(row => row.admission === "walk_in" && row.price === undefined)).toBe(true);
  });

  it("marks every listing held in a bar, so an unstated age stays a question for a party with a minor", () => {
    const atBars = localShows(now).filter((e) => "name" in e.place && /^(Yonkers Brewing|Uncle Lefty’s|An Beal Bocht|The Bayou|Garcia’s)/.test(e.place.name));
    expect(atBars.length).toBeGreaterThan(10);
    for (const e of atBars) expect(e.atBar, e.id).toBe(true);
    // These state no age and are neither drink nor nightlife: only atBar keeps them from reading as all ages.
    const unstated = atBars.filter((e) => e.id.startsWith("show:") && e.minAge === undefined && !e.kinds?.some((k) => k === "nightlife" || k === "drinks"));
    expect(new Set(unstated.map((e) => e.id.split(":")[1]))).toEqual(new Set(["icing", "westford", "leo-belsky"]));
  });

  it("lists only the dated free Hastings set without promising a seat or late entry", () => {
    const gigs = guideEvents(now, "yonkers").filter((e) => e.id.startsWith("show:leo-belsky:"));
    expect(gigs).toMatchObject([{
      place: { name: "Uncle Lefty’s", lat: 40.996193, lon: -73.882310 },
      start: "2026-12-30T00:00:00.000Z", end: "2026-12-30T02:00:00.000Z",
      price: { free: true }, atBar: true, kinds: ["live_music"],
    }]);
    expect(gigs[0]!.admission).toBeUndefined();
    expect(gigs[0]!.selfPaced).toBeUndefined();
    expect(gigs[0]!.minAge).toBeUndefined();
  });

  it("uses Pelham Library's dated animal program and family countdown with no price or entry assumptions", () => {
    const shows = guideEvents(now, "bronxville").filter((e) => e.id.startsWith("show:pelham-"));
    expect(shows).toMatchObject([
      { id: "show:pelham-winter-animals:2026-12-30:900", kinds: ["books"],
        start: "2026-12-30T20:00:00.000Z", end: "2026-12-30T21:00:00.000Z" },
      { id: "show:pelham-noon-years-eve:2026-12-31:660", kinds: ["festivals", "art"], forKids: true,
        start: "2026-12-31T16:00:00.000Z", end: "2026-12-31T17:30:00.000Z" },
    ]);
    for (const event of shows) {
      expect(event.place).toEqual({ name: "Town of Pelham Public Library", lat: 40.9023929, lon: -73.814167 });
      expect(event.lateEntry).toBe(false);
      expect(event.price).toBeUndefined();
      expect(event.admission).toBeUndefined();
      expect(event.minAge).toBeUndefined();
    }
    expect(guideEvents(now, "white_plains").some((e) => e.id.startsWith("show:pelham-"))).toBe(false);
  });

  it("keeps the two New Rochelle jazz brunches timed and avoids promising free meals or tables", () => {
    const brunches = guideEvents(now, "bronxville").filter((e) => e.id.startsWith("show:alvin-jazz:"));
    expect(brunches.map((e) => e.title)).toEqual([expect.stringContaining("Charles Carrington"), expect.stringContaining("Lawrence Lamkin")]);
    expect(brunches).toMatchObject(["20", "27"].map((day) => ({
      start: `2026-12-${day}T17:30:00.000Z`, end: `2026-12-${day}T20:30:00.000Z`,
      place: { name: "Alvin & Friends" }, kinds: ["live_music"], lateEntry: false,
    })));
    for (const e of brunches) {
      expect(e.price).toBeUndefined();
      expect(e.admission).toBeUndefined();
      expect(e.tip).toContain("914-654-6549");
    }
  });

  it("uses the actual capture radius for each local calendar", () => {
    const centers = [
      { area: "white_plains", lat: 41.034, lon: -73.764, radius_m: 3000, travel_mode: "drive" },
      { area: "yonkers", lat: 40.936, lon: -73.878, radius_m: 4500, travel_mode: "drive" },
      { area: "bronxville", lat: 40.941, lon: -73.835, radius_m: 1500, travel_mode: "drive" },
      { area: "bronx", lat: 40.852, lon: -73.880, radius_m: 6000, travel_mode: "transit" },
      { area: "new_rochelle", lat: 40.9115, lon: -73.783, radius_m: 3500, travel_mode: "drive" },
      { area: "les", lat: 40.7185, lon: -73.988, radius_m: 1500, travel_mode: "walk" },
    ] as const;
    for (const center of centers) {
      const { radiusM } = ingestExtentFor(center, center.area === "bronxville"
        ? { defaultMinutes: 8, byHour: [{ from: 18, to: 6, minutes: 5 }] } : { defaultMinutes: 10, byHour: [] });
      for (const event of guideEvents(now, center.area)) {
        if ("venue" in event.place) continue;
        expect(haversineMetres(center, event.place), event.id).toBeLessThanOrEqual(radiusM);
      }
    }
  });

  it("uses the Rockwood Hall trailhead and dated ticketed hike without extending its schedule", () => {
    const hike = (at: Date, area: string) => guideEvents(at, area).filter((event) => event.id.startsWith("show:rockwood-hall-history:"));
    expect(hike(now, "white_plains")).toMatchObject([{
      id: "show:rockwood-hall-history:2027-01-02:600",
      place: { name: "Rockwood Hall trailhead", lat: 41.111248, lon: -73.861897 },
      start: "2027-01-02T15:00:00.000Z", end: "2027-01-02T17:00:00.000Z",
      outdoors: true, admission: "ticket", lateEntry: false, price: { min: 4, max: null, currency: "USD" },
    }]);
    expect(hike(now, "yonkers")).toEqual([]);
    expect(hike(new Date("2027-01-02T17:00:00.000Z"), "white_plains")).toEqual([]);
  });

  it("lists only the dated museum workshops with admission and audience rules intact", () => {
    const yonkers = localShows(now, "yonkers");
    expect(yonkers.filter((e) => e.id.startsWith("show:creature-cabinet:"))).toMatchObject(
      ["16", "17", "18", "23", "24"].map((day) => ({
        start: `2026-12-${day}T17:00:00.000Z`, end: `2026-12-${day}T22:00:00.000Z`,
        selfPaced: true, admission: "ticket", price: { min: 15 },
      })),
    );
    const ornaments = yonkers.filter((e) => e.id.startsWith("show:nebula-ornament:"));
    expect(ornaments).toMatchObject(["28", "29", "30", "31"].map((day) => ({
      start: `2026-12-${day}T17:00:00.000Z`, end: `2026-12-${day}T21:00:00.000Z`,
      selfPaced: true, forKids: true, admission: "ticket", price: { min: 15 },
    })));
    // Four is a suggested age, not an admission restriction.
    expect(ornaments.every((e) => e.minAge === undefined && !e.familyOnly)).toBe(true);
    expect(localShows(now, "white_plains").filter((e) => e.id.startsWith("show:wcm-solstice:"))).toMatchObject([{
      start: "2026-12-21T14:30:00.000Z", end: "2026-12-21T22:30:00.000Z",
      selfPaced: true, familyOnly: true, admission: "ticket", price: { min: 16 },
      tip: expect.stringContaining("Adults and kids must enter together"),
    }]);
  });

  it("requires the facts needed to ingest a documented drop-in window", () => {
    const dropIns = localShows(now, "yonkers").filter(e => e.lateEntry === true);
    expect(dropIns.filter(event => event.id.startsWith("show:origami-box:"))).toHaveLength(2);
    expect(dropIns.filter(event => event.id.startsWith("show:hrm-family-backpacks:")).map(event => event.start.slice(0, 10))).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31",
      "2027-01-02", "2027-01-03", "2027-01-09", "2027-01-10", "2027-01-16", "2027-01-17", "2027-01-23",
    ]);
    for (const event of dropIns) {
      expect(eventInputSchema.safeParse(event).success).toBe(true);
      for (const missing of [{ kinds: undefined }, { selfPaced: undefined }, { end: undefined },
        { end: event.start }, { url: undefined }, { evidence: undefined }]) {
        expect(eventInputSchema.safeParse({ ...event, ...missing }).success).toBe(false);
      }
    }
  });

  it("keeps the three laser shows timed and the adults-only Pilates class ticketed", () => {
    const shows = localShows(now, "yonkers");
    expect(shows.filter((e) => e.id.startsWith("show:laser-"))).toMatchObject(
      ["29", "30", "31"].map((day) => ({
        start: "2026-12-" + day + "T22:00:00.000Z", end: "2026-12-" + day + (day === "30" ? "T22:55:00.000Z" : "T22:54:00.000Z"),
        admission: "ticket", price: { min: 25 }, kinds: ["museums", "art"],
      })),
    );
    expect(shows.filter((e) => e.id.startsWith("show:pilates:"))).toMatchObject([{
      start: "2027-01-05T23:00:00.000Z", end: "2027-01-06T00:00:00.000Z", minAge: 18, admission: "ticket", price: { min: 28 },
    }]);
  });

  it("lists the one dated Will Library adult trivia tournament without inventing a cost or recurrence", () => {
    const trivia = localShows(now, "yonkers").filter((e) => e.id.startsWith("show:will-timeless-trivia:"));
    expect(trivia).toMatchObject([{
      place: { name: "Grinton I. Will Library" },
      start: "2026-12-30T19:15:00.000Z", end: "2026-12-30T21:30:00.000Z",
      kinds: ["games"], forAdults: true, lateEntry: false,
      url: "https://www.ypl.org/event/timeless-trivia-122323",
    }]);
    expect(trivia[0]!.tip).toContain("Teams max four");
    expect(trivia[0]).not.toHaveProperty("admission");
    expect(trivia[0]).not.toHaveProperty("price");
    expect(trivia[0]).not.toHaveProperty("minAge");
    expect(trivia[0]).not.toHaveProperty("selfPaced");
    expect(localShows(new Date("2026-12-30T21:30:00.000Z"), "yonkers")
      .some((e) => e.id.startsWith("show:will-timeless-trivia:"))).toBe(false);
  });

  it("keeps the planetarium singalong on published weekends and flags the family audience", () => {
    const sky = localShows(now, "yonkers").filter((e) => e.id.startsWith("show:little-skywatchers:"));
    expect(sky.find((e) => e.start === "2026-12-20T16:30:00.000Z")).toMatchObject({
      end: "2026-12-20T17:00:00.000Z", forKids: true, audienceMaxAge: 6, admission: "ticket",
    });
    expect(sky.some((e) => e.start >= "2026-12-26" && e.start < "2027-01-09")).toBe(false);
  });

  it("uses the 2026 family ticket pages and special event prices for the two countdowns", () => {
    const visits = localShows(now, "white_plains").filter((e) => /^show:(lego-noon|wcm-countdown):/.test(e.id));
    expect(visits).toMatchObject([
      { start: "2026-12-31T14:30:00.000Z", end: "2026-12-31T17:00:00.000Z", price: { min: 25 }, url: expect.stringMatching(/3167776$/) },
      { start: "2026-12-31T16:00:00.000Z", end: "2026-12-31T18:00:00.000Z", price: { min: 29.99, max: null }, url: expect.stringContaining("noon-year-s-eve") },
      { start: "2026-12-31T18:00:00.000Z", end: "2026-12-31T20:30:00.000Z", price: { min: 25 }, url: expect.stringMatching(/3167884$/) },
    ]);
    for (const e of visits) {
      expect(e).toMatchObject({ admission: "ticket", familyOnly: true });
      expect(e.tip).toContain("Adults and kids must enter together");
    }
  });

  it("keeps the free all-ages West Center concert at its fixed time without promising walk-in entry", () => {
    const concert = guideEvents(now, "yonkers").filter((e) => e.id.startsWith("show:west-center-opera:"));
    expect(concert).toMatchObject([{
      place: { name: "West Center Church", lat: 40.944565, lon: -73.842487 },
      start: "2026-12-20T19:00:00.000Z", end: "2026-12-20T21:00:00.000Z",
      kinds: ["live_music"], minAge: 0, price: { free: true },
    }]);
    expect(concert[0]!.admission).toBeUndefined();
    expect(concert[0]!.selfPaced).toBeUndefined();
    expect(concert[0]!.forKids).toBeUndefined();
  });

  it("lists the free Mount Vernon concerts at their scheduled starts without assuming late entry or an end", () => {
    const concerts = localShows(now, "bronxville").filter((e) => e.id.startsWith("show:st-pauls:"));
    expect(concerts.map(({ start, end }) => [start, end])).toEqual([
      ["2026-12-19T19:30:00.000Z", "2026-12-19T20:30:00.000Z"],
      ["2026-12-26T18:00:00.000Z", "2026-12-26T19:00:00.000Z"],
      ["2027-01-02T18:00:00.000Z", null],
      ["2027-01-09T18:00:00.000Z", null],
    ]);
    for (const e of concerts) {
      expect(e).toMatchObject({ kinds: ["live_music"], price: { free: true } });
      expect(e.admission).toBeUndefined();
    }
  });

  it("keeps the evening DJ ticket separate from the noon family party and includes posted fees", () => {
    const parties = localShows(now, "yonkers").filter((e) => e.atBar && e.start.startsWith("2026-12-31"));
    expect(parties).toMatchObject([
      { start: "2026-12-31T17:00:00.000Z", admission: "reservation", forKids: true },
      { start: "2026-12-31T23:00:00.000Z", end: "2027-01-01T06:30:00.000Z", admission: "ticket",
        price: { min: 11.16 }, selfPaced: true },
    ]);
    expect(parties[1]!.minAge).toBeUndefined();
    expect(parties[1]!.forKids).toBeUndefined();
  });

  it("keeps the venue calendar dated and applies the band's 21+ and no-cover rules only to its show", () => {
    const sets = localShows(now, "les").filter((e) => e.id.startsWith("gig:11th-st:"));
    expect(sets).toHaveLength(16);
    expect(sets.every((e) => e.atBar)).toBe(true);
    expect(sets.filter((e) => e.minAge !== undefined).map((e) => e.id)).toEqual(["gig:11th-st:2026-12-29:1230"]);
    for (const { title, kinds } of sets) expect(interestsOf({ category: "event_site", title, kinds }).film).toBeUndefined();
    expect(sets.filter((e) => e.price)).toMatchObject([{
      title: expect.stringContaining("Tarantinos NYC"), minAge: 21, price: { free: true },
      url: "https://www.eventbrite.com/e/tarantinosnyc-the-11th-street-bar-tickets-2006729963340",
      start: "2026-12-30T01:30:00.000Z", end: "2026-12-30T04:00:00.000Z",
    }]);
    expect(sets.filter((e) => e.title.includes("Quintet"))).toMatchObject([
      { start: "2026-12-22T01:00:00.000Z", end: "2026-12-22T04:00:00.000Z" },
      { start: "2026-12-29T01:00:00.000Z", end: "2026-12-29T04:00:00.000Z" },
    ]);
    expect(sets.filter((e) => e.id.startsWith("gig:11th-st:2026-12-27:"))).toMatchObject([{
      title: expect.stringContaining("Tony DeMarco"),
      start: "2026-12-28T03:00:00.000Z", end: "2026-12-28T07:00:00.000Z",
    }]);
  });

  it("keeps the Sunday Irish session separate from carols and rolls the finish into Monday", () => {
    const sunday = guideEvents(now, "les").filter((e) => e.id.startsWith("gig:11th-st:2026-12-20:"));
    expect(sunday).toMatchObject([
      { start: "2026-12-20T23:00:00.000Z", end: "2026-12-21T02:00:00.000Z" },
      { start: "2026-12-21T03:00:00.000Z", end: "2026-12-21T07:00:00.000Z",
        kinds: ["live_music"], atBar: true, title: expect.stringContaining("Tony DeMarco") },
    ]);
    expect(sunday[1]!.price).toBeUndefined();
    expect(sunday[1]!.admission).toBeUndefined();
  });

  it("keeps Sunday yoga separate from museum admission, without inventing a weekly repeat", () => {
    const yoga = guideEvents(now, "yonkers").filter((e) => e.id.startsWith("show:philipse-yoga:"));
    expect(yoga).toMatchObject([{
      place: { name: "Philipse Manor Hall" }, kinds: ["sports"], price: { min: 18, currency: "USD" },
      admission: "reservation", lateEntry: false,
      start: "2026-12-20T15:30:00.000Z", end: "2026-12-20T16:45:00.000Z",
    }]);
    expect(yoga[0]!.selfPaced).toBeUndefined();
    expect(yoga[0]!.minAge).toBeUndefined();
  });

  it("distinguishes free and paid Pianos nights, including the later holiday screenings", () => {
    const shows = guideEvents(now, "les").filter((e) =>
      /^show:(holiday-karaoke|nino|holiday-screening|santos|theywantnick|sneaki-bandit):/.test(e.id));
    expect(shows.map((e) => [e.start, e.kinds, e.price])).toEqual([
      ["2026-12-20T00:00:00.000Z", ["nightlife"], { free: true }],
      ["2026-12-23T00:00:00.000Z", ["nightlife"], { min: 10, currency: "USD" }],
      ["2026-12-25T01:00:00.000Z", ["film"], { free: true }],
      ["2026-12-26T01:00:00.000Z", ["film"], { free: true }],
      ...["27", "28", "30"].map(day => [`2026-12-${day}T00:00:00.000Z`, ["live_music"], { min: 17, currency: "USD" }]),
    ]);
    for (const e of shows) {
      expect(e).toMatchObject({ minAge: 21, end: null, admission: e.price && "free" in e.price ? "reservation" : "ticket" });
      expect(e.tip).toContain("physical ID");
    }
    expect(shows.filter(e => e.id.startsWith("show:holiday-screening:"))).toMatchObject([
      { title: "Watch Die Hard at Pianos", url: "https://posh.vip/e/die-hard-xmas-screening-free",
        typicalMinutes: 147, contentRating: "R", lateEntry: false },
      { title: "Watch Die Hard 2 at Pianos", url: "https://posh.vip/e/die-hard-xmas-day-movie-screening-free",
        typicalMinutes: 139, contentRating: "R", lateEntry: false },
    ]);
  });

  it("keeps the December and January sets on their published New York evenings without assuming admission", () => {
    const sets = guideEvents(new Date("2026-12-30T05:00:00Z"), "les").filter((e) => e.id.startsWith("gig:11th-st:"));
    expect(sets).toMatchObject([
      { title: expect.stringContaining("James Maddock"), start: "2026-12-31T01:30:00.000Z", end: "2026-12-31T04:00:00.000Z" },
      { title: expect.stringContaining("Greg Humphreys"), start: "2027-01-07T01:30:00.000Z", end: "2027-01-07T04:00:00.000Z" },
      { title: expect.stringContaining("Jay Sanford"), start: "2027-01-08T01:30:00.000Z", end: "2027-01-08T04:00:00.000Z" },
      { title: expect.stringContaining("Bakersfield Breakers"), start: "2027-01-13T01:30:00.000Z", end: "2027-01-13T04:00:00.000Z" },
      { title: expect.stringContaining("Brothers Yee"), start: "2027-01-14T01:00:00.000Z", end: "2027-01-14T04:00:00.000Z" },
      { title: expect.stringContaining("Muller and Kolker"), start: "2027-01-15T01:00:00.000Z", end: "2027-01-15T04:00:00.000Z" },
    ]);
    for (const set of sets) {
      expect(set.kinds).toEqual(["live_music"]);
      expect(set.admission).toBeUndefined();
      expect(set.price).toBeUndefined();
    }
  });

  it("uses current general admission for the two-hour Dixon Place dance showcase", () => {
    expect(localShows(now, "les").filter((e) => e.id.startsWith("show:30-30-30:"))).toMatchObject([{
      start: "2026-12-31T00:00:00.000Z", end: null, typicalMinutes: 120,
      admission: "ticket", price: { min: 35, max: 40 }, kinds: ["theatre"],
    }]);
  });

  it("treats a billed start as the last opportunity when no finish was published", () => {
    const gig = localShows(now, "les").find((e) => e.kinds?.includes("live_music"))!;
    expect(gig).toMatchObject({ end: null, minAge: 21 });
    const last = localShows(now, "les").filter((e) => e.title === gig.title).at(-1)!;
    expect(guideReview(new Date(last.start)).items.find((r) => r.name === last.title)).toMatchObject({ expired: true, area: "les" });
    const set = localShows(now, "white_plains").find((e) => e.typicalMinutes)!;
    expect(set).toMatchObject({ end: null, typicalMinutes: 60 });
  });
});
