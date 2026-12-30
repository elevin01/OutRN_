import type { GuideVenue } from "./guide.js";

// Ridge Hill's property rules apply even when a tenant stays open later.
export const RIDGE_HILL_EVENING = {
  adultsFromHour: 22,
  guardianAfter: { underAge: 17, hour: 21, source: "https://ridgehill.com/code-of-conduct/" },
};

const holidayHours = ", 2026 Dec 24-25 unknown, 2026 Dec 31 unknown, 2027 Jan 01 unknown";
const cafeBilliardsHours = "Su-Th 16:00-01:00, Fr-Sa 16:00-03:00, Mo 16:00-18:00 unknown, Sa-Su 02:00-03:00 unknown";

// Published building hours bound a possible visit. A timed class or climbing
// pass still needs a slot, so neither is represented as a walk-in or event.
export const RECREATION_GUIDE: GuideVenue[] = [
  {
    key: "pingpod_les", area: "les", name: "PingPod Lower East Side", category: "activity", subtype: "table_tennis",
    lat: 40.7162, lon: -73.99161, pin: "42 Allen St, OpenStreetMap node 2567561049",
    address: "40 & 42 Allen St, New York, NY 10002", phone: "929-484-2129",
    url: "https://pingpod.com/locations/les/",
    sources: ["https://pingpod.com/pricing/", "https://pingpod.com/faq/", "https://pingpod.com/terms-of-service/",
      "https://mapcarta.com/N2567561049"],
    // Shared tables only. The 24-hour private room is a different booking.
    hours: "Mo-Su 06:00-03:00" + holidayHours + ", 2026 Dec 26 00:00-03:00 unknown, 2027 Jan 02 00:00-03:00 unknown",
    reviewed: "2026-12-19", through: "2027-01-10", admission: "reservation", requiresAdultBooker: true,
    minimum: 30, typical: 30,
    // Dec 26 pricing check: $15/hour chain-wide floor, in half-hour blocks. LES rates vary by table and time.
    soloMinimum: 7.50,
    tip: "Book a half-hour ping-pong rally. Open Pod standard $30–48/hr per table. Register everyone. Use your phone to get in.",
    friends: "Play doubles on a shared-room table. Standard $30–48/hr for up to four. Reserve online and register everyone.",
    solo: "Practice serves for half an hour. Book an Open Pod table and check robot setup first. Paddles and balls included.",
    family: "Book a table and register everyone. Bring one supervisor over 18 per four minors. Paddles and balls included.",
  },
  {
    key: "block_golf_east_village", area: "les", name: "Block Golf East Village", category: "activity", subtype: "golf_simulator",
    lat: 40.72659, lon: -73.98874, pin: "300 East 5th St, Manhattan CB3 address geocode, p. 6",
    address: "300 E 5th St, New York, NY 10003", phone: "347-781-5085",
    url: "https://block-golf.com/locations/east-village",
    sources: ["https://block-golf.com/terms-of-service", "https://block-golf.com/locations",
      "https://www.nyc.gov/assets/manhattancb3/downloads/sla/2023/02/questionnaires/11-300-East-5th-Street-Questionnaire.pdf#page=6"],
    // A bay's starting rate cannot establish the price per player or the cost of a specific hour.
    hours: "Mo-Su 00:00-24:00" + holidayHours,
    reviewed: "2026-12-19", through: "2027-01-10", admission: "reservation", requiresAdultBooker: true,
    suggestedMinimum: 60, typical: 60, price: { unknown: true, roomHour: 35, roomHourIsMinimum: true },
    tip: "Compare swing replays with the clubs provided. Bays start at $35/hr. Reserve in the app and register every guest.",
    friends: "Take turns aiming for the pin on TrackMan. Bays from $35/hr. Check the group rate and register everyone in the app.",
    family: "Check the rules for minors before booking a simulator. Register everyone. Clubs included. Bays from $35/hr.",
  },
  {
    key: "golfzon_scarsdale", area: "yonkers", name: "GOLFZON Social Scarsdale", category: "activity", subtype: "golf_simulator",
    lat: 40.9993, lon: -73.8163, pin: "Parscape simulator location on Central Park Avenue",
    address: "691 Central Park Ave, Scarsdale, NY 10583", phone: "914-348-2020",
    url: "https://golfzonsocial.com/locations/scarsdale/",
    sources: ["https://www.parscape.com/location/simulators/golfzonsocialscarsdalescarsdalenewyork"],
    hours: "Mo,We,Su 09:00-22:00, Tu,Th 09:00-23:00, Fr-Sa 09:00-24:00" + holidayHours,
    reviewed: "2026-12-19", through: "2027-01-17", admission: "reservation_available", suggestedMinimum: 60, typical: 60,
    // Dec 25 recheck: the regular hourly bay rates cover up to six guests. Club rentals are extra.
    price: { unknown: true, roomHour: 65, roomCapacity: 6, roomHourIsMinimum: true,
      roomHourPeak: { amount: 79, fromHourByDay: [0, 16, 16, 16, 16, 16, 0] } },
    date: "Trade shots for an hour. A bay is $65 before 4pm weekdays, $79 otherwise. Check space and club fees.",
    tip: "Replay your swing on the simulator. A bay is $65–79/hr for up to six. Call ahead for space and club rental fees.",
    friends: "Split a simulator bay for closest to the pin. $79/hr evenings or weekends for up to six. Check bays. Club rental extra.",
    solo: "Compare swings on video. Bays cost $65/hr weekdays before 4pm, $79 otherwise. Check availability and club fees.",
  },
  {
    key: "pelham_manor_arcade", area: "yonkers", name: "Dave & Buster’s Pelham Manor", category: "arcade",
    lat: 40.893254, lon: -73.820826, pin: "KidsOutAndAbout Westchester, Pelham Parkway",
    address: "881 Pelham Pkwy, Pelham Manor, NY 10803", phone: "914-380-8500",
    url: "https://www.daveandbusters.com/us/en/about/locations/pelham-manor",
    sources: ["https://www.daveandbusters.com/us/en/terms-of-use/house-policies",
      "https://westchester.kidsoutandabout.com/content/dave-busters-pelham-manor",
      "https://www.opentable.com/r/dave-and-busters-pelham-manor-pelham",
      "https://www.waze.com/live-map/directions/dave-and-busters-pelham-pkwy-881-pelham-manor?to=place.w.187564441.1875513337.1955760"],
    // Use only the hours shared by the listings. The chain's guardian and curfew rules vary by location.
    hours: "Mo-Fr 11:00-24:00, Sa-Su 10:00-24:00" + holidayHours,
    reviewed: "2026-12-19", through: "2027-01-17", admission: "unknown", suggestedMinimum: 30, typical: 50,
    tip: "Try arcade hoops and racing games. Call 914-380-8500 about game card prices, guardian rules and late entry.",
    friends: "Play air hockey, then race for the tiebreaker. Call 914-380-8500 to check game card prices, ages and curfew.",
    family: "Try arcade basketball. Check 25+ guardian rules, curfew and game card prices at 914-380-8500 before leaving.",
  },
  {
    key: "encore_esports", area: "new_rochelle", name: "Encore Esports", category: "arcade",
    lat: 40.907885, lon: -73.782581, pin: "538 Main St, New Rochelle Downtown BID directory map",
    address: "538 Main St, second floor, New Rochelle, NY 10801", phone: "646-203-8087",
    url: "https://encoregaming.us/encore_contact.html",
    sources: ["https://encoregaming.us/", "https://encoregaming.us/encore_games", "https://encoregaming.us/encore_events.html",
      "https://newrochelledowntown.com/directory-new_rochelle/listing/encore-sports/"],
    // The posted Mon/Wed evening brackets and undated Saturday regional may affect open play.
    // Keep those windows and the New Year carryover uncertain.
    hours: "Mo,We 15:00-18:00, Tu,Th,Su 15:00-24:00, Fr 15:00-02:00, " +
      "Mo 18:00-24:00 unknown, We 18:00-02:00 unknown, Sa 15:00-02:00 unknown, " +
      "2026 Dec 31 unknown, 2027 Jan 01 unknown, 2027 Jan 02 00:00-02:00 unknown",
    reviewed: "2026-12-28", through: "2027-01-10", admission: "unknown", suggestedMinimum: 30, typical: 45,
    price: { min: 15, max: 15 },
    tip: "Play Mario Kart on Switch. $15 walk-in pass per player. Call about stations and age rules. Division St stairs.",
    friends: "Race a Mario Kart cup. $15 walk-in pass per player. Call about stations and age rules. Division St stairs.",
    date: "Bowl against each other in Nintendo Switch Sports. $15 each. Call about stations and age rules. Division St stairs.",
    solo: "Run Mario Kart time trials. $15 day pass. Call about stations and age rules. Division St stairs.",
    family: "Try Mario Kart on Switch. $15 each. Call about minors, guardians and available stations. Division St stairs.",
  },
  {
    key: "olibar_karaoke", area: "yonkers", name: "Saturday karaoke at Olibar", category: "bar", subtype: "karaoke",
    lat: 40.9072004, lon: -73.7846001, pin: "House The Party map marker at 583 Main St",
    address: "583 Main St, New Rochelle, NY 10801", phone: "914-813-8426",
    url: "https://www.olibarnr.com/",
    sources: ["https://www.olibarnr.com/contact-us", "https://housetheparty.com/venues/karaoke/ny/new-rochelle/olibar-peruvian-cuisine"],
    // Only the advertised karaoke window. No dated show, guaranteed entry or available mic slot.
    hours: "Sa 21:00-02:00" + holidayHours + ", 2026 Dec 26-27 unknown, 2027 Jan 02-03 unknown",
    reviewed: "2026-12-19", through: "2027-01-17", admission: "unknown", suggestedMinimum: 45, typical: 60,
    tip: "Olibar lists live music and karaoke Saturday 9pm–2am. Call 914-813-8426 to confirm the set, age rules and cover.",
    friends: "Sing a duet at this Peruvian spot on Main St. Call 914-813-8426 to check tonight’s signup, cover and age rules.",
  },
  {
    key: "homefield_bowl", area: "yonkers", name: "Homefield Bowl", category: "bowling",
    lat: 40.967079, lon: -73.869236, pin: "938 Saw Mill River Road, Yonkers. ChIJ49a9wxntwokRSzuxa0KuzFg",
    address: "938 Saw Mill River Rd, Yonkers, NY 10710", phone: "914-969-5592",
    url: "https://homefieldbowl.com/open-bowling-schedule/",
    sources: ["https://homefieldbowl.com/hours/", "https://homefieldbowl.com/reserve-a-lane/",
      "https://homefieldbowl.com/", "https://homefieldbowl.com/specials/",
      "https://opengovny.com/place/ChIJ49a9wxntwokRSzuxa0KuzFg"],
    // These are open bowling hours. The building stays open through league blocks.
    hours: "Mo 13:00-17:30,21:30-24:00; Tu 09:00-18:00,21:30-24:00; We 09:00-17:00,21:30-24:00; " +
      "Th 12:00-17:30,22:00-24:00; Fr 09:00-18:00,21:30-01:00, Sa 11:00-14:00,19:00-01:00, Su 12:45-17:30,21:15-24:00" +
      holidayHours + ", 2026 Dec 26 00:00-01:00 unknown, 2027 Jan 02 00:00-01:00 unknown",
    reviewed: "2026-12-19", through: "2027-01-17", admission: "reservation_available", minimum: 60,
    // Even the senior and league rates cost $26 for a solo hour before shoes. The cheaper
    // Saturday special requires at least two, and sources disagree on the split.
    soloMinimum: 26,
    // Keep the two-person cash example ($74.50 at peak) within the per-person cap.
    tipBudget: { perPerson: 37.25, alternatives: [{
      perPerson: 0,
      text: "Try for a spare in your first game. Call 914-969-5592 to check open lanes, rates and shoe rental.",
      solo: "With your own shoes, ask about the $26 cash rate for seniors or Homefield league members. Call 914-969-5592 to check.",
    }] },
    friends: "Four sharing an hour with shoes pay $21.25–22.50 each at regular cash rates. Call 914-969-5592 for lanes and specials.",
    date: "Regular cash rate for two is $69.50–74.50 with shoes for an hour. Ask 914-969-5592 about specials and card rates.",
    solo: "Ask about the $26 cash rate for seniors or Homefield league members. Shoes $7.75 extra. Call 914-969-5592.",
    tip: "Try a one-game rematch. Call 914-969-5592 to check the hourly lane rate, open lanes and shoe rental.",
  },
  {
    key: "corner_pocket_yonkers", area: "yonkers", name: "The Corner Pocket", category: "bar", subtype: "billiards",
    lat: 40.910771, lon: -73.883791, pin: "453 McLean Ave, Yonkers. ChIJ4RjxouvzwokRtuldkXjm0bo",
    url: "https://www.restaurantji.com/ny/yonkers/the-corner-pocket-/",
    sources: ["https://www.poolhalls.org/bar/the-corner-pocket-yonkers-ny/",
      "https://maps.roadtrippers.com/us/yonkers/entertainment/the-corner-pocket-yonkers"],
    address: "453 McLean Ave, Yonkers, NY 10705",
    hours: "Mo-Fr 11:00-04:00, Sa-Su 12:00-04:00" + holidayHours +
      ", 2026 Dec 26 00:00-04:00 unknown, 2027 Jan 02 00:00-04:00 unknown",
    through: "2027-01-10", admission: "walk_in",
    tip: "Play a race to three on McLean Ave, then switch to darts. Call 914-613-8322 for table rates, waits and door rules.",
    solo: "Ask who has the next rack at this McLean Ave pool bar. Call 914-613-8322 for the wait, cost and door rules.",
  },
  {
    key: "cafe_billiards_yonkers", area: "yonkers", name: "Cafe Billiards Club", category: "bar", subtype: "billiards",
    lat: 40.953371, lon: -73.845434, pin: "610 Tuckahoe Rd, Yonkers parcel 5.-5530-720 (EPSG:2260, 672917 E, 772886 N)",
    address: "610 Tuckahoe Rd, Yonkers, NY 10710", phone: "+1 914-779-6718",
    url: "https://www.restaurantji.com/ny/yonkers/cafe-billiards-club-/",
    sources: ["https://www.poolhalls.org/pool-hall/cafe-billiards-club-yonkers-ny/",
      "https://findbilliards.com/New-York/Cafe-Billiards-Club-67521706478/",
      "https://maps.roadtrippers.com/us/yonkers-ny/entertainment/cafe-billiards-club",
      "https://kikshots.com/places/cafe-billiards-club-in-yonkers/",
      "https://www.yonkersny.gov/DocumentCenter/View/16023/2026-Tentative-Assessment-Roll-Section-1-part-2-PDF#page=2648"],
    // Directories differ on Monday opening and weekend closing. Only use their overlap.
    // Skip the overnight stretch after Christmas and leave walk-ins and per-player rates unconfirmed.
    hours: cafeBilliardsHours + ", 2026 Dec 24-25 unknown, 2026 Dec 26 00:00-03:00 unknown",
    reviewed: "2026-12-21", through: "2026-12-30", admission: "unknown",
    tip: "Play a race to three in eight-ball. Call 914-779-6718 to check walk-ins, ages, rates and table waits.",
    friends: "Team up for doubles and rotate partners each rack. Call 914-779-6718 to check walk-ins, ages, rates and table waits.",
    date: "Take turns trying the same bank shot. Call 914-779-6718 to check walk-ins, ages, rates and table waits.",
    solo: "Try to sink five balls in a row. Call 914-779-6718 to check walk-ins, ages, rates and table waits.",
    // Dec 30 directory recheck. Use the shared regular hours after New Year’s Day.
    // The Jan 1 overnight stretch, age rules, rates and table space are unconfirmed.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-30", through: "2027-01-10",
      hours: cafeBilliardsHours + ", 2027 Jan 02 00:00-03:00 unknown",
      tip: "Play a race to three in eight-ball. Call 914-779-6718 to check walk-ins, ages, rates and table waits.",
    },
  },
  {
    key: "francey_bradys", area: "yonkers", name: "Francey Brady’s", category: "bar", subtype: "pub",
    lat: 40.93453, lon: -73.90172, pin: "72 Main St, Yonkers, on the waterfront",
    address: "72 Main St, Yonkers, NY 10701", phone: "914-226-8644",
    url: "https://www.franceybradys.com/events/",
    sources: ["https://www.franceybradys.com/location/francey-bradys/",
      "https://www.franceybradys.com/event/wednesday-karaoke/", "https://www.franceybradys.com/event/thursday-dj/",
      "https://www.franceybradys.com/event/friday-dj/", "https://www.franceybradys.com/event/saturday-dj/",
      "https://www.opentable.com/r/francey-bradys-yonkers",
      "https://www.northamericanassociation.com/yonkers/biz/francey-bradys-72-main-st/"],
    // Dec 18 check. No dated sets or holiday hours, including the overnight stretch after Christmas.
    hours: "Mo-Su 11:00-04:00, 2026 Dec 24-25 unknown, 2026 Dec 26 00:00-04:00 unknown, 2026 Dec 31 unknown",
    through: "2026-12-30", admission: "unknown", tipDays: [3, 4, 5, 6],
    tip: "Try the pub at 72 Main. Call 914-226-8644 for cover, ages and whether Wed karaoke or Thu–Sat DJs overlap your visit.",
    date: "Share a table at 72 Main. Call 914-226-8644 for cover, ages and whether Wed karaoke or Thu–Sat DJs overlap your visit.",
    // Keep the overlap with the booking page. New Year service and specific sets are unconfirmed.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-28", through: "2027-01-10",
      hours: "Su-Th 11:00-01:30, Fr-Sa 11:00-04:00, 2027 Jan 02 00:00-04:00 unknown",
      tip: "Call 914-226-8644 for cover, ages and whether the usual Wed karaoke or Thu–Sat DJs are on.",
    },
  },
  {
    key: "extreme_archery_mamaroneck", area: "white_plains", name: "Extreme Archery", category: "activity", subtype: "archery",
    lat: 40.9533604, lon: -73.7241878, pin: "801 E Boston Post Rd, WhereOrg street address for Bruno Wessel, same building",
    address: "801 E Boston Post Rd, Mamaroneck, NY 10543", phone: "+1 914-777-7500",
    url: "https://archerypro.shop/contact-us/",
    sources: ["https://lessons.com/ny/new-rochelle/archery-lessons/extreme-archery",
      "https://www.nyise.org/apps/news/article/870010?categoryId=5", "https://www.whereorg.com/bruno-wessel-inc-11820265"],
    // Shop hours only bound a possible lesson. A separate appointment is required.
    hours: "Mo,We 12:45-19:00, Tu,Th-Fr 11:00-19:00, Sa 11:00-17:00" + holidayHours,
    reviewed: "2026-12-26", through: "2027-01-10", admission: "reservation", minimum: 30, typical: 30,
    price: { min: 45 },
    tip: "Call 914-777-7500 to book a 30-minute indoor archery lesson. Confirm the listed $45 rate with equipment before leaving.",
    friends: "Ask 914-777-7500 about back-to-back lessons on the indoor range. Confirm equipment and rates before heading out.",
  },
  {
    key: "gotham_archery_manhattan", area: "les", name: "Gotham Archery Manhattan", category: "activity", subtype: "archery",
    lat: 40.717740, lon: -73.991503, pin: "73 Allen St, 2nd floor, Manhattan. Yelp vljhgudoOZ4zjG2dlexiAA",
    url: "https://www.got-archery.com/nyc-archery-and-rentals/intro-archery-classes-in-new-york-city/",
    sources: ["https://www.got-archery.com/contact-us/", "https://www.got-archery.com/first-visit/"],
    // Regular schedule rechecked Dec 19. Do not infer holiday opening or a class slot.
    address: "73 Allen St, 2nd floor, New York, NY", phone: "+12127750010",
    hours: "Tu-Fr 13:00-21:00; Sa-Su 12:00-20:00; 2026 Dec 24-31 unknown; 2027 Jan 01 unknown",
    through: "2027-01-17", admission: "reservation", minAge: 10, leadMinutes: 15,
    price: { min: 45 }, minimum: 60, typical: 60, requiresAdultCompanion: true,
    tip: "Reserve a one-hour intro class before leaving. Arrive 15 min early. Ages 10+, with a parent or guardian present under 18.",
  },
  {
    key: "rock_club_new_rochelle", area: "bronxville", name: "The Rock Club", category: "activity", subtype: "bouldering",
    lat: 40.917669, lon: -73.776573, pin: "130 Rhodes St, New Rochelle. Yelp pWB-wgRXLVev0M6jhBYN9w",
    url: "https://pinebrookfitness.com/the-rock-club/first-visit/",
    sources: ["https://pinebrookfitness.com/the-rock-club/",
      "https://myemail.constantcontact.com/Happy-Holidays.html?aid=NxEP2LG8__M&soid=1102759616566"],
    // Dec 24 weather closure supersedes the gym's earlier holiday newsletter for that date only.
    address: "130 Rhodes St, New Rochelle, NY", phone: "+19146337625",
    hours: "Mo-Fr 09:30-22:00; Sa-Su 09:30-20:00; 2026 Dec 24-25 off; 2026 Dec 31 09:30-17:00; 2027 Jan 01 14:00-20:00",
    through: "2027-01-17", admission: "walk_in", minAge: 14, price: { min: 22, max: 28, rangeIncludesRental: true },
    date: "Start on the short walls after an intro. Sign waivers first. Each pays $22 or $28 with shoe rental. Ages 14+ unguided.",
    tip: "Try the short walls after a desk intro. Sign the waiver. Ages 14+ unguided. Each pays $22 or $28 with shoe rental.",
  },
  {
    key: "hapik_yonkers", area: "yonkers", name: "HAPIK Ridge Hill", category: "activity", subtype: "climbing",
    ...RIDGE_HILL_EVENING,
    lat: 40.961833, lon: -73.856074, pin: "51 Market St, Yonkers. Yelp 4FXGePWYJJCkbwSPSD9m4g",
    url: "https://hapik.us/your-center/ridge-hill-yonkers-ny", phone: "315-690-3602",
    sources: ["https://hapik.us/climbing-passes", "https://hapik.us/products?center=ridge-hill-yonkers-ny"],
    // Both schedules agree on weekends. No dated weekday vacation calendar or verified holiday slots.
    hours: "Mo-Th 14:00-20:00; Fr 14:00-22:00; Sa 10:00-22:00; Su 10:00-20:00; " +
      "2026 Dec 24-25 unknown; 2026 Dec 28-31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-19", through: "2027-01-17", admission: "ticket",
    price: { min: 23.90, max: 29.90 }, minimum: 110, typical: 110,
    family: "Starter $29.90. Book a 110-min slot. Waivers, closed-toe shoes, 35–275 lb. Nonclimbing guardians supervise for free.",
    tip: "Adult $23.90, Starter $29.90. Check 110-min slots every 20 min. Waivers, closed-toe shoes, 35–275 lb. Supervise kids.",
  },
  {
    key: "hard_luck_white_plains", area: "white_plains", name: "Hard Luck Pool Hall", category: "bar", subtype: "billiards",
    lat: 41.029735, lon: -73.763529, pin: "197 E Post Rd, White Plains. Yelp pSp6AEBy6XU2r2VhrhW9tw",
    address: "197 E Post Rd, White Plains, NY 10601", phone: "+1 914-607-2200",
    url: "https://www.hardluckpool.com/pool-tables",
    sources: ["https://www.hardluckpool.com/", "https://www.hardluckpool.com/about", "https://www.hardluckpool.com/contact"],
    // Dec 29: the operator confirms regular Thursday hours for New Year's Eve.
    // Jan 1's separate session and its overnight hours are still unposted.
    hours: "Mo-Th 15:00-01:00, Fr-Sa 12:00-02:00, Su 12:00-01:00" +
      ", 2026 Dec 24-25 unknown, 2026 Dec 26 00:00-02:00 unknown, 2026 Dec 31 00:00-15:00 unknown" +
      ", 2027 Jan 01 unknown, 2027 Jan 02 00:00-02:00 unknown, 2026 Dec 31 15:00-25:00",
    through: "2027-01-10", admission: "unknown",
    date: "Play best of three and try a bank shot on the same nine-foot table. Call 914-607-2200 for rates, ages and the wait.",
    friends: "Take turns calling shots on a nine-foot table. Call 914-607-2200 for rates, age rules and the wait.",
    tip: "Play best of three on one of twelve nine-foot pool tables. Call 914-607-2200 to check rates, age rules and the wait.",
    solo: "Try to clear a nine-foot table in 15 shots. Call 914-607-2200 to check rates, age rules and the wait.",
  },
];
