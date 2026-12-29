import type { EventInput } from "./events.js";

type Show = (key: string, date: string, start: number, end: number | null,
  listing: Omit<EventInput, "id" | "start" | "end">) => void;

/** Use the advertised performance time. */
export function addEastVillageShows(show: Show) {
  // LES capture, OpenStreetMap node 9147146733, 505 E 6th St.
  const club = { name: "Club Cumming", lat: 40.7253473, lon: -73.9834179 };
  for (const [key, date, start, end, slug, title, tip] of [
    ["review-mode", "2026-12-23", 1170, 1260, "2026/12/23/review-mode-with-carson-olshansky",
      "Watch comics rewrite awkward encounters at Review Mode", "Doors at 7. You can submit your own story or just listen."],
    ["braided", "2026-12-30", 1140, 1230, "2026/12/30/grace-bahlers-braided",
      "Catch standup and improv together at Grace Bahler’s Braided", "Doors at 6:30. Olivia Von Blue hosts the show."],
  ] as const) {
    show(key, date, start, end, {
      place: club, title, kinds: ["comedy"], atBar: true, minAge: 21, admission: "ticket",
      price: { min: 15, max: null, currency: "USD" }, url: "https://clubcummingnyc.com/schedule/" + slug,
      tip: tip + " Bring ID, 21+. Check Eventbrite for tickets and fees.",
      evidence: "Club Cumming lists a 90-minute show, $15 general admission and ages 21+.",
    });
  }

  // Caveat, 21A Clinton St, pin from the venue's Eventbrite directions.
  show("caveat-un-topical-comedy", "2027-01-02", 21 * 60 + 30, 23 * 60, {
    place: { name: "Caveat", lat: 40.7206603, lon: -73.9843763 },
    title: "Hear comics retire old topical jokes at A Night of Un-Topical Comedy",
    kinds: ["comedy"], atBar: true, minAge: 21, admission: "ticket",
    price: { min: 18.76, max: 20, currency: "USD" },
    url: "https://caveat.nyc/events/a-night-of-un-topical-comedy-2027-01-02",
    tip: "Doors 9pm, 21+. $18.76 with fees in advance, $20 at the door if space. No drink minimum. Seats first come.",
    evidence: "Checked Dec 25. Caveat lists both in-person rates, age 21+, and no drink minimum. Its ticket listing confirms Jan 2, 9:30–11 pm, with doors at 9. Availability and late entry unconfirmed. https://www.eventbrite.com/e/a-night-of-un-topical-comedy-tickets-2004967279104",
  });

  // LES capture, OpenStreetMap node 7167147108, 25 Avenue A.
  const berlin = { name: "Berlin Under A", lat: 40.7230062, lon: -73.9860348 };
  for (const [slug, date, start, ticket, title] of [
    ["absolutely-not-second-adolescence", "2026-12-29", 1140, 13.22, "Catch Absolutely Not’s shoegaze debut with Second Adolescence"],
    ["freeda-lou-amelia-saul", "2026-12-30", 1110, 20.07, "Hear Freeda Lou and Amelia Saul on a double bill"],
  ] as const) {
    show(slug, date, start, null, {
      place: berlin, title, kinds: ["live_music"], atBar: true, minAge: 21, admission: "ticket",
      price: { min: ticket, max: null, currency: "USD" }, url: "https://berlin.nyc/tm-event/" + slug + "/",
      tip: "Doors at 6 at 25 Avenue A. Bring ID, 21+. Check tickets, fees and the last set before going.",
      evidence: "Berlin lists ticket price, age and show time with no published finish. Dates at https://berlin.nyc/calendar/",
    });
  }

  // East Village bookstore, 197 E 3rd St, OpenStreetMap node 7296799858.
  const bookClub = { name: "Book Club Bar", lat: 40.72293, lon: -73.98329 };
  show("book-club-greg-maryland", "2026-12-27", 20 * 60, 22 * 60, {
    place: bookClub,
    title: "Hear Greg Maryland play an acoustic set at Book Club Bar",
    kinds: ["live_music"], atBar: true, lateEntry: false,
    price: { free: true }, url: "https://www.bookclubbar.com/events/6973020261227",
    tip: "Head to the back of the East Village shop at 197 E 3rd St. Free, no ticket. Arrive early for a seat.",
    evidence: "Checked Dec 23. Book Club Bar lists a free, non-ticketed acoustic show from 8 to 10 pm in the East Village shop. No event-specific age policy, seats or late entry confirmed.",
  });
  show("book-club-patty-keough", "2027-01-03", 20 * 60, 22 * 60, {
    place: bookClub,
    title: "Hear Patty Keough play an acoustic set at Book Club Bar",
    kinds: ["live_music"], atBar: true, lateEntry: false,
    price: { free: true }, url: "https://www.bookclubbar.com/events/6819320270103",
    tip: "Browse the shelves before the acoustic set at the back. Free, no ticket. Arrive early for a seat.",
    evidence: "Checked Dec 25. Book Club Bar lists Patty Keough from 8 to 10 pm at its East Village shop, free and non-ticketed. No event-specific age policy, seats or late entry confirmed. https://www.bookclubbar.com/events",
  });
  show("book-club-adam-cordero", "2027-01-10", 20 * 60, 22 * 60, {
    place: bookClub,
    title: "Hear Adam Cordero play an acoustic set at Book Club Bar",
    kinds: ["live_music"], atBar: true, selfPaced: true,
    price: { free: true }, url: "https://www.bookclubbar.com/events/6819820270110",
    tip: "Free acoustic set in the back of 197 E 3rd St. No ticket. Check space, age rules and any drink minimum before leaving.",
    evidence: "Checked Dec 29. The venue's current dated listing names Adam Cordero for Jan 10, 8–10 pm, free and non-ticketed. " +
      "The performance is in the rear of the East Village store, which stays open for browsing. " +
      "Seats, age rules, drink minimum and late entry are unconfirmed. Venue FAQ: https://www.bookclubbar.com/faq.",
  });

  // 154 Orchard St, pin from the event page's map.
  const closeUp = { name: "Close Up", lat: 40.72082, lon: -73.98874 };
  for (const hour of [20, 22]) {
    show("close-up-kush-abadey", "2027-01-02", hour * 60, (hour + 1) * 60, {
      place: closeUp, title: "Hear Kush Abadey lead a jazz quartet at Close Up",
      kinds: ["live_music"], atBar: true, minAge: 0, admission: "ticket",
      price: { min: 37.49, max: null, currency: "USD" }, extraPurchaseRequired: true,
      url: "https://www.viewcy.com/event/kush_abadey_1",
      tip: "All ages. $37.49 with fees plus one drink. Check tickets. Seats are first come, with some standing room.",
      evidence: "Checked Dec 25. Close Up lists all-ages sets from 8 to 9 and 10 to 11 pm. Both Viewcy ticket pages list $37.49 with fees, first-come seating and standing room. Late entry is unconfirmed. The venue requires one drink: https://www.closeupnyc.com/calendar",
    });
  }
  for (const start of [19 * 60 + 30, 21 * 60]) {
    show("close-up-jacob-sacks", "2027-01-04", start, start + 60, {
      place: closeUp, title: "Hear Jacob Sacks lead an improvised jazz quintet at Close Up",
      kinds: ["live_music"], atBar: true, minAge: 0, admission: "ticket",
      price: { min: 27.08, max: null, currency: "USD" }, extraPurchaseRequired: true,
      url: "https://www.viewcy.com/event/jacob_sacks__chet_do",
      tip: "Hear sax and trombone with Sacks on piano. All ages. $27.08 with fees plus one drink. Check tickets. Seats first come.",
      evidence: "Checked Dec 28. Close Up’s Viewcy lists Jan 4 sets at 7:30–8:30 and 9–10 pm. Both checkouts show all ages and $27.08 with fees, with first-come seats and some standing room. Venue requires one drink: https://www.closeupnyc.com/calendar. Capacity and late entry unconfirmed.",
    });
  }

  // Sugar Mouse, 47 3rd Ave, pin from the venue's event directions.
  const sugarMouse = { name: "Sugar Mouse", lat: 40.7308173, lon: -73.988621 };
  for (const [date, id] of [
    ["2026-12-27", "2007037624563"],
    ["2027-01-03", "2007037625566"],
    ["2027-01-10", "2007037626569"],
  ] as const) {
    show("sugar-mouse-blues-rockets", date, 16 * 60 + 30, 19 * 60 + 30, {
      place: sugarMouse, title: "Hear the NY Blues Rockets lead an afternoon blues jam",
      kinds: ["live_music"], atBar: true, minAge: 0, selfPaced: true, price: { free: true },
      url: "https://www.eventbrite.com/e/weekly-blues-jam-ny-blues-rockets-tickets-" + id,
      tip: "Free, all ages. Online RSVP closes at 3:30pm. Without an RSVP, check door entry before leaving. Ask about any drink minimum.",
      evidence: "Dec 27 check. Sugar Mouse's dated Eventbrite listing gives 4:30–7:30 pm, free entry and all ages, with online RSVP closing at 3:30 pm. Door entry, capacity, drink minimum and late entry are unconfirmed. https://www.sugarmousenyc.com/faqs",
    });
  }

  show("sugar-mouse-zenhow", "2026-12-26", 22 * 60, 25 * 60, {
    place: sugarMouse, title: "Catch local violinist and MC ZenHow at Sugar Mouse",
    kinds: ["live_music"], atBar: true, minAge: 21,
    price: { free: true },
    url: "https://www.eventbrite.com/e/live-music-zenhow-cover-band-tickets-2006853689408",
    tip: "Free entry, doors at 10pm. Bring ID, 21+. Check whether an RSVP or drink minimum applies.",
    evidence: "Checked Dec 25. Sugar Mouse's organizer calendar dates this night-after-Christmas show Dec 26. The event body says 10 pm to 1 am, free entry and 21+. No later occurrence, RSVP requirement, drink minimum or late entry confirmed.",
  });

  show("sugar-mouse-deadlicious", "2027-01-02", 22 * 60 + 30, 26 * 60, {
    place: sugarMouse, title: "Hear Deadlicious at Sugar Mouse’s Phish after-party",
    kinds: ["live_music"], atBar: true, minAge: 21,
    price: { free: true },
    url: "https://www.eventbrite.com/e/live-music-deadlicious-cover-band-night-2-tickets-2007039189243",
    tip: "Free entry, doors at 10:30pm. Bring ID, 21+. Check whether an RSVP or drink minimum applies.",
    evidence: "Checked Dec 25. Sugar Mouse's current event header and body list Jan 2 from 10:30 pm to 2 am, free entry and 21+. RSVP requirements, drink minimum, capacity and late entry are unconfirmed.",
  });
}
