import { describe, expect, it } from "vitest";
import { eventsFeedOf, extractFromJsonLd, extractJsonLdBlocks, extractPage, openingHoursFromSpec, schemaDate, typicalMinAge } from "./firstparty.js";

const html = `<html><head>
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"Restaurant","name":"Example Kitchen","telephone":"+1 212 555 0199","priceRange":"$$",
 "acceptsReservations":"True",
 "openingHoursSpecification":[
   {"@type":"OpeningHoursSpecification","dayOfWeek":["Monday","Tuesday","Wednesday","Thursday"],"opens":"17:00","closes":"22:30"},
   {"@type":"OpeningHoursSpecification","dayOfWeek":"https://schema.org/Friday","opens":"17:00","closes":"00:30"},
   {"@type":"OpeningHoursSpecification","dayOfWeek":"Saturday","opens":"12:00","closes":"00:30","validFrom":"2026-12-01","validThrough":"2026-12-31"}
 ]}
</script>
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
 {"@type":"MusicEvent","name":"Late Set","startDate":"2026-10-03T20:00:00-04:00","endDate":"2026-10-03T22:00:00-04:00","eventStatus":"https://schema.org/EventScheduled",
  "offers":{"@type":"Offer","price":"15","priceCurrency":"USD","availability":"https://schema.org/InStock"},"url":"https://example.org/late-set"},
 {"@type":"Event","name":"Cancelled Thing","startDate":"2026-10-04T19:00:00-04:00","eventStatus":"https://schema.org/EventCancelled"},
 {"@type":"Event","name":"Sold Out Thing","startDate":"2026-10-05T19:00:00-04:00","offers":[{"@type":"Offer","price":"0","priceCurrency":"USD","availability":"https://schema.org/SoldOut"}]}
]}
</script>
<script type="application/ld+json">{ this is not json }</script>
</head><body>Hours: whenever</body></html>`;

describe("first-party JSON-LD extraction", () => {
  const blocks = extractJsonLdBlocks(html);
  const x = extractFromJsonLd(blocks, "https://example.org/", new Date("2026-09-26T12:00:00Z"));

  it("reads no opening hours from under a delivery or seasonal heading, with copy in between (PR #57 review)", () => {
    for (const heading of ["Delivery Hours", "Summer Hours"]) {
      const html = `<html><body><section><h2>${heading}</h2><p>See our schedule below</p><p>Mon-Sun 9am-9pm</p></section></body></html>`;
      expect(extractPage(html, "https://venue.example.com/", new Date("2026-10-18T12:00:00Z")).facts.filter((f) => f.attribute === "opening_hours"), heading).toEqual([]);
    }
  });

  it("reads what an event is from its schema.org type", () => {
    expect(x.events.map((e) => [e.title, e.kinds])).toEqual([
      ["Late Set", ["live_music"]],
      ["Cancelled Thing", []],
      ["Sold Out Thing", []],
    ]);
  });

  it("finds valid blocks and skips broken ones", () => {
    expect(blocks).toHaveLength(2);
    expect(x.types).toEqual(expect.arrayContaining(["Restaurant", "MusicEvent", "Event"]));
  });

  it("extracts business facts with the JSON as evidence", () => {
    expect(x.facts.find((f) => f.attribute === "name")).toMatchObject({ value: { value: "Example Kitchen" }, status: "stated" });
    expect(x.facts.find((f) => f.attribute === "phone")?.evidence).toContain("telephone");
    expect(x.facts.find((f) => f.attribute === "price")).toMatchObject({ value: { min: 15, max: 35, tier: 2 } });
    expect(x.facts.find((f) => f.attribute === "admission")).toMatchObject({ value: { requirement: "reservation_available" } });
  });

  it("converts openingHoursSpecification to weekly intervals, handles past-midnight closes, skips date-bounded exceptions", () => {
    const h = x.facts.find((f) => f.attribute === "opening_hours")!;
    const weekly = (h.value as { weekly: { weekday: number; startMin: number; endMin: number }[] }).weekly;
    expect(weekly.filter((w) => w.weekday >= 1 && w.weekday <= 4)).toHaveLength(4);
    const fri = weekly.find((w) => w.weekday === 5)!;
    expect(fri.endMin).toBe(24 * 60 + 30);
    expect(weekly.find((w) => w.weekday === 6)).toBeUndefined(); // validFrom/validThrough exception not merged into the weekly rule
  });

  it("extracts events with status, price and url; never invents an end time", () => {
    expect(x.events).toHaveLength(3);
    const late = x.events.find((e) => e.title === "Late Set")!;
    expect(late.status).toBe("scheduled");
    expect(late.price).toEqual({ min: 15, max: 15, currency: "USD" });
    expect(late.end).not.toBeNull();
    expect(x.events.find((e) => e.title === "Cancelled Thing")).toMatchObject({ status: "cancelled", end: null });
    expect(x.events.find((e) => e.title === "Sold Out Thing")).toMatchObject({ status: "sold_out", price: { free: true } });
  });

  it("openingHoursFromSpec returns null when nothing usable is present", () => {
    expect(openingHoursFromSpec([{ dayOfWeek: "Monday" }])).toBeNull();
  });
});

