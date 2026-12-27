import type { GuideVenue } from "./guide.js";

const winter = { area: "bronx", reviewed: "2026-12-26", through: "2027-01-10" } as const;
const holidays = ", 2026 Dec 31 unknown, 2027 Jan 01 unknown";

export const CITY_ISLAND: GuideVenue[] = [
  {
    ...winter, key: "clipper_coffee_city_island", name: "Clipper Coffee", category: "cafe",
    lat: 40.846339, lon: -73.7859764, pin: "274 City Island Ave, LatLong Clipper Coffee",
    address: "274 City Island Ave, Bronx, NY 10464", phone: "+1 718-744-0057",
    url: "https://cityislandchamber.org/listings/city-island/clipper-coffee/",
    sources: ["https://www.restaurantji.com/ny/bronx/clipper-coffee-/", "https://www.latlong.net/poi/clipper-coffee-239055"],
    hours: "Mo-Fr 07:00-17:00, Sa-Su 08:00-17:00" + holidays,
    admission: "walk_in", suggestedMinimum: 10, typical: 20,
    tip: "Bring a paperback for the book swap. Ask if there’s a cheddar scallion scone left to go with your coffee.",
    date: "Split a chocolate chip cookie and each pick a book from the café’s exchange shelf for the other person.",
  },
  {
    ...winter, key: "seafood_city_island", name: "Seafood City", category: "restaurant", subtype: "counter_service",
    lat: 40.850966, lon: -73.7896894, pin: "459 City Island Ave, LatLong Seafood City",
    address: "459 City Island Ave, Bronx, NY 10464", phone: "+1 718-885-3600", cuisines: ["seafood"],
    url: "https://seafoodcitybx.com/",
    sources: ["https://www.restaurantji.com/ny/bronx/seafood-city-/", "https://www.latlong.net/poi/seafood-city-130261"],
    menu: { url: "https://seafoodcitybx.com/", items: [
      { name: "New England clam chowder", cents: 650 }, { name: "Baked clams (6)", cents: 1200 },
    ] },
    hours: "Su-Th 11:00-23:00, Fr-Sa 11:00-24:00" + holidays,
    admission: "walk_in", suggestedMinimum: 15, typical: 25, tipBudget: { perPerson: 6.50 },
    tip: "Warm up with New England clam chowder ($6.50 before tax). Bring cash. Call 718-885-3600 for the line and last orders.",
    friends: "Compare notes over a cup of New England clam chowder each ($6.50 before tax). Cash only. Check the counter wait.",
  },
  {
    ...winter, key: "city_island_bridge_walk", name: "City Island Bridge walk", category: "waterfront",
    lat: 40.854568, lon: -73.791, pin: "Bx29 stop 100820, City Island Avenue and Kilroe Street",
    address: "City Island Ave & Kilroe St, Bronx, NY 10464",
    url: "https://davidwilliamrosales.com/2026/05/07/hiking-pelham-bay-park/",
    sources: ["https://www.nyc.gov/html/dot/downloads/pdf/dot_bridgereport17.pdf#page=116",
      "https://bustime.mta.info/?search=Bx29", "https://user2041470.sites.myregisteredsite.com/si/bxmapsec.html"],
    // The public bridge is open around the clock. Offer this walk only in daylight.
    hours: "Mo-Su sunrise-sunset", admission: "walk_in", price: { free: true }, suggestedMinimum: 20, typical: 30,
    tip: "From Kilroe Street, take the bridge walkway toward Pelham Bay Park. Loop back on the same side for the island view.",
    family: "Start at Kilroe Street. Follow the pedestrian walkway over the bridge and count boats on the way back to the island.",
  },
];
