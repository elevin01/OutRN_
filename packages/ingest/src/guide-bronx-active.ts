import type { GuideVenue } from "./guide.js";

const holidayExceptions = ", 2026 Dec 31 unknown, 2027 Jan 01 unknown";

// The first rate starts when the courts open. Earlier hours cannot pass the opening-hours gate.
const caryLeedsWeekday = [
  { fromHour: 0, amount: 36 }, { fromHour: 9, amount: 50 },
  { fromHour: 16, amount: 105 }, { fromHour: 19, amount: 88 },
];
const caryLeedsWeekend = [
  { fromHour: 0, amount: 40 }, { fromHour: 8, amount: 80 }, { fromHour: 9, amount: 105 },
  { fromHour: 13, amount: 80 }, { fromHour: 18, amount: 45 },
];

/** Public indoor bookings. Venue hours bound a possible visit, never the live inventory. */
export const BRONX_ACTIVE: GuideVenue[] = [
  {
    key: "cary_leeds_tennis", area: "bronx", name: "Cary Leeds Center for Tennis & Learning",
    category: "activity", subtype: "tennis", reviewed: "2026-12-26", through: "2027-01-17",
    lat: 40.83971, lon: -73.89492, pin: "Cary Leeds Center, OpenStreetMap way 1554877862",
    address: "1720 Crotona Ave, Bronx, NY 10457", phone: "718-247-7420",
    url: "https://www.nyjtl.org/caryleeds/play/rates/",
    sources: ["https://www.nyjtl.org/caryleeds/contact/", "https://mapcarta.com/W1554877862"],
    hours: "Mo-Fr 07:00-22:00, Sa-Su 06:00-22:00" + holidayExceptions,
    admission: "reservation", requiresGroup: true, suggestedMinimum: 60, typical: 60,
    // Published winter court rates rule out an insufficient cap. A specific booking still needs a check.
    price: {
      unknown: true, roomHour: 36, roomHourIsMinimum: true,
      roomHourSchedule: [caryLeedsWeekend, caryLeedsWeekday, caryLeedsWeekday, caryLeedsWeekday,
        caryLeedsWeekday, caryLeedsWeekday, caryLeedsWeekend],
    },
    tip: "Rally under the Crotona Park bubble. Book a court for $36–105/hr. Weekend evenings from 6pm are $45/hr. Check gear.",
    friends: "Play doubles indoors at Crotona Park. Reserve a court for $36–105/hr, or $45/hr from 6pm on weekends. Bring racquets.",
  },
  {
    key: "sky_zone_bronx", area: "bronx", name: "Sky Zone Bronx",
    category: "activity", subtype: "trampoline_park", reviewed: "2026-12-26", through: "2027-01-10",
    lat: 40.85972, lon: -73.89072, pin: "Roadtrippers, Sky Zone Trampoline Park at 444 E 189th St",
    address: "444 E 189th St, 2nd Floor, Bronx, NY 10458", phone: "646-699-8899",
    url: "https://www.skyzone.com/bronx-ny/ways-to-play/",
    sources: [
      "https://www.skyzone.com/bronx-ny/", "https://www.skyzone.com/bronx-ny/events-calendar/",
      "https://www.skyzone.com/bronx-ny/programs/glow/", "https://www.skyzone.com/faqs/",
      "https://maps.roadtrippers.com/us/the-bronx-ny/attractions/sky-zone-trampoline-park-the-bronx-ny--0",
    ],
    // Friday and Saturday 8–10 pm is a separately ticketed GLOW session.
    hours: "Mo-Th 16:00-21:00, Fr 13:00-20:00, Sa 10:00-20:00, Su 10:00-21:00" + holidayExceptions,
    admission: "ticket", minimum: 120, typical: 120, price: { min: 39.99, extraPurchaseRequired: true },
    requiresAdultCompanion: { underAge: 13 },
    tip: "Two hours from $39.99. Bring or buy SkySocks. A parent or guardian signs the waiver for under-18s and stays for under-13s.",
    family: "SkySocks required. Check height limits. A parent or guardian signs the waiver for under-18s and stays for under-13s.",
  },
  {
    key: "stadium_pickleball", area: "bronx", name: "Stadium Tennis Center at Mill Pond Park",
    category: "activity", subtype: "pickleball", reviewed: "2026-12-26", through: "2027-01-17",
    lat: 40.8227, lon: -73.93173, pin: "Mill Pond Park, OpenStreetMap way 230064839",
    address: "725 Gateway Center Blvd, Bronx, NY 10451", phone: "718-665-4684",
    url: "https://www.stadiumtennisnyc.com/pickeball/",
    sources: ["https://www.stadiumtennisnyc.com/contact/", "https://mapcarta.com/W230064839"],
    // The $50/hr indoor slots are exactly two hours. Other times are sold as
    // separate blocks, so the building's all-day hours would be misleading.
    hours: "Mo-Fr 12:00-14:00, Sa-Su 20:00-22:00" + holidayExceptions,
    admission: "reservation", requiresGroup: true, minimum: 120, typical: 120,
    tip: "Reserve indoor pickleball at noon weekdays or 8pm weekends. The two-hour block is $100 per court. Check paddle rentals.",
  },
];