describe("JSON-LD block scan on hostile pages", () => {
  it("stays linear on crafted input at the 3 MB fetch cap", () => {
    const cap = 3 * 1024 * 1024;
    for (const unit of ["<script", '<script type="application/ld+json">', "<script type=", "<SCRIPT >x"]) {
      const page = unit.repeat(Math.floor(cap / unit.length));
      const t0 = Date.now();
      expect(extractJsonLdBlocks(page)).toEqual([]);
      expect(Date.now() - t0, unit).toBeLessThan(1500);
    }
  });

  it("reads blocks with mixed-case tags and other attributes, and not text inside another script", () => {
    const page = `<SCRIPT id="a" TYPE='application/ld+json' nonce="n">{"@type":"Bar","name":"A"}</SCRIPT>
      <script>var s = '<script type="application/ld+json">{"name":"inside a string"}</script>';</script>
      <script type="text/javascript">{"name":"not json-ld"}</script>
      <script type="application/ld+json">{"@type":"Bar","name":"B"}</script>`;
    expect(extractJsonLdBlocks(page)).toEqual([{ "@type": "Bar", name: "A" }, { "@type": "Bar", name: "B" }]);
  });
});

describe("JSON-LD days that name what every object inherits", () => {
  it("are not days of the week", () => {
    for (const day of ["__proto__", "constructor", "toString", "https://schema.org/constructor"]) {
      const x = extractFromJsonLd([{ "@type": "Restaurant", name: "R", openingHoursSpecification: [{ "@type": "OpeningHoursSpecification", dayOfWeek: day, opens: "10:00", closes: "12:00" }] }], "https://r.example/", new Date("2026-09-28T12:00:00Z"));
      const hours = x.facts.find((f) => f.attribute === "opening_hours");
      const weekly = (hours?.value as { weekly?: { weekday: unknown }[] } | undefined)?.weekly ?? [];
      expect(weekly.every((w) => typeof w.weekday === "number"), day).toBe(true);
      expect(weekly, day).toHaveLength(0);
    }
  });
});


describe("schema.org openingHours text", () => {
  it("is read as OSM's syntax: a separator between days, no spaces around the dash", async () => {
    const { osmHoursFromSchema } = await import("./firstparty.js");
    expect(osmHoursFromSchema("Su 09:00 - 23:00 Mo 09:00 - 23:00 Fr 09:00 - 00:00")).toBe("Su 09:00-23:00; Mo 09:00-23:00; Fr 09:00-00:00");
    expect(osmHoursFromSchema("Mo-Fr 11:00-22:00, Sa 12:00-23:00")).toBe("Mo-Fr 11:00-22:00, Sa 12:00-23:00");
  });
});

