import type { GuideVenue } from "./guide.js";

const winter = { area: "bronx", reviewed: "2026-12-26", through: "2027-01-10" } as const;
const newYear = ", 2026 Dec 31 unknown, 2027 Jan 01 unknown";

export const PELHAM_BAY: GuideVenue[] = [
  {
    ...winter, key: "shamrock_inn_crosby", name: "Shamrock Inn", category: "bar", subtype: "billiards",
    lat: 40.846082, lon: -73.831747, pin: "NYC DOHMH inspection record 40572406, 1729 Crosby Avenue",
    address: "1729 Crosby Ave, Bronx, NY 10461", phone: "+1 347-281-8165",
    url: "https://www.restaurantji.com/ny/bronx/shamrock-inn-/",
    sources: ["https://www.reqly.ai/places/shamrock-inn-bronx-ny",
      "https://www.nyc.gov/assets/bronxcb10/downloads/pdf/minutes/2026/minutes_cb10_20261501.pdf#page=3",
      "https://bronx.lehman.cuny.edu/api/views/mt6q-sf39/rows.pdf?accessType=DOWNLOAD#page=1909"],
    // The new owner's community board filing lists a later Saturday opening than the directories.
    hours: "Mo-Fr 09:00-04:00, Sa-Su 11:00-04:00" + newYear +
      ", 2026 Dec 26 00:00-04:00 unknown, 2027 Jan 02 00:00-04:00 unknown",
    admission: "unknown", suggestedMinimum: 20, typical: 35,
    tip: "Play a rack of pool near the Buhre Ave stop. Call 347-281-8165 for the table wait, fees and door policy.",
    friends: "Take turns picking a jukebox track between racks. Call 347-281-8165 about entry rules, table fees and the wait.",
  },
  {
    ...winter, key: "alley_pizza_lounge", name: "The Alley Pizza Lounge", category: "restaurant", cuisines: ["pizza"],
    lat: 40.8520078, lon: -73.8299599, pin: "The Alley Pizza Lounge, AddressSchool listing 2370149",
    address: "3209 Westchester Ave, Bronx, NY 10461", phone: "+1 718-239-2000",
    url: "https://thealleypizzalounge.com/",
    sources: ["https://business.bronxchamber.org/list/member/the-alley-pizza-lounge-4514",
      "https://www.addressschool.com/company/2370149/the-alley-pizza-lounge"],
    menu: { url: "https://www.thealleypizzaloungeny.com/", items: [
      { name: "Classic Cheese Pizza", cents: 1100 }, { name: "Traditional Margherita Pizza", cents: 1500 },
      { name: "The Bacon German Pizza", cents: 1600 },
    ] },
    // The Chamber's narrower dining schedule avoids inferring table service from online ordering hours.
    hours: "Tu-Th 11:00-21:00, Fr-Sa 11:00-23:00, Su 13:00-20:00, Mo unknown" + newYear,
    admission: "reservation_available", suggestedMinimum: 35, typical: 45,
    tip: "Try the bacon and sauerkraut pizza near Pelham Bay station. Call 718-239-2000 for last orders and a table.",
    date: "Split a Margherita with fresh basil near the 6 train. Call 718-239-2000 to check the kitchen and reserve a table.",
  },
];
