import type { GuideVenue } from "./guide.js";

const life4CutsTip = "Act out a four-frame silent movie. These are H Mart’s store hours. Call to check if the booth works and ask the price.";

export const WESTCHESTER: GuideVenue[] = [
  {
    key: "lenoir_preserve", area: "yonkers", name: "Lenoir Preserve", category: "park",
    lat: 40.9755654, lon: -73.8836146, pin: "Westchester Lenoir Preserve, OpenStreetMap way 486579395",
    url: "https://aqueduct.org/venue/lenoir-preserve/",
    sources: [
      "https://www.hras.org/garden",
      "https://www.markaroundtheworld.com/post/lenoir-nature-preserve-guide-what-to-see-and-do-at-yonkers-historic-westchester-park",
      "https://www.openstreetmap.org/way/486579395",
    ],
    // Self-guided grounds only. No Nature Center access or winter wildlife sightings assumed.
    reviewed: "2026-12-20", through: "2027-01-10", hours: "Mo-Su sunrise-sunset",
    admission: "walk_in", price: { free: true }, suggestedMinimum: 25, typical: 45,
    tip: "Start at 19 Dudley St. Follow the woodland trails toward the butterfly garden and retrace your steps before sunset.",
    solo: "From 19 Dudley St, walk the woodland trails and look for a view of the Hudson through the trees. Return by sunset.",
    family: "At 19 Dudley St, take the trail toward the butterfly garden. See who can spot an evergreen first.",
    date: "Walk from 19 Dudley St toward the butterfly garden. Pick a favorite tree each on the way back before sunset.",
  },
  {
    key: "bryant_mamaroneck_park", area: "white_plains", name: "Bryant-Mamaroneck Park", category: "park",
    lat: 41.0197282, lon: -73.7556949, pin: "White Plains capture, OpenStreetMap way 297468266",
    url: "https://www.cityofwhiteplains.com/facilities/facility/details/BryantMamaroneck-Park-44",
    sources: [
      "https://www.cityofwhiteplains.com/DocumentCenter/View/5905/Recreation-Leisure-and-Play-at-Home---7120-2?bidId=#page=3",
      "https://www.openstreetmap.org/way/297468266",
    ],
    // The city describes a rugged, half-mile StoryWalk loop. No specific book or parking rate assumed.
    reviewed: "2026-12-20", through: "2027-01-10", hours: "Mo-Su sunrise-sunset",
    admission: "walk_in", price: { free: true }, suggestedMinimum: 25, typical: 35,
    tip: "Enter on Mamaroneck Ave. Hike the rugged half-mile loop trail together. Skip it if the ground is icy.",
    family: "Hike the rugged half-mile loop from Mamaroneck Ave. Take turns reading if a StoryWalk is up. Skip it if icy.",
    solo: "Enter on Mamaroneck Ave and follow the rugged half-mile loop trail. Watch your footing and skip it if icy.",
  },
  {
    key: "ridge_hill_park_plaza", area: "yonkers", name: "Park Plaza at Ridge Hill", category: "park",
    lat: 40.9662, lon: -73.85694, pin: "Park Plaza near LEGOLAND, OpenStreetMap way 1350298668",
    url: "https://ridgehill.com/amenities/park-plaza/",
    sources: ["https://mapcarta.com/W1350298668", "https://ridgehill.com/about/directions-parking/",
      "https://ridgehill.com/code-of-conduct/"],
    // The center lists the turf and its hours, but no admission price or holiday exceptions.
    hours: "dawn-dusk; 2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    through: "2027-01-10", admission: "unknown", suggestedMinimum: 15, typical: 25,
    tip: "Walk a lap under the trees by LEGOLAND, then share a table beside the turf. Garage parking is $5 for 31 min to 3 hr.",
    solo: "Take a reading break at a café table under the trees near LEGOLAND. Garage parking is $5 for 31 min to 3 hr.",
    family: "Find the turf near LEGOLAND. Take turns leading a game of I Spy under the trees. Garage parking is $5 for 31 min to 3 hr.",
  },
  {
    key: "battle_of_white_plains_park", area: "white_plains", name: "Battle of White Plains Park", category: "park",
    lat: 41.0300814, lon: -73.7798671, pin: "White Plains capture, OpenStreetMap way 651415881 at Battle and Whitney",
    url: "https://cityofwhiteplains.com/Facilities/Facility/Details/Battle-of-White-Plains-Park-33?mobile=ON",
    sources: [
      "https://mommypoppins.com/westchester-kids/museums/revolutionary-war-history-families-westchester-hudson-valley",
      "https://www.openstreetmap.org/way/651415881",
    ],
    // City hours follow local dawn and dusk. The family guide confirms free admission.
    hours: "dawn-dusk", through: "2027-01-10", admission: "walk_in", price: { free: true },
    suggestedMinimum: 15, typical: 30,
    tip: "Read the history signs at Battle and Whitney. From the hill, see who can spot downtown first. No restroom or parking lot.",
    solo: "Read the battle signs, then photograph the skyline from the hill at Battle and Whitney. No parking lot.",
    family: "Find the history signs, then try the log climber (ages 2–5) or climbing net (5–12) at the playground. No restroom or lot.",
  },
  {
    key: "life4cuts_yonkers", area: "yonkers", name: "Life4Cuts at H Mart Yonkers",
    category: "activity", subtype: "photo_booth",
    lat: 40.9596789, lon: -73.8430018, pin: "Life4Cuts directions to H Mart, 1789 Central Park Ave, Yonkers",
    url: "https://life4cutsusa.com/",
    sources: ["https://www.hmart.jp/yonkers", "https://boothbeacon.org/booth/life4cuts-yonkers-h-mart-yonkers"],
    address: "1789 Central Park Ave, Yonkers, NY 10710", phone: "+1 914-500-6550",
    // H Mart publishes store hours only. Confirm the walk-up machine is in service before heading over.
    hours: "Mo-Su 08:00-22:00; 2026 Dec 24-25 unknown", reviewed: "2026-12-21", through: "2026-12-30",
    admission: "unknown", suggestedMinimum: 10, typical: 15,
    tip: life4CutsTip,
    solo: "Shoot four poses like a flipbook. These are H Mart’s store hours. Call to check if the booth works and ask the price.",
    // Life4Cuts still lists this booth. H Mart supplies regular store hours only, so skip the unverified New Year dates.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-27", through: "2027-01-10", hours: "Mo-Su 08:00-22:00",
      tip: life4CutsTip,
    },
  },
  {
    key: "lego_westchester", area: "white_plains", name: "LEGO Store at The Westchester",
    category: "activity", subtype: "build_a_minifigure",
    lat: 41.031501, lon: -73.758582, pin: "Mall pin, 125 Westchester Ave, White Plains. Level 3, unit 3220.",
    url: "https://www.lego.com/en-us/stores/store/the-westchester",
    sources: ["https://www.simon.com/mall/the-westchester/stores/lego-store",
      "https://www.simon.com/mall/the-westchester/hours"],
    // LEGO lists 11 a.m. Sundays, but Simon lists noon for both the store and mall.
    // Both publish the 11 a.m. holiday opening on Dec 27.
    hours: "Mo-Th 10:00-20:00; Fr-Sa 10:00-21:00; Su 12:00-18:00, Su 11:00-12:00 unknown; " +
      "2026 Dec 15-18 10:00-21:00; 2026 Dec 19 09:00-21:00; 2026 Dec 20 10:00-19:00; " +
      "2026 Dec 21-23 09:00-21:00; 2026 Dec 24 08:00-18:00; 2026 Dec 25 off; " +
      "2026 Dec 27 11:00-18:00; 2026 Dec 31 10:00-18:00; 2027 Jan 01 11:00-18:00",
    reviewed: "2026-12-24", through: "2027-01-10", admission: "walk_in", suggestedMinimum: 15, typical: 25,
    tip: "Build LEGO versions of each other at the minifigure tower. Reveal them together. Level 3, unit 3220. Ask for current prices.",
    solo: "Build a LEGO version of yourself at the minifigure tower. Start with the hair. Level 3, unit 3220. Ask for current prices.",
  },
  {
    key: "new_kawaii_irvington", area: "white_plains", name: "New Kawaii",
    category: "activity", subtype: "board_games",
    lat: 41.041908, lon: -73.872798, pin: "1 Bridge St, Suite 105 opposite the train tracks, Irvington",
    address: "1 Bridge St, Suite 105, Irvington, NY 10533", phone: "914-279-0001",
    url: "https://newkawaii.com/pages/board-game-cafe",
    sources: ["https://newkawaii.com/pages/visit-new-kawaii", "https://newkawaii.com/products/game-library-access",
      "https://www.libib.com/u/newkawaii", "https://newkawaii.com/"],
    // Play ends 30 minutes before closing. Tournaments can limit tables even during library hours.
    // The venue's Dec 24 notice confirms both holiday pairs are closed.
    hours: "Mo,We-Th 14:00-21:00; Tu 14:00-17:30; Fr 14:00-22:00; Sa 11:00-18:30; Su 11:00-17:30; " +
      "2026 Dec 24-25 off; 2026 Dec 31 off; 2027 Jan 01 off",
    reviewed: "2026-12-20", through: "2027-01-17", admission: "unknown",
    price: { min: 10, max: 10 }, suggestedMinimum: 35, typical: 60,
    tip: "Pick a co-op game from 150+ titles. $10 each with tax. Call 914-279-0001 for table space, especially for 7+ players.",
    solo: "Ask for a solo game at the library in Suite 105 across from the tracks. $10 with tax. Call 914-279-0001 for a seat.",
    date: "Pick a two-player game and swap sides for a rematch. $10 each with tax. Call 914-279-0001 to check for a table.",
    friends: "Try a social deduction game and catch a bluff. $10 each with tax. Call 914-279-0001 for a table, especially for 7+.",
    family: "Ask for a dexterity game the youngest can play. $10 each with tax. Call 914-279-0001 to check for a table.",
  },
  {
    key: "white_plains_golfcave", area: "white_plains", name: "GolfCave White Plains",
    category: "activity", subtype: "golf_simulator",
    lat: 41.03824, lon: -73.80695, pin: "93 Knollwood Road, White Plains",
    address: "93 Knollwood Road, White Plains, NY 10607", phone: "+1 914-546-2283",
    url: "https://www.golfcave.com/locations/white-plains",
    sources: ["https://www.golfcave.com/driving-range-and-golf-course-play", "https://www.golfcave.com/house-rules", "https://www.golfcave.com/blog/trackman-games",
      "https://maps.roadtrippers.com/us/white-plains-ny/sports/golfcave-white-plains-ny--0"],
    // Staffed hours only. No posted Christmas schedule. The FAQ requests an adult for under-18s.
    hours: "Mo-Su 09:00-21:15, 2026 Dec 24-25 unknown", reviewed: "2026-12-21", through: "2026-12-30",
    admission: "reservation", minimum: 60, typical: 60,
    // The location lists the standard guest hour at $75, and the FAQ caps a shared Cave at six.
    price: { unknown: true, roomHour: 75, roomCapacity: 6 },
    tip: "Play Capture the Flag in a private bay. Confirm the hourly room rate. GolfCave asks anyone under 18 to bring an adult.",
    date: "Book an hour for two. Steal each other’s flags in Capture the Flag. GolfCave asks anyone under 18 to bring an adult.",
    family: "Take turns aiming at the nearest green in Capture the Flag. GolfCave asks anyone under 18 to bring an adult.",
    solo: "Book an hour of Closest to the Pin. Ask to borrow clubs. GolfCave asks anyone under 18 to bring an adult.",
    // Dec 27 recheck. Regular staffed hours resume in the guide after the unverified New Year dates.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-27", through: "2027-01-10", hours: "Mo-Su 09:00-21:15",
      price: { unknown: true, roomHour: 75, roomCapacity: 6, roomHourIsMinimum: true },
      tip: "Reserve a private bay for Capture the Flag. Confirm the hourly rate. GolfCave asks anyone under 18 to bring an adult.",
    },
  },
  {
    key: "westchester_table_tennis", area: "white_plains", name: "Westchester Table Tennis Center",
    category: "activity", subtype: "table_tennis",
    lat: 41.130906, lon: -73.788428, pin: "175 Tompkins Ave, Pleasantville. Enter on Vermilyea St.",
    address: "175 Tompkins Ave, Pleasantville, NY 10570", phone: "+1-914-741-0738",
    url: "https://www.westchestertabletennis.com/membership.asp",
    sources: ["https://www.westchestertabletennis.com/", "https://www.westchestertabletennis.com/directions.asp",
      "https://www.westchestertabletennis.com/club-news.asp", "https://www.westchestertabletennis.com/upcoming.asp",
      "https://www.westchestertabletennis.com/events.asp?id=216",
      "https://maps.roadtrippers.com/us/pleasantville-ny/sports/westchester-table-tennis-center"],
    // Dec 25 recheck. Skip unconfirmed Christmas Eve and the holiday clinic hours.
    // New Year's Eve has its own party, and day-pass prices change on Jan 1.
    hours: "Mo-Su 10:00-22:00; 2026 Dec 24 unknown; 2026 Dec 25 18:00-22:00; " +
      "2026 Dec 27-28 18:00-22:00, 2026 Dec 29-30 10:00-15:00 unknown",
    through: "2026-12-30", admission: "walk_in",
    price: { min: 15, max: 15, youthRate: { under: 20, amount: 12 } }, suggestedMinimum: 30, typical: 60,
    tip: "Play a best-of-five at this 30-table club. Enter on Vermilyea St. $15 adults, $12 under 20. Paddles and balls included.",
    solo: "Call 914-741-0738 to check for a practice partner before going. $15 adults, $12 under 20. Borrow a paddle for free.",
    // The club opens at 10 and publishes day-pass rates through Dec 31. Check open play before
    // the separate 8 pm party, whose start bounds the daytime plan without stating a club close.
    nextSeason: {
      reviewed: "2026-12-29", starts: "2026-12-31", through: "2026-12-31",
      hours: "2026 Dec 31 10:00-20:00, 2026 Dec 31 20:00-24:00 unknown", admission: "unknown",
      tip: "Try a best-of-five. Day passes $15 adults, $12 under 20. Call 914-741-0738 about open play before the 8pm party.",
      solo: "Practice your serve. Day pass $12 under 20, $15 adults. Call 914-741-0738 about open play before the 8pm party.",
      // Jan 1 has a separate holiday drop-in. Review again before the next tournament cycle.
      nextSeason: {
        reviewed: "2026-12-27", starts: "2027-01-02", through: "2027-01-10", hours: "Mo-Su 10:00-22:00", admission: "walk_in",
        price: { min: 20, max: 20, youthRate: { under: 20, amount: 15 } },
        tip: "Play best-of-five. Vermilyea St entrance. $20 adults, $15 under 20 at desk. Paddles and balls included. Check table space.",
        solo: "Call 914-741-0738 to check for a table and practice partner. $20 adults, $15 under 20 at the desk. Borrow a paddle for free.",
      },
    },
  },
];
