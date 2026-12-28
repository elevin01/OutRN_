import type { GuideVenue } from "./guide.js";

const vanessasChinatownTip = "Ask for eight chive and pork dumplings ($6.50 on Uber Eats before tax). Call to check the line and counter price.";
const charmHours = "Mo-Th 12:00-19:00; Sa-Su 11:00-18:30, Fr unknown";
const charmTip = "Call for the full bracelet price and pickup time. At 145 Orchard, pick a charm that reminds you of each other.";
const nomWahHours = "Mo-Su 11:00-21:00";
const nomWahTip = "Try $13.50 soy-sauce noodles before tax and tip at 13 Doyers. Call about the wait and table rules. Cash or AmEx.";

// Short visits from Essex Market. The times are planning estimates.
// Hours for the hall cover browsing only. Vendor schedules and purchases are separate.
// Autophoto admission covers the exhibition, never the optional recording or photo strips.
export const ESSEX: GuideVenue[] = [
  {
    key: "vanessas_eldridge", area: "les", name: "Vanessa's Dumpling House", category: "restaurant", subtype: "counter_service",
    lat: 40.7182938, lon: -73.9917781, pin: "LES capture, OpenStreetMap node 1884473154",
    address: "118A Eldridge Street, New York, NY 10002", phone: "+1 212-625-8008", cuisines: ["chinese"],
    url: "https://www.vanessas.com/chinatown",
    sources: ["https://www.vanessas.com/locations", "https://www.openstreetmap.org/node/1884473154",
      "https://www.corner.inc/place/pqtvFYEQoBvf?listId=5b920e3f-6084-44b4-97a3-e645f2c8cd52",
      "https://www.ubereats.com/store/vanessas-dumpling-house-chinatown/7NTX7f40XD2BZuFMHLulhw"],
    // Use the narrower Chinatown page hours. The locations directory says 10:30–21:30.
    hours: "Mo-Su 11:00-21:00; 2026 Dec 24-25 unknown", reviewed: "2026-12-21", through: "2026-12-30",
    admission: "walk_in", tipBudget: { perPerson: 6.50 },
    date: "Split two orders of eight, chive-pork and cabbage-pork ($13 on Uber Eats before tax). Call to check the counter price.",
    friends: "Compare pork dumplings with chive or cabbage ($6.50 on Uber Eats before tax for eight). Check the counter price.",
    family: "Try eight cabbage and pork dumplings ($6.50 on Uber Eats before tax). Call to check the wait and counter price.",
    tip: vanessasChinatownTip,
    // Dec 28 recheck: retain the store page's narrower hours and the labeled delivery quote.
    // No posted New Year schedule or confirmed counter price.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-28", through: "2027-01-10",
      hours: "Mo-Su 11:00-21:00", admission: "unknown", tip: vanessasChinatownTip,
    },
  },
  {
    key: "essex_market", area: "les", name: "Essex Market", category: "market",
    lat: 40.7179202, lon: -73.9880505, pin: "88 Essex Street, LES capture, OpenStreetMap way 690624940",
    url: "https://www.essexmarket.nyc/visit",
    sources: ["https://www.seenewyork.nyc/guide/essex-market/", "https://www.openstreetmap.org/way/690624940"],
    // The market lists both holiday closures. Leave the two eves unconfirmed.
    hours: "Mo-We 08:00-20:00; Th-Sa 08:00-21:00; Su 10:00-18:00; 2026 Dec 24 unknown; 2026 Dec 25 off; 2026 Dec 31 unknown; 2027 Jan 01 off",
    through: "2027-01-10", admission: "walk_in", suggestedMinimum: 20, typical: 30, price: { free: true },
    tip: "Browse the stalls at 88 Essex. Each pick a picnic ingredient and see if they go together. Food costs extra.",
    solo: "Browse the stalls at 88 Essex for free. Find one ingredient you’ve never cooked with and plan a dish. Food costs extra.",
    family: "Walk the aisles at 88 Essex. Let the kids spot a food for every color of the rainbow. Food costs extra.",
  },
  {
    key: "nom_wah_doyers", area: "les", name: "Nom Wah Tea Parlor", category: "restaurant",
    lat: 40.7144593, lon: -73.9981968, pin: "LES capture, OpenStreetMap node 4284811306",
    address: "13 Doyers St, New York, NY 10013", phone: "+1 212-962-6047", cuisines: ["chinese"],
    url: "https://www.nomwah.com/chinatown", sources: ["https://www.openstreetmap.org/node/4284811306"],
    // The Doyers FAQ includes major holidays. Pairs walk in, and bookings for 3–5 are Mon–Thu only.
    // No current table, holiday wait time or all-in price is confirmed.
    hours: nomWahHours, reviewed: "2026-12-23", through: "2027-01-03", admission: "unknown",
    minimum: 45, typical: 60,
    menu: { url: "https://www.nomwah.com/s/NYC-Menu-Legal-8_1.pdf", items: [
      { name: "Shanghainese Soup Dumplings", cents: 635 },
      { name: "Shrimp Dumplings", cents: 685 },
      { name: "Scallion Pancakes", cents: 550 },
    ] },
    tipBudget: { perPerson: 13.50, alternatives: [{ perPerson: 6.35,
      text: "For a snack, try $6.35 pork soup dumplings before tax and tip. Call about the wait. Cash or AmEx.",
    }] },
    tip: nomWahTip,
    date: "Split pork soup dumplings, shrimp dumplings & scallion pancakes. $18.70 total pre-tax/tip. Pairs walk in. Cash/AmEx.",
    family: "Share egg-fried rice and scallion pancakes. $18.50 before tax and tip. Call about the wait and table rules. Cash or AmEx.",
    // Dec 28 recheck of the Doyers FAQ and linked menu. Continue to check waits and total cost.
    nextSeason: {
      starts: "2027-01-04", reviewed: "2026-12-28", through: "2027-01-10",
      hours: nomWahHours, tip: nomWahTip,
    },
  },
  {
    key: "broken_kilometer", area: "les", name: "The Broken Kilometer (DIA)", category: "gallery", subtype: "installation_art",
    lat: 40.7240871, lon: -74.0021462, pin: "393 West Broadway, LES capture, OpenStreetMap node 2547223676",
    url: "https://www.diaart.org/visit/visit-our-locations-sites/walter-de-maria-the-broken-kilometer-new-york-united-states",
    sources: ["https://www.openstreetmap.org/node/2547223676"],
    hours: "We-Su 12:00-15:00,15:30-18:00; 2026 Dec 24-25 off; 2026 Dec 31 off; 2027 Jan 01 off",
    through: "2027-01-10", admission: "walk_in", wheelchair: "no", suggestedMinimum: 15, typical: 20, price: { free: true },
    tip: "Guess how many brass rods fill the five rows at 393 West Broadway. Three steps up, no wheelchair access.",
    solo: "Follow the widening gaps between 500 brass rods at 393 West Broadway. Three steps up, no wheelchair access.",
  },
  {
    key: "astor_place_cube", area: "les", name: "Astor Place Cube", category: "viewpoint", subtype: "public_art",
    lat: 40.729872, lon: -73.991024, pin: "Astor Place Plaza, LES capture, Overture 7c1ff5d3-75f4-44b0-bd80-c4e59fb44b53",
    url: "https://tonyrosenthal.com/the-alamo/",
    sources: ["https://www.nyc.gov/html/dot/downloads/pdf/dotart-permanent-art-projects.pdf#page=2"],
    hours: null, through: "2027-01-31", admission: "walk_in", price: { free: true },
    tip: "Circle Tony Rosenthal’s Alamo in Astor Place Plaza. Take turns framing a photo where the cube looks like it floats.",
    solo: "Circle the steel cube in Astor Place Plaza. Find an angle where the edges line up with the buildings behind it.",
  },
  {
    // The map pin and gallery phone match. The captured street and Sunday hours do not.
    key: "krause_orchard", area: "les", name: "Krause Gallery", category: "gallery",
    lat: 40.720719, lon: -73.9892808, pin: "LES capture, OpenStreetMap node 2555126629",
    address: "149 Orchard Street, New York, NY 10002",
    url: "https://www.krausegallery.com/about",
    sources: ["https://www.krausegallery.com/", "https://www.openstreetmap.org/node/2555126629"],
    // Monday and Tuesday are by appointment. No posted Sunday or holiday walk-in hours.
    hours: "We-Fr 12:00-17:00; Sa 12:00-18:00; Su-Tu unknown; 2026 Dec 24-31 unknown; 2027 Jan 01 unknown",
    through: "2027-01-10", admission: "unknown",
    tip: "At 149 Orchard, each pick a piece you’d hang at home. Call ahead to check what’s on view.",
    solo: "At 149 Orchard, pick a contemporary work and sketch its outline in a minute. Call ahead to check what’s on view.",
  },
  {
    key: "ki_smith_forsyth", area: "les", name: "Ki Smith Gallery", category: "gallery",
    lat: 40.7212881, lon: -73.9912165, pin: "170 Forsyth Street, LES capture, OpenStreetMap node 12852178435",
    url: "https://www.kismithgallery.com/",
    sources: ["https://www.kismithgallery.com/about",
      "https://www.kismithgallery.com/event-details/poetry-reading-with-gerard-malanga-2",
      "https://www.openstreetmap.org/node/12852178435"],
    // Exhibition dates do not establish holiday access. Leave the break unconfirmed.
    // The Jan 2 reading is ticketed. Ordinary gallery access during and after it is unconfirmed.
    hours: "We-Su 12:00-18:00; 2026 Dec 24-31 unknown; 2027 Jan 01 unknown, 2027 Jan 02 16:00-18:00 unknown",
    through: "2027-01-03", admission: "unknown",
    tip: "Find a familiar face in Gerard Malanga’s 130 photos at 170 Forsyth. Catch part of his looping Film Notebooks.",
  },
  {
    key: "autophoto_orchard", area: "les", name: "Autophoto", category: "gallery",
    lat: 40.7195, lon: -73.9897, pin: "Booth Beacon, 121 Orchard St",
    address: "121 Orchard St, New York, NY 10002",
    url: "https://www.autophoto.org/on-the-record",
    sources: ["https://www.autophoto.org/newyork", "https://boothbeacon.org/booth/autophoto-new-york-usa"],
    // The exhibit is listed as open without an end date. Recheck the guide in January;
    // the gallery does not publish holiday hours or booth availability.
    hours: "Tu-Su 12:00-22:00, 2026 Dec 24-25 unknown, 2026 Dec 31 unknown, 2027 Jan 01 unknown",
    reviewed: "2026-12-25", through: "2027-01-10", admission: "walk_in",
    suggestedMinimum: 20, typical: 30, price: { free: true },
    tipBudget: { perPerson: 20, alternatives: [{
      perPerson: 0, text: "Browse the free show at 121 Orchard. Pick an album cover for each other, then listen to vintage recorded letters.",
      solo: "Listen to vintage voice letters at 121 Orchard. Find a musician’s photo strip you’d use as an album cover. Free entry.",
    }] },
    tip: "See musicians’ photo strips free at 121 Orchard. Ask about a $20 vinyl recording, up to two minutes in a 1950s booth.",
    solo: "Browse album art free at 121 Orchard. Ask about recording a note to your future self on vinyl. $20 for up to two minutes.",
  },
  {
    key: "holographic_studios", area: "les", name: "Holographic Studios NYC", category: "gallery",
    lat: 40.7226517, lon: -73.9846926, pin: "172 E 2nd St, LES capture, OpenStreetMap node 13527284801",
    reviewed: "2026-12-25", address: "172 E 2nd St, New York, NY 10009",
    url: "https://www.holostudios.nyc/visit",
    sources: ["https://www.holostudios.nyc/event-details/opening-reception-fractured-memories",
      "https://www.artrabbit.com/events/fractured-memories?__cc=1", "https://holographer.com/",
      "https://www.openstreetmap.org/node/13527284801"],
    // The show runs through February 18. Use the shared exhibit and gallery hours,
    // keep the New Year holiday hours unconfirmed, and recheck the guide in January.
    hours: "Tu 13:00-18:00; We-Th 12:00-18:00; Fr 13:00-18:00; Sa 12:00-18:00" +
      ", Tu 12:30-13:00 unknown, Fr-Sa 18:00-19:00 unknown, 2026 Dec 24-25 unknown" +
      ", 2026 Dec 31 unknown, 2027 Jan 01 unknown",
    through: "2027-01-10", admission: "walk_in", suggestedMinimum: 20, typical: 30, price: { free: true },
    tip: "Stand at opposite ends of a cracked-mirror hologram in Fractured Memories. Swap spots and watch the colors change.",
    family: "Let the kids pick a broken-mirror hologram in Fractured Memories. Step sideways together and call out the colors you see.",
    solo: "Walk slowly past Erik Werstler’s holograms of broken mirrors in Fractured Memories. Find the angle where a color vanishes.",
  },
  {
    key: "brooklyn_charm_orchard", area: "les", name: "Brooklyn Charm", category: "activity", subtype: "jewelry_design",
    lat: 40.720486, lon: -73.989083, pin: "Street pin at 145 Orchard St, LinkNYC kiosk LINK-012317",
    address: "145 Orchard St, New York, NY 10002", phone: "+1 917-230-0643",
    url: "https://brooklyncharm.com/locations/",
    sources: ["https://lowereastside.com/shopping/brooklyn-charm/", "https://www.corner.inc/place/pLZznotU8HkD",
      "https://free-hotspot.com/ny-wifi/manhattan/145-orchard-st/"],
    // The store's LES listing omits Friday. Greenpoint's custom-order rules do not establish LES availability.
    hours: charmHours + ", 2026 Dec 24-25 unknown, 2026 Dec 31 unknown, 2027 Jan 01 unknown",
    reviewed: "2026-12-23", through: "2027-01-03", admission: "unknown",
    suggestedMinimum: 35, typical: 50,
    tip: charmTip,
    solo: "Call for the full necklace price and pickup time. At 145 Orchard, pick a charm that captures your day.",
    // Dec 28 recheck of the Orchard Street branch. Friday and order timing remain unconfirmed.
    nextSeason: {
      starts: "2027-01-04", reviewed: "2026-12-28", through: "2027-01-10",
      hours: charmHours, tip: charmTip,
    },
  },
  {
    key: "ramen_ishida_ludlow", area: "les", name: "Ramen Ishida", category: "restaurant",
    lat: 40.7196475, lon: -73.9884561, pin: "122 Ludlow St, LES capture, OpenStreetMap node 5402541794",
    address: "122 Ludlow St, New York, NY 10002", phone: "+1 646-590-3276", cuisines: ["japanese"],
    url: "https://www.ramenishida.com/",
    sources: ["https://www.openstreetmap.org/node/5402541794", "https://ramen-ishida.webflow.io/",
      "https://www.restaurantji.com/ny/new-york/ishida-/"],
    // The two restaurant pages disagree about the last half hour. The capture
    // shows a midday break, and the holiday weekend has no current notice.
    hours: "Mo-Sa 12:00-16:00,17:30-21:30, Mo-Sa 16:00-17:30 unknown" +
      ", 2026 Dec 24-25 unknown, 2026 Dec 31 unknown, 2027 Jan 01-02 unknown",
    reviewed: "2026-12-26", through: "2027-01-10", admission: "walk_in",
    suggestedMinimum: 35, typical: 45,
    menu: { url: "https://www.ramenishida.com/", items: [
      { name: "New Tokyo Style Shōyu Ramen", cents: 1900 },
      { name: "Vegan Shōyu Ramen", cents: 1900 },
      { name: "Ramen Salad with Tōfu", cents: 1500 },
    ] },
    tipBudget: { perPerson: 19, alternatives: [{
      perPerson: 15, text: "Try the tofu ramen salad at 122 Ludlow with ginger dressing or sesame mayo. $15 before tax and tip.",
    }, {
      perPerson: 5, text: "For a snack at 122 Ludlow, ask if you can order the $5 chāshū rice appetizer on its own. Tax and tip extra.",
    }] },
    tip: "Compare the chicken-broth and vegan shōyu bowls at 122 Ludlow. $19 each before tax and tip. Call about the wait.",
    solo: "Try the $19 Tokyo shōyu before tax and tip. Taste the clear broth before stirring in the truffle. Call about the wait.",
  },
  {
    key: "minus_celsius_grand", area: "les", name: "Minus Celsius Ice Cream", category: "dessert",
    lat: 40.7175647, lon: -73.9915239, pin: "302 Grand St, LES capture, OpenStreetMap node 8268177131",
    address: "302 Grand St, New York, NY 10002", phone: "+1 407-797-7174",
    url: "https://www.mcusa.net/",
    // The shop lists flavors but no counter prices. Delivery prices do not establish walk-in costs.
    sources: ["https://www.mcusa.net/contact", "https://www.bobaplaces.com/new-york/new-york/minus-celsius-ice-cream",
      "https://www.openstreetmap.org/node/8268177131"],
    hours: "Su-Th 12:00-23:00; Fr-Sa 12:00-24:00", through: "2026-12-23", admission: "walk_in",
    suggestedMinimum: 20, typical: 25,
    tip: "Call for rolled ice cream prices. At 302 Grand, each pick a flavor and surprise each other with the toppings.",
    solo: "Call for the price of Matcha Madness at 302 Grand. Watch them roll green tea and Oreos, then ask for strawberries.",
  },
];
