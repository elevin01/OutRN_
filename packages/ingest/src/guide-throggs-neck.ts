import type { GuideVenue } from "./guide.js";

const winter = { area: "bronx", reviewed: "2026-12-26", through: "2027-01-17" } as const;
const newYear = ", 2026 Dec 31 unknown, 2027 Jan 01 unknown";

export const THROGGS_NECK: GuideVenue[] = [
  {
    ...winter, key: "fort_schuyler_museum", name: "Maritime Industry Museum at Fort Schuyler", category: "museum",
    lat: 40.80556, lon: -73.79194, pin: "Fort Schuyler coordinates, SUNY Maritime College, Throggs Neck",
    address: "6 Pennyfield Ave, Bronx, NY 10465", phone: "+1 718-409-7218",
    url: "https://nymaritimemuseum.org/visit/",
    sources: ["https://www.sunymaritime.edu/hours-directions", "https://nymaritimemuseum.org/about/",
      "https://en.wikipedia.org/wiki/Fort_Schuyler"],
    hours: "Mo-Sa 09:00-16:00" + newYear, price: { free: true }, admission: "walk_in",
    suggestedMinimum: 25, typical: 50,
    tip: "Look for the SS United States propeller, then enter the fort through the stone arch to see the ship models. Free parking.",
    family: "Find the five-bladed propeller on Erben Avenue, then compare the sailing ships inside the fort. Admission is free.",
  },
  {
    ...winter, key: "bridges_bar_tremont", name: "Bridges Bar", category: "bar", subtype: "sports_bar",
    lat: 40.818793, lon: -73.817119, pin: "NYC DOHMH, restaurant 41251541, 4100 East Tremont Ave",
    address: "4100 E Tremont Ave, Bronx, NY 10465", phone: "+1 347-398-9145",
    url: "https://bridgesbar.com/",
    sources: ["https://bronx.lehman.cuny.edu/api/views/mt6q-sf39/rows.pdf?accessType=DOWNLOAD#page=945"],
    hours: "Su-We 12:00-02:00, Th 11:00-03:00, Fr-Sa 11:00-03:30" + newYear +
      ", 2026 Dec 26 00:00-03:30 unknown, 2027 Jan 02 00:00-03:30 unknown",
    admission: "unknown", suggestedMinimum: 30, typical: 60,
    tip: "Call 347-398-9145 to check door rules and which of the ten screens will have your game. Ask about cover before heading out.",
  },
  {
    ...winter, key: "crosstown_diner_bruckner", name: "Crosstown Diner", category: "restaurant", cuisines: ["american"],
    lat: 40.832595, lon: -73.828745, pin: "NYC DOHMH, restaurant 40515675, 2880 Bruckner Blvd",
    address: "2880 Bruckner Blvd, Bronx, NY 10465", phone: "+1 718-597-3450",
    url: "https://crosstowndiner.com/",
    sources: ["https://bronx.lehman.cuny.edu/api/views/mt6q-sf39/rows.pdf?accessType=DOWNLOAD#page=1353"],
    menu: { url: "https://crosstowndiner.com/menu/burgers/", items: [
      { name: "Bronx Burger (regular)", cents: 1595 }, { name: "Bacon Cheeseburger (regular)", cents: 1460 },
    ] },
    // Use the earlier Thursday close. Leave the overnight handoff after holidays unconfirmed.
    hours: "Mo-Th 07:00-24:00, Fr-Su 00:00-24:00" + newYear +
      ", 2026 Dec 26 00:00-07:00 unknown, 2027 Jan 02 00:00-07:00 unknown",
    admission: "walk_in", suggestedMinimum: 30, typical: 45, tipBudget: { perPerson: 15.95 },
    tip: "Try the regular Bronx Burger with Swiss, bacon and honey mustard ($15.95 before tax). Check late menu availability.",
  },
  {
    ...winter, key: "my_bakery_double_tremont", name: "My Bakery Double Cafe", category: "cafe", subtype: "counter_service",
    lat: 40.818618, lon: -73.817289, pin: "Roadtrippers listing at 4112 E Tremont Ave",
    address: "4112 E Tremont Ave, Bronx, NY 10465", phone: "+1 731-444-0725",
    url: "https://www.restaurantji.com/ny/bronx/my-bakery-double-cafe-/",
    sources: ["https://maps.roadtrippers.com/us/the-bronx-ny/food-drink/my-bakery-double-cafe-the-bronx-ny--0",
      "https://bronxvoice.com/place/my-bakery-double-cafe-the-bronx",
      "https://www.ubereats.com/store/my-bakery-double-cafe/nJVm7USEWQy_gipMSlkubg"],
    // Listings differ on the weekday opening. Use their overlap and the early Sunday closing.
    hours: "Mo-Sa 08:00-19:00, Su 08:00-14:00" + newYear,
    admission: "walk_in", suggestedMinimum: 10, typical: 20,
    tip: "Ask what just came out of the oven at this Dominican bakery. Pair a pastry with hot chocolate and check counter prices.",
  },
];