describe("a venue's own events: where its site lists them, and what each says", () => {
  const home = "https://www.theatre.example.org/";
  it("finds The Events Calendar's API, an iCalendar feed it links, or a page of its own for events, best first", () => {
    expect(eventsFeedOf(`<body class="tribe-events-page"><a href="/events/">Events</a></body>`, home)).toEqual({ format: "tec", url: "https://www.theatre.example.org/wp-json/tribe/events/v1/events" });
    expect(eventsFeedOf(`<link rel="alternate" type="text/calendar" title="iCal" href="https://theatre.example.org/?ical=1"><a href="/events">x</a>`, home)).toEqual({ format: "ical", url: "https://theatre.example.org/?ical=1" });
    expect(eventsFeedOf(`<a href="/about">About</a><a href="https://www.theatre.example.org/shows/#upcoming">Shows</a>`, home)).toEqual({ format: "page", url: "https://www.theatre.example.org/shows/" });
    expect(eventsFeedOf(`<a href="/en/calendar">Calendar</a>`, home)).toEqual({ format: "page", url: "https://www.theatre.example.org/en/calendar" });
    // Another site's listing, a private-events page, a link back home, or nothing: none.
    for (const html of [`<a href="https://www.ticketmaster.com/events">Tickets</a>`, `<link type="text/calendar" href="https://calendar.google.com/x.ics">`, `<a href="/private-events">Private events</a>`, `<a href="/">Home</a>`, `<p>Welcome</p>`]) expect(eventsFeedOf(html, home), html).toBeUndefined();
  });

  it("reads a page of crafted links in linear time", () => {
    const t0 = performance.now();
    expect(eventsFeedOf("<a ".repeat(200_000), home)).toBeUndefined();
    expect(eventsFeedOf(`<a href="${"x".repeat(400)}">`.repeat(5_000), home)).toBeUndefined();
    expect(eventsFeedOf("<link ".repeat(200_000), home)).toBeUndefined();
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it("prefers a full events index to featured shows, and a venue's calendar export to either", () => {
    const featured = '<a href="/event/hamlet">Hamlet</a><a href="/shows?event_id=123">Tickets</a>';
    expect(eventsFeedOf(featured, home)).toEqual({ format: "page", url: home + "event/hamlet" });
    for (const path of ["events", "shows/", "upcoming-events", "en/calendar", "events/index.html", "event-calendar"]) {
      const html = featured + `<a href="/${path}#days">Calendar</a>`;
      expect(eventsFeedOf(html, home)).toEqual({ format: "page", url: home + path });
      expect(eventsFeedOf(html + '<a href="calendar.ics?v=2#subscribe">Subscribe</a>', home)).toEqual({ format: "ical", url: home + "calendar.ics?v=2", inferred: true });
    }
    expect(eventsFeedOf('<a href="/broome/events.ICS">All events</a>', home)).toEqual({ format: "ical", url: home + "broome/events.ICS", inferred: true });
  });

  it("finds public studio sessions and small-room gigs while preferring a full calendar", () => {
    const featured = '<a href="/workshop/make-a-mug">Book</a>';
    for (const path of ["pottery/classes", "workshops", "drop-ins", "class-schedule", "open-play", "public-skating", "live-music", "lineup", "pop-ups"]) {
      const html = featured + `<a href="/${path}">Dates</a>`;
      expect(eventsFeedOf(html, home)).toEqual({ format: "page", url: home + path });
      expect(eventsFeedOf(html + '<a href="/events">All</a>', home)).toEqual({ format: "page", url: home + "events" });
      expect(eventsFeedOf(html + '<a href="/classes.ics">Subscribe</a>', home)).toEqual({ format: "ical", url: home + "classes.ics", inferred: true });
    }
    for (const path of ["/private/classes", "/private-workshops", "/classes.ics?class_id=1", "/workshops.ics?workshop_id=42", "//elsewhere.org/drop-ins"]) {
      expect(eventsFeedOf(`<a href="${path}">Link</a>`, home)).toBeUndefined();
    }
  });

  it("never lets a single session download displace the venue's listing page", () => {
    const listing = '<a href="/events">All events</a>';
    for (const href of [
      "/classes.ics?class=42", "/workshops.ics?workshop=123", "/gigs.ics?gigId=5",
      "/drop-ins.ics?v=2&amp;session_id=9", "/live-music.ics?gig=3", "/classes.ics?class%5Fid=1",
    ]) {
      for (const link of [`<a href="${href}">Save</a>`, `<link type="text/calendar" href="${href}">`]) {
        expect(eventsFeedOf(link, home), link).toBeUndefined();
        expect(eventsFeedOf(link + listing, home), link).toEqual({ format: "page", url: home + "events" });
      }
    }
    expect(eventsFeedOf('<a href="/classes.ics?category=42">All classes</a>', home))
      .toEqual({ format: "ical", url: home + "classes.ics?category=42", inferred: true });
  });

  it("ignores individual downloads, credentials, other origins, private pages and malformed links", () => {
    for (const href of [
      "/event/hamlet.ics", "/events.ics?event_id=42", "/private/events.ics", "/private/calendar", "/events/private-hire",
      "https://theatre.example.org/events.ics", "//elsewhere.example.org/calendar.ics", "//www.theatre.example.org:8443/events.ics",
      "https://user:pass@www.theatre.example.org/calendar.ics", "https://[", "javascript:/calendar", "file:///events.ics",
    ]) {
      const link = `<a href="${href}">Subscribe</a>`;
      expect(eventsFeedOf(link, home), href).toBeUndefined();
      expect(eventsFeedOf(link + '<a href="/calendar">Calendar</a>', home), href).toEqual({ format: "page", url: home + "calendar" });
    }
    expect(eventsFeedOf('<a href="/events#top">Events</a>', home + "events#days")).toBeUndefined();
    expect(eventsFeedOf('<a data-href="/events.ics" href="/about">About</a>', home)).toBeUndefined();
    for (const bad of ["not a URL", "file:///tmp/theatre", "http://127.0.0.1/", "https://user@www.theatre.example.org"]) {
      expect(eventsFeedOf('<body class="tribe-events"></body>', bad)).toBeUndefined();
    }
  });

  it("reads a date and time with no offset on the venue's clock, a date alone as the whole day", () => {
    const TZ = "America/New_York";
    expect(schemaDate("2026-10-24T19:30", TZ)).toEqual({ at: new Date("2026-10-24T23:30:00.000Z"), allDay: false });
    expect(schemaDate("2026-10-24T19:30:00", TZ)!.at.toISOString()).toBe("2026-10-24T23:30:00.000Z");
    expect(schemaDate("2026-10-24T19:30:00-04:00", TZ)!.at.toISOString()).toBe("2026-10-24T23:30:00.000Z");
    expect(schemaDate("2026-10-24T23:30:00Z", TZ)!.at.toISOString()).toBe("2026-10-24T23:30:00.000Z");
    // A day the month does not have is no date, not the 2nd of the next month.
    expect(schemaDate("2026-02-30T19:30", TZ)).toBeNull();
    expect(schemaDate("2026-04-31", TZ)).toBeNull();
    expect(schemaDate("2028-02-29T19:30", TZ)!.at.toISOString()).toBe("2028-03-01T00:30:00.000Z");
    expect(schemaDate("2026-10-24", TZ)).toEqual({ at: new Date("2026-10-24T04:00:00.000Z"), allDay: true });
    for (const v of ["soon", "2026-13-40T99:99", "", 42, null]) expect(schemaDate(v, TZ), String(v)).toBeNull();
  });

  it("keeps where an event says it is held, its types, and free only when it says so", () => {
    const x = extractFromJsonLd(
      [
        { "@context": "https://schema.org", "@type": "MusicEvent", name: "Jazz Trio", startDate: "2026-10-24T20:00", location: { "@type": "Place", name: "Garcia's", address: { "@type": "PostalAddress", streetAddress: "149 Westchester Ave", addressLocality: "Port Chester" } }, offers: { price: "0", priceCurrency: "USD" } },
        { "@type": ["TheaterEvent", "ChildrensEvent"], name: "Puppet Show", startDate: "2026-10-25", location: "Main Stage", isAccessibleForFree: true, typicalAgeRange: "All ages" },
        { "@type": "ComedyEvent", name: "Late Show", startDate: "2026-10-25T23:00", typicalAgeRange: "21+" },
      ],
      "https://www.theatre.example.org/",
      new Date("2026-10-18T12:00:00Z"),
    );
    expect(x.events[0]).toMatchObject({ title: "Jazz Trio", start: new Date("2026-10-25T00:00:00.000Z"), allDay: false, types: ["MusicEvent"], location: ["Garcia's", "149 Westchester Ave", "Port Chester"], free: false, minAge: null });
    expect(x.events[1]).toMatchObject({ allDay: true, types: ["TheaterEvent", "ChildrensEvent"], location: ["Main Stage"], free: true, minAge: 0 });
    expect(x.events[2]).toMatchObject({ title: "Late Show", minAge: 21 });
    expect(x.events[2]!.evidence).toContain('"typicalAgeRange":"21+"');
  });

  it("reads the youngest age an event admits from its typicalAgeRange, and nothing else (PR #61 review)", () => {
    const cases: [unknown, number | null][] = [
      ["21+", 21], ["18 +", 18], ["18 and over", 18], ["16 & up", 16], ["Ages 18-30", 18], ["18-", 18], ["7–9", 7], ["All ages", 0], ["all-ages", 0], ["21", 21],
      ["Adults", null], ["30-60", null], ["100+", null], ["", null], [21, null], [null, null], ["21+".repeat(20), null],
    ];
    for (const [v, want] of cases) expect(typicalMinAge(v), String(v)).toBe(want);
  });
});

describe("food details on a venue's own site", () => {
  const item = (name: string, price: string, currency = "USD") =>
    ({ name, offers: { price, priceCurrency: currency } });
  const food = { "@type": "Restaurant", servesCuisine: ["Chinese", "Sushi", "Chinese"], priceRange: "$20–$40",
    hasMenu: { url: "/dinner", hasMenuSection: { hasMenuItem: [
      item("Dumplings", "6.75"), item("Tea", "2"), item("Tea", "3"), item("Fish", "12", "CAD"),
      item("Soup", "from $2"), item("Rice", "0"), item("<br>", "9"),
      { name: "Sold", offers: { priceCurrency: "USD", price: 10, availability: "https://schema.org/SoldOut" } },
    ] } } };
  const read = (...nodes: unknown[]) => extractFromJsonLd(nodes, "https://venue.example.com/", new Date()).facts;
  it("reads an explicit range, safe direct menu link, cuisines and only unambiguous listed USD prices", () => {
    const facts = read(food);
    expect(facts.find((f) => f.attribute === "price")?.value).toMatchObject({ min: 20, max: 40 });
    expect(facts.find((f) => f.attribute === "links")?.value).toEqual({ menu: "https://venue.example.com/dinner" });
    expect(facts.find((f) => f.attribute === "cuisine")?.value).toEqual({ values: ["chinese", "sushi"] });
    expect(facts.find((f) => f.attribute === "menu_preview")?.value).toEqual({ items: [{ name: "Dumplings", cents: 675 }] });
  });
  it("does not attach a second restaurant's menu or a link to an unrelated website", () => {
    expect(read(food, food).some((f) => f.attribute === "menu_preview")).toBe(false);
    expect(read({ ...food, hasMenu: "https://other.example.org/shop" }).some((f) => f.attribute === "links")).toBe(false);
  });
});

describe("contact details on a venue’s own page", () => {
  const contact = '<a href="tel:(914) 555-0123">Call</a><a href="/menus/">Food</a>';
  const business = { "@type": "Restaurant", openingHours: "Mo-Fr 12:00-21:00",
    address: { streetAddress: "12 Main St", addressLocality: "Yonkers", addressRegion: "NY", postalCode: "10701" } };
  const ld = (data: unknown) => '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
  const details = (html: string, text = true) => extractPage(html, "https://venue.example.org/", new Date(), { text })
    .facts.filter((f) => ["links", "phone", "address"].includes(f.attribute)).map((f) => f.value);
  it("finds direct links even when the venue already states its hours", () => {
    expect(details(contact + ld(business))).toEqual([{ value: "+19145550123" }, { menu: "https://venue.example.org/menus/" }, { value: "12 Main St, Yonkers, NY 10701" }]);
    expect(details(contact + contact)).toHaveLength(2);
    expect(details(ld({ ...business, telephone: "914-555-0000" }) + contact)[0]).toEqual({ value: "914-555-0000" });
  });
  it("avoids shared footers, branches, event addresses, hidden markup and unrelated URLs", () => {
    expect(details(contact + ld(business), false)).toEqual([]);
    expect(details(contact + ld([business, business]))).toEqual([]);
    expect(details(contact + ld({ "@type": "Event", location: business }))).toEqual([]);
    expect(details(contact + '<a href="tel:2125559999">Other location</a>')).toEqual([]);
    expect(details('<!--' + contact + '--><script>' + contact + '</script><a href="https://other.example.com/menu">Menu</a>')).toEqual([]);
    expect(details('<a href="/menu" aria-hidden="true">menu</a><a hidden href="tel:9145550123">Call</a>')).toEqual([]);
    for (const hidden of ['hidden', 'aria-hidden="true"', 'style="display: none"', 'style="visibility:hidden"']) {
      expect(details('<div ' + hidden + '><div>' + contact + '</div></div>')).toEqual([]);
      expect(details('<div ' + hidden + '><div>' + contact + '</div></div>' + contact)).toHaveLength(2);
    }
    expect(details('<a href="/menu?next=/redirect">menu</a><a href="tel:*729145550123">Call</a>')).toEqual([]);
  });
});
