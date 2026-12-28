import type { BookingRates } from "@outrn/core";
import type { GuideVenue } from "./guide.js";

import { CITY_ISLAND } from "./guide-city-island.js";
import { PELHAM_BAY } from "./guide-pelham-bay.js";
import { THROGGS_NECK } from "./guide-throggs-neck.js";
import { SOUTH_BRONX } from "./guide-south-bronx.js";
import { BRONX_ACTIVE } from "./guide-bronx-active.js";
import { BRONX } from "./guide-bronx.js";
import { SMITHTOWN } from "./guide-smithtown.js";
import { WESTCHESTER } from "./guide-westchester.js";
import { ESSEX } from "./guide-essex.js";
import { CRAFT_GUIDE } from "./guide-crafts.js";
import { RECREATION_GUIDE, RIDGE_HILL_EVENING } from "./guide-recreation.js";
import { QUICK_GUIDE } from "./guide-quick.js";
import { SHORT_GUIDE } from "./guide-short.js";
import { FOOD_GUIDE } from "./guide-food.js";
import { EXTRA_GUIDE } from "./guide-extras.js";

const puzzleRates: BookingRates = {
  standard: 44.99, peak: 49.99, groupPeakMinimum: 32.99, plusTax: true,
  peakAfterHour: [{ weekday: 5, hour: 17 }, { weekday: 6, hour: 12 }],
};
const puzzlePrice = { min: 28.99, max: 49.99, forTwo: puzzleRates };
const puzzleRegularHours = "Tu-Th 12:00-21:30; Fr-Sa 12:00-23:00; Su 12:00-20:00";
const gutterRegularHours = "Mo-Th 16:00-04:00, Fr 14:00-04:00, Sa-Su 12:00-04:00";
const sourMouseRegularHours = "Mo-Th 16:00-01:00, Fr 16:00-04:00, Sa 15:00-04:00, Su 15:00-01:00";

