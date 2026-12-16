import type { GuideVenue } from "./guide.js";

// Short visits from Essex Market. The times are planning estimates.
// Admission covers the exhibition, never the optional recording or photo strips.
export const ESSEX: GuideVenue[] = [
  {
    key: "autophoto_orchard", area: "les", name: "Autophoto", category: "gallery",
    lat: 40.7195, lon: -73.9897, pin: "Booth Beacon, 121 Orchard St",
    url: "https://www.autophoto.org/on-the-record",
    sources: ["https://www.autophoto.org/newyork", "https://boothbeacon.org/booth/autophoto-new-york-usa"],
    hours: "Tu-Su 12:00-22:00", through: "2026-12-23", admission: "walk_in",
    suggestedMinimum: 20, typical: 30, price: { free: true },
    tipBudget: { perPerson: 20, alternatives: [{
      perPerson: 0, text: "Browse the free show at 121 Orchard. Pick an album cover for each other, then listen to vintage recorded letters.",
      solo: "Listen to vintage voice letters at 121 Orchard. Find a musician’s photo strip you’d use as an album cover. Free entry.",
    }] },
    tip: "See musicians’ photo strips for free at 121 Orchard. For $20, record a two-minute duet on vinyl in a 1950s booth.",
    solo: "Browse album art for free at 121 Orchard. Record a two-minute letter to your future self on vinyl for $20.",
  },
  {
    key: "holographic_studios", area: "les", name: "Holographic Studios NYC", category: "gallery",
    lat: 40.7226517, lon: -73.9846926, pin: "172 E 2nd St, LES capture, OpenStreetMap node 13527284801",
    url: "https://www.holostudios.nyc/visit",
    sources: ["https://www.holostudios.nyc/event-details/opening-reception-fractured-memories",
      "https://www.artrabbit.com/events/fractured-memories?__cc=1", "https://www.openstreetmap.org/node/13527284801"],
    // Intersect the exhibition's public hours with the gallery's hours.
    hours: "Tu 13:00-18:00; We-Th 12:00-18:00; Fr 13:00-18:00; Sa 12:00-18:00",
    through: "2026-12-23", admission: "walk_in", suggestedMinimum: 20, typical: 30, price: { free: true },
    tip: "Stand at opposite ends of a cracked-mirror hologram in Fractured Memories. Swap spots and watch the colors change.",
    solo: "Walk slowly past Erik Werstler’s holograms of broken mirrors in Fractured Memories. Find the angle where a color vanishes.",
  },
  {
    key: "brooklyn_charm_orchard", area: "les", name: "Brooklyn Charm", category: "activity", subtype: "jewelry_design",
    lat: 40.720486, lon: -73.989083, pin: "Street pin at 145 Orchard St, LinkNYC kiosk LINK-012317",
    url: "https://brooklyncharm.com/locations/",
    sources: ["https://lowereastside.com/shopping/brooklyn-charm/", "https://www.corner.inc/place/pLZznotU8HkD",
      "https://free-hotspot.com/ny-wifi/manhattan/145-orchard-st/"],
    // The LES shop omits Friday. Quote component estimates, never a full piece at one charm's price.
    hours: "Mo-Th 12:00-19:00; Sa-Su 11:00-18:30", through: "2026-12-23", admission: "walk_in",
    suggestedMinimum: 35, typical: 50,
    tip: "Design a bracelet at 145 Orchard. Pick a charm for each other. About $4–10 per charm plus the chain. Ask about pickup first.",
    solo: "Build a necklace around a tiny souvenir of your day at 145 Orchard. Charms run about $4–10 plus chain. Check pickup time.",
  },
  {
    key: "ramen_ishida_ludlow", area: "les", name: "Ramen Ishida", category: "restaurant",
    lat: 40.7196475, lon: -73.9884561, pin: "122 Ludlow St, LES capture, OpenStreetMap node 5402541794",
    url: "https://www.ramenishida.com/",
    sources: ["https://www.openstreetmap.org/node/5402541794", "https://besteatsnyc.com/best-ramen-nyc/"],
    // Retain the midday break listed in the area capture. The menu prices are per bowl, before tax and tip.
    hours: "Mo-Sa 12:00-16:00,17:30-22:00", through: "2026-12-23", admission: "walk_in",
    suggestedMinimum: 35, typical: 45,
    tipBudget: { perPerson: 19, alternatives: [{
      perPerson: 15, text: "Try the tofu ramen salad at 122 Ludlow with ginger dressing or sesame mayo. $15 before tax and tip.",
    }, {
      perPerson: 5, text: "For a snack at 122 Ludlow, ask if you can order the $5 chāshū rice appetizer on its own. Tax and tip extra.",
    }] },
    tip: "Compare Tokyo shōyu with the yuzu shio at 122 Ludlow. $19 each before tax and tip. The tiny counter suits pairs.",
    solo: "Ask for one counter seat at 122 Ludlow. Try the $19 Tokyo shōyu. Taste the clear broth before stirring in the truffle.",
  },
  {
    key: "minus_celsius_grand", area: "les", name: "Minus Celsius Ice Cream", category: "dessert",
    lat: 40.7175647, lon: -73.9915239, pin: "302 Grand St, LES capture, OpenStreetMap node 8268177131",
    url: "https://www.mcusa.net/",
    sources: ["https://www.bobaplaces.com/new-york/new-york/minus-celsius-ice-cream",
      "https://minus-celsius-ice-cream.hub.biz/app/online-menu", "https://www.openstreetmap.org/node/8268177131"],
    hours: "Su-Th 12:00-23:00; Fr-Sa 12:00-24:00", through: "2026-12-23", admission: "walk_in",
    suggestedMinimum: 20, typical: 25,
    tip: "Give each other a flavor and pick the toppings in secret. Watch them roll the ice cream at 302 Grand. About $7 each.",
    solo: "At 302 Grand, watch them roll matcha and Oreos into Matcha Madness. Add strawberries. About $7 with unlimited toppings.",
  },
];
