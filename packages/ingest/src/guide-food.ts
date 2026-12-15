import type { GuideVenue } from "./guide.js";

export const FOOD_GUIDE: GuideVenue[] = [
  {
    key: "whistling_rail", area: "bronxville", name: "Whistling Rail", category: "bar", subtype: "cocktail_bar",
    lat: 40.9413164, lon: -73.8351202, pin: "Bronxville capture, OpenStreetMap node 12179324756",
    url: "https://www.bxvlcoffeehouse.com/whistling-rail.html",
    sources: ["https://www.bxvlcoffeehouse.com/"],
    hours: "Th-Sa 17:30-24:00",
    through: "2026-12-23", admission: "walk_in",
    tip: "Find the lantern on the north side of the train station. Go inside for cocktails and tapas. Last call is 11:15pm.",
  },
  {
    key: "katzs_delicatessen", area: "les", name: "Katz's Delicatessen", category: "restaurant",
    lat: 40.7223431, lon: -73.987353, pin: "LES capture, OpenStreetMap node 1915398676",
    url: "https://katzsdelicatessen.com/store-menu",
    sources: ["https://www.openstreetmap.org/node/1915398676"],
    // Use only the hours in the current capture. Sunday late seating varies.
    hours: "Mo-Th 08:00-22:15; Fr 08:00-24:00; Sa 00:00-24:00; Su 00:00-22:15",
    through: "2026-12-23", admission: "walk_in",
    tip: "Try half a pastrami on rye with matzo ball soup. Keep your ticket until you pay, even if you share a sandwich.",
  },
  {
    key: "opus_lobby_lounge", area: "white_plains", name: "The Opus Lobby Lounge", category: "restaurant",
    lat: 41.0328349, lon: -73.7673733, pin: "White Plains capture, OpenStreetMap node 10135400964",
    url: "https://www.theopuswestchester.com/dining/the-lounge",
    sources: ["https://artswestchester.org/gallery-exhibit/world-builders/"],
    // The hotel now serves breakfast only in the lobby. Evening cocktails are upstairs at Bar XI.
    hours: "Mo-Fr 07:00-11:00; Sa-Su 07:00-13:00",
    through: "2026-12-23", admission: "unknown",
    tip: "Make it a breakfast date in the hotel lobby. On weekends, walk to World Builders at Peckham Gallery after noon.",
  },
  {
    key: "bar_xi_white_plains", area: "white_plains", name: "Bar XI", category: "bar", subtype: "cocktail_bar",
    lat: 41.0328349, lon: -73.7673733, pin: "The Opus hotel, White Plains capture, OpenStreetMap node 10135400964 (lobby)",
    url: "https://www.theopuswestchester.com/dining/bar-xi",
    sources: ["https://resy.com/cities/white-plains-ny/venues/bar-xi", "https://findingthehudsonvalley.com/2026/04/13/chef-anthony-goncalves-opens-luxury-private-club-and-speakeasy-in-white-plains/"],
    // Access varies by day. Keep the check-first prompt and omit Sunday without published hours.
    hours: "Mo-Sa 16:30-22:00",
    through: "2026-12-23", admission: "reservation",
    tip: "Ask about the Shiso Harmony cocktail and watch the skyline light up from the 42nd floor. Book on Resy Thu–Sat.",
  },
  {
    key: "dumpling_plus_noodle", area: "bronxville", name: "Dumpling + Noodle", category: "restaurant",
    lat: 40.9413542, lon: -73.8375325, pin: "Bronxville capture, OpenStreetMap node 7938969559",
    url: "https://www.dumplingplusnoodle.com/menu",
    sources: ["https://www.dumplingplusnoodle.com/noodles-rice", "https://www.dumplingplusnoodle.com/about"],
    hours: "Mo-Sa 11:30-20:30; Su 12:00-20:30",
    through: "2026-12-23", admission: "reservation_available",
    typical: 60,
    tip: "Start with six pork soup dumplings ($8.95) or go straight for the roast duck noodle soup. Call ahead for a table.",
  },
  {
    key: "jc_fogartys", area: "bronxville", name: "J.C. Fogarty's", category: "restaurant", subtype: "pub",
    lat: 40.9392888, lon: -73.8344786, pin: "Bronxville capture, OpenStreetMap way 851112210",
    url: "https://www.jcfogartys.com/",
    sources: ["https://www.jcfogartys.com/dinner-menu", "https://menusweb.com/restaurants/jc-fogartys-town-tavern-menu-village-of-bronxville"],
    hours: "Su-Th 11:30-22:00; Fr-Sa 11:30-23:00",
    through: "2026-12-23", admission: "unknown",
    tip: "Order the Irish lamb stew and shepherd's pie for the table. Swap a few bites and pick your favorite.",
  },
  {
    key: "slave_to_the_grind", area: "bronxville", name: "Slave To the Grind", category: "cafe",
    lat: 40.9407569, lon: -73.8337657, pin: "Bronxville capture, OpenStreetMap node 7938966034",
    url: "https://www.slavetothegrindcoffeehouse.com/",
    sources: ["https://www.slavetothegrindcoffeehouse.com/contact-us"],
    // The homepage lists an extra evening hour. Use only the hours both pages agree on.
    hours: "Mo-Th 06:30-19:00; Fr-Sa 06:30-20:00; Su 07:00-20:00",
    through: "2026-12-23", admission: "walk_in",
    tip: "Try a frozen blended coffee or warm up with a chai. Take a pastry for a walk down Pondfield Road.",
  },
];
