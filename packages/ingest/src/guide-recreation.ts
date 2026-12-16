import type { GuideVenue } from "./guide.js";

// Published building hours bound a possible visit. A timed class or climbing
// pass still needs a slot, so neither is represented as a walk-in or event.
export const RECREATION_GUIDE: GuideVenue[] = [
  {
    key: "gotham_archery_manhattan", area: "les", name: "Gotham Archery Manhattan", category: "activity", subtype: "archery",
    lat: 40.717740, lon: -73.991503, pin: "73 Allen St, 2nd floor, Manhattan. Yelp vljhgudoOZ4zjG2dlexiAA",
    url: "https://www.got-archery.com/nyc-archery-and-rentals/intro-archery-classes-in-new-york-city/",
    sources: ["https://www.got-archery.com/contact-us/", "https://www.got-archery.com/first-visit/"],
    hours: "Tu-Fr 13:00-21:00; Sa-Su 12:00-20:00",
    through: "2026-12-23", admission: "reservation", minAge: 10, leadMinutes: 15,
    price: { min: 45 }, minimum: 60, typical: 60,
    tip: "Reserve a one-hour intro class before leaving. Arrive 15 min early. Ages 10+, with a parent or guardian present under 18.",
  },
  {
    key: "rock_club_new_rochelle", area: "bronxville", name: "The Rock Club", category: "activity", subtype: "bouldering",
    lat: 40.917669, lon: -73.776573, pin: "130 Rhodes St, New Rochelle. Yelp pWB-wgRXLVev0M6jhBYN9w",
    url: "https://pinebrookfitness.com/the-rock-club/first-visit/",
    sources: ["https://pinebrookfitness.com/the-rock-club/"],
    hours: "Mo-Fr 09:30-22:00; Sa-Su 09:30-20:00",
    through: "2026-12-23", admission: "walk_in", minAge: 14, price: { min: 22 },
    tip: "Try the short bouldering walls after a quick intro at the desk. Ages 14+ unguided. Sign the waiver first. Shoe rental is $6.",
  },
  {
    key: "hapik_yonkers", area: "yonkers", name: "HAPIK Ridge Hill", category: "activity", subtype: "climbing",
    lat: 40.961833, lon: -73.856074, pin: "51 Market St, Yonkers. Yelp 4FXGePWYJJCkbwSPSD9m4g",
    url: "https://hapik.us/your-center/ridge-hill-yonkers-ny",
    sources: ["https://hapik.us/climbing-passes", "https://mininavigators.com/listing/hapik-yonkers/"],
    hours: "Mo-Th 14:00-20:00; Fr 14:00-22:00; Sa 10:00-22:00; Su 10:00-20:00",
    through: "2026-12-23", admission: "ticket", price: { min: 29.90 }, minimum: 110, typical: 110,
    tip: "Book a 110-minute climb. Climbers must weigh 35–275 lb. Kids need adult supervision. Non-climbing guardians enter free.",
  },
  {
    key: "hard_luck_white_plains", area: "white_plains", name: "Hard Luck Pool Hall", category: "bar", subtype: "billiards",
    lat: 41.029735, lon: -73.763529, pin: "197 E Post Rd, White Plains. Yelp pSp6AEBy6XU2r2VhrhW9tw",
    url: "https://www.hardluckpool.com/pool-tables",
    sources: ["https://www.hardluckpool.com/"],
    hours: "Mo-Th 15:00-01:00; Fr-Sa 12:00-02:00; Su 12:00-01:00",
    through: "2026-12-23", admission: "unknown",
    tip: "Play best of three on one of twelve nine-foot pool tables. Call 914-607-2200 to check rates, age rules and the wait.",
    solo: "Try to clear a nine-foot table in 15 shots. Call 914-607-2200 to check rates, age rules and the wait.",
  },
];
