import type { GuideVenue } from "./guide.js";

const winter = { area: "bronx", reviewed: "2026-12-26", through: "2027-01-10" } as const;
const holidays = ", 2026 Dec 31 unknown, 2027 Jan 01 unknown";

export const SOUTH_BRONX: GuideVenue[] = [
  {
    ...winter, key: "la_patrona_southern", name: "La Patrona", category: "restaurant", cuisines: ["mexican"],
    lat: 40.81226, lon: -73.903488, pin: "558 Southern Boulevard storefront, WhereOrg address record for La Espiga 3 Estrellas",
    address: "558 Southern Blvd, Bronx, NY 10455", phone: "+1 718-401-6000",
    url: "https://www.laspatronasrestaurantbronx.com/",
    sources: ["https://www.lapatronarestaurant812.com/", "https://www.whereorg.com/la-espiga-3-estrellas-37968432"],
    hours: "Mo-Sa 10:00-00:30, Su 10:00-23:30" + holidays + ", 2026 Dec 26 00:00-00:30 unknown, 2027 Jan 02 00:00-00:30 unknown",
    // Limit food plans to the published carryout window.
    kitchenHours: "Mo-Sa 10:00-24:00, Su 10:00-23:00" + holidays,
    admission: "reservation_available", suggestedMinimum: 35, typical: 60,
    tip: "Try birria tacos on Southern Blvd at E 149th. Call 718-401-6000 for a table, last food orders and weekend door rules.",
    friends: "Start with a shared fundido, then try the birria tacos. Call to confirm seating, prices and weekend entry rules.",
  },
  {
    ...winter, key: "bar_47_bruckner", name: "Bar 47", category: "bar", subtype: "billiards",
    lat: 40.80684, lon: -73.926885, pin: "47 Bruckner Blvd, triangulated from Hoodkit’s 15 nearby transit stop distances",
    address: "47 Bruckner Blvd, Bronx, NY 10454", phone: "+1 718-535-1272",
    url: "https://47bruckner.com/",
    sources: ["https://www.poolhalls.org/bar/bar-47-bronx-ny/", "https://hoodsdk.com/places/22"],
    hours: "Su-Tu 14:00-01:00, We-Th 14:00-02:00, Fr-Sa 14:00-03:00" + holidays +
      ", 2026 Dec 26 00:00-03:00 unknown, 2027 Jan 02 00:00-03:00 unknown",
    admission: "unknown", suggestedMinimum: 30, typical: 60,
    tip: "Play a rack of pool on Bruckner Blvd. Call 718-535-1272 about the wait, table rates and door policy first.",
    friends: "Pair up for doubles and rotate partners after each rack. Check table availability, fees and age rules before heading out.",
  },
];