export const GUIDE: GuideVenue[] = [
  ...EXTRA_GUIDE,
  ...FOOD_GUIDE,
  ...CRAFT_GUIDE,
  ...RECREATION_GUIDE,
  ...SHORT_GUIDE,
  ...QUICK_GUIDE,
  ...ESSEX,
  ...WESTCHESTER,
  ...SMITHTOWN,
  ...BRONX,
  ...BRONX_ACTIVE,
  ...CITY_ISLAND,
  ...PELHAM_BAY,
  ...THROGGS_NECK,
  ...SOUTH_BRONX,
  {
    key: "gutter_les", area: "les", name: "The Gutter L.E.S.", category: "bar", subtype: "bowling_bar",
    lat: 40.718006, lon: -73.988579, pin: "LES capture, Overture 0b8add65-2f26-4465-8287-7533c8a36e42",
    url: "https://gutterbarbowl.com/lower-east-side",
    sources: ["https://gutterbarbowl.com/gutter-faq", "https://gutterbarbowl.com/les-party-info"],
    // Dec 18. No holiday schedule. Exclude late Christmas service too. Facts expire before New Year's Eve.
    hours: gutterRegularHours +
      ", 2026 Dec 24-25 unknown, 2026 Dec 26 00:00-04:00 unknown",
    through: "2026-12-30", admission: "walk_in", adultsFromHour: 19, requires21PlusGuest: true,
    minimum: 30,
    // Dec 25 recheck: LES party info confirms the six-player limit for a lane.
    price: { unknown: true, lane: { halfHourByDay: [42, 42, 42, 42, 50, 50, 50], shoes: 8, maxPlayers: 6 } },
    friends: "Half-hour lane $42–50 for up to six. Shoes $8 each. Physical ID. One 21+ guest before 7pm, then 21+ only. Check the wait.",
    date: "Split a half-hour lane and rent shoes. Check the wait. Physical ID. One 21+ guest required before 7pm, then 21+ only.",
    solo: "Ask the wait for a half-hour lane with shoe rental. Solo bowlers must be 21+. Bring physical ID.",
    tip: "Half-hour lane $42 Sun–Wed, $50 Thu–Sat. Shoes $8 each. Physical ID. One 21+ guest required before 7pm, then 21+ only.",
    // Regular hours, rates, ID and walk-in terms rechecked on the LES pages Dec 27.
    // Skip the holiday dates and the Jan 1 overnight carryover. Lane availability needs a check.
    // The venue does not say which rate applies during the overnight changes between tiers.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-27", through: "2027-01-10",
      hours: gutterRegularHours + ", Th,Su 00:00-04:00 unknown, 2027 Jan 02 00:00-04:00 unknown",
      admission: "unknown",
      tip: "Bowl a half-hour at 77 Essex. Walk in and check the lane wait. Bring physical ID. One 21+ guest before 7pm, then 21+ only.",
      solo: "Try for three spares in a half-hour. Shoes are $8. Bring physical ID. Solo bowlers must be 21+. Check the lane wait.",
    },
  },
  {
    key: "sour_mouse", area: "les", name: "Sour Mouse", category: "bar", subtype: "billiards",
    lat: 40.7188557, lon: -73.9883675, pin: "LES capture, OpenStreetMap node 11918630622",
    address: "110 Delancey St, Lower Level, New York, NY 10002", phone: "+1 973-951-4145",
    url: "https://www.sourmousenyc.com/play", sources: [
      "https://www.sourmousenyc.com/contact", "https://www.sourmousenyc.com/about",
      "https://www.eventbrite.com/e/scaries-cover-band-live-karaoke-at-sour-mouse-free-tickets-2007039512209",
    ],
    // Dec 18. The games page gives the stricter 8 pm cutoff. The footer only mentions Thu–Sat.
    hours: sourMouseRegularHours + ", 2026 Dec 24-25 unknown, 2026 Dec 26 00:00-04:00 unknown",
    through: "2026-12-30", admission: "walk_in", adultsFromHour: 20,
    solo: "Practice a solo rack. Call 973-951-4145 about minimums. $25/table/hr Sun–Thu, $35 Fri–Sat 9pm–close. 21+ after 8pm.",
    date: "Try one-on-one pool. $25/table/hr Sun–Thu, $35 Fri–Sat 9pm–close. Call 973-951-4145 for other rates. 21+ after 8pm.",
    friends: "Rotate partners at pool. $25/table/hr Sun–Thu, $35 Fri–Sat 9pm–close. Call 973-951-4145 about waits. 21+ after 8pm.",
    tip: "Try a race to three at pool. $25/table/hr Sun–Thu, $35 Fri–Sat 9pm–close. Call 973-951-4145 for rates. 21+ after 8pm.",
    // Dec 28. First-come game tables and regular hours are published. Skip the New Year
    // carryover and leave game access during and after the Scaries show unconfirmed.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-28", through: "2027-01-10",
      hours: sourMouseRegularHours + ", 2027 Jan 02 00:00-04:00 unknown, 2027 Jan 02 22:00-24:00 unknown, 2027 Jan 03 00:00-04:00 unknown",
      admission: "unknown",
      tip: "Race to three at pool. $25/table/hr Sun–Thu, $35 Fri–Sat from 9pm. Call 973-951-4145 to check the wait. 21+ after 8pm.",
      solo: "Practice a solo rack. $25/table/hr Sun–Thu, $35 Fri–Sat from 9pm. Call 973-951-4145 for minimums. 21+ after 8pm.",
    },
  },
  {
    key: "monster_mini_golf_yonkers",
    area: "white_plains",
    name: "Monster Mini Golf Yonkers",
    ...RIDGE_HILL_EVENING,
    category: "activity",
    subtype: "miniature_golf",
    lat: 40.9650246,
    lon: -73.856614,
    pin: "Ridge Hill tenant directory map pin, 221 Market St, level 2",
    url: "https://monsterminigolf.com/locations/us/ny/yonkers/",
    sources: ["https://monsterminigolf.com/locations/us/ny/yonkers/mini-golf/", "https://ridgehill.com/retail/monster-mini-golf/"],
    // Dec 24 recheck: the operator and tenant directory agree on regular hours.
    // The operator lists 45–60 minute rounds, without a dated holiday schedule.
    hours: "Mo-Th 11:00-21:00; Fr-Sa 11:00-22:00; Su 11:00-20:00; " +
      "2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    through: "2027-01-10",
    admission: "walk_in",
    solo: "Try to finish the 18 glow-in-the-dark holes with no more than three shots each. Find the course upstairs at Ridge Hill.",
    family: "Let the kids name the glowing monsters as you play 18 holes upstairs at Ridge Hill. Call 914-346-5072 about the wait.",
    tip: "Play 18 glow-in-the-dark holes upstairs at Ridge Hill. Count how many you can finish in two putts. Call ahead for the wait.",
    price: { min: 16 },
    typical: 60,
  },
  {
    key: "bowlero_white_plains",
    area: "white_plains",
    name: "Bowlero White Plains",
    category: "bowling",
    lat: 41.038,
    lon: -73.7838,
    pin: "Bowlero directions destination, 47 Tarrytown Rd",
    url: "https://www.bowlero.com/location/bowlero-white-plains",
    sources: ["https://www.bowlero.com/location/bowlero-white-plains/pricing",
      "https://www.bowlero.com/location/bowlero-white-plains/specials",
      "https://www.bowlero.com/location/bowlero-white-plains/arcade"],
    // Dec 23 recheck: the location's dated hours still apply. Stop before the New Year's Eve packages.
    hours: "Mo-Th 16:00-24:00; Fr 15:00-01:00, Sa 11:00-01:00, Su 11:00-23:00; " +
      "2026 Dec 21-24 11:00-24:00; 2026 Dec 25 14:00-24:00; 2026 Dec 26 11:00-01:00, 2026 Dec 27-30 11:00-24:00",
    through: "2026-12-30", admission: "reservation_available",
    // Dec 25 recheck: one walk-in game is listed at $15.99 at all times, plus $6.99 rental shoes.
    // The location says rates can vary by date and arrival time. Confirm the rate and lane wait.
    price: { unknown: true, gameRatesMayVary: true, gameRates: Array.from({ length: 7 }, () => ({ cents: 2298 })) },
    solo: "Bowl for three spares. $22.98 with shoes. Call 914-948-2677 to confirm the rate and lane wait. Ask about age rules.",
    family: "Let the kids choose a team name. $22.98 with shoes. Call 914-948-2677 to confirm the rate and lane wait. Ask about age rules.",
    tip: "Play one game. $22.98 listed with shoes. Call 914-948-2677 to confirm the rate and lane wait. Ask about age rules.",
    // Dec 28 recheck: use the Jan 2–3 special-hours listing after the 11 am–3 pm family deal.
    // Keep the estimate within one pricing day. The location is advertising a rebrand.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-28", through: "2027-01-03",
      hours: "Sa-Su 15:00-24:00",
      tip: "Try a rematch. Listed $22.98 with shoes. Call 914-948-2677 to confirm the rate and lane wait. Ask about age rules.",
    },
  },
  {
    key: "hudson_river_museum",
    area: "white_plains",
    name: "Hudson River Museum",
    category: "museum",
    lat: 40.95422,
    lon: -73.89635,
    pin: "OpenStreetMap way 654088901, museum building center",
    url: "https://www.hrm.org/plan-your-visit/",
    sources: ["https://www.openstreetmap.org/way/654088901", "https://www.hrm.org/exhibitions/exquisite-creatures/",
      "https://www.hrm.org/events/the-sky-tonight-holiday-edition/", "https://www.hrm.org/events/schools-out-stars-are-in-sosi/"],
    hours: "We-Fr 12:00-17:00; Sa-Su 11:00-17:00; Fr[1] 12:00-20:00; 2026 Dec 28-31 11:00-17:00; Jan 01,Jun 19,Jul 04,Dec 25 off; Nov Th[4] off",
    through: "2027-01-31",
    admission: "ticket",
    tip: "Look for real butterflies and minerals in Exquisite Creatures. Planetarium shows cost extra. Museum entry is $8 ages 3–18.",
    session: {
      dates: ["2026-12-19", "2026-12-20", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-02", "2027-01-03"],
      start: 14 * 60, minutes: 60, extraPerPerson: 8,
      text: "See Exquisite Creatures, then The Sky Tonight’s holiday show from 2–3pm. Book separately (+$8 per adult). Best for 8+.",
    },
    price: { min: 15 },
  },
  {
    key: "5th_dimension_vr",
    area: "white_plains",
    name: "5th Dimension VR",
    category: "arcade",
    subtype: "virtual_reality",
    lat: 41.0338243,
    lon: -73.7672438,
    pin: "OpenStreetMap node 13062659163, 55 Church St",
    address: "55 Church St, Suite 115, White Plains, NY 10601",
    phone: "+1 914-831-0081",
    url: "https://5thdimensionvr.com/pricing/",
    sources: ["https://5thdimensionvr.com/contact-us/", "https://5thdimensionvr.com/faq/", "https://www.openstreetmap.org/node/13062659163"],
    // December 25 recheck: the venue publishes December 31 hours, with no New Year's Day schedule.
    hours: "Mo-Th 15:00-22:00; Fr 12:00-23:00; Sa 10:00-23:00; Su 10:00-22:00; 2026 Dec 21-23 12:00-22:00; 2026 Dec 24 12:00-18:00; 2026 Dec 25 off; 2026 Dec 28-31 12:00-22:00; 2027 Jan 01 unknown",
    through: "2027-01-10",
    admission: "reservation_available",
    solo: "Ask for a solo VR puzzle. Check one station. $25.99 for 30 min including training. Bring socks and sign a waiver.",
    friends: "Play Cook Out with up to four. Check matching stations. $25.99 each for 30 min. Bring socks and sign waivers.",
    date: "Try Cook Out together. Check two stations for the same time. $25.99 each for 30 min. Bring socks and sign waivers.",
    family: "Play Plush Rush (up to eight). Check stations. Bring socks. A parent or guardian signs for minors.",
    tip: "Try 30 min of VR for $25.99 each. It includes 10 min training. Check stations first. Bring socks and sign a waiver.",
    minAge: 8,
    price: { min: 25.99, max: 25.99 },
    minimum: 30, leadMinutes: 15,
  },
  {
    key: "puzzle_parlour_white_plains",
    reviewed: "2026-12-22",
    address: "131 Court Street, White Plains, NY 10601", phone: "+1 914-368-8222",
    area: "white_plains",
    name: "The Puzzle Parlour",
    category: "activity",
    subtype: "escape_game",
    lat: 41.02906,
    lon: -73.76612,
    pin: "131 Court St, between OpenStreetMap lots 724690168 and 724690072 (approx.)",
    url: "https://www.thepuzzleparlour.com/white-plains/contact/",
    sources: ["https://www.thepuzzleparlour.com/white-plains/faq/", "https://www.thepuzzleparlour.com/white-plains/book-now/",
      "https://www.thepuzzleparlour.com/white-plains/rooms/"],
    hours: puzzleRegularHours + "; 2026 Dec 24-25 unknown",
    through: "2026-12-30",
    admission: "reservation",
    tip: "Book for 2–8. Best for 10+. Ages 14 and under need a paying adult. Lowest rate for 6–8, plus tax. Arrive 15 min early.",
    date: "Private escape for two. Ages 14 and under need a paying adult. Arrive 15 min early. Peak Fri 5pm/Sat noon onward, plus tax.",
    price: puzzlePrice,
    // Dec 27 recheck. Reuse the posted weekly schedule after the unverified New Year holidays.
    nextSeason: {
      reviewed: "2026-12-27", starts: "2027-01-02", through: "2027-01-10",
      hours: puzzleRegularHours, price: puzzlePrice,
      tip: "Try The Heist. Best for 10+. Ages 14 and under need a paying adult. Lowest rate for 6–8, plus tax. Arrive 15 min early.",
    },
    minimum: 60, requiresGroup: true, requiresAdultCompanion: { underAge: 15 }, leadMinutes: 15,
  },
  {
    key: "neuberger_museum_of_art",
    area: "white_plains",
    name: "Neuberger Museum of Art",
    category: "museum",
    lat: 41.0478784,
    lon: -73.7029822,
    pin: "OpenStreetMap way 863217939, White Plains capture",
    url: "https://www.purchase.edu/neuberger-museum-of-art/visit/",
    sources: ["https://www.openstreetmap.org/way/863217939", "https://www.purchase.edu/live/news/9383-the-guerrilla-girls-complaints-department"],
    hours: "We-Su 12:00-17:00",
    through: "2026-12-20",
    admission: "walk_in",
    tip: "Chalk a complaint on the Guerrilla Girls’ wall in Klein Gallery. Free entry. Nonmembers pay at W1. Groups of 10+ must book.",
    price: { free: true },
  },
];
