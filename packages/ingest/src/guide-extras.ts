import type { GuideVenue } from "./guide.js";

const LEGOLAND_WORKSHOP_TIP =
  "Build a LEGO gingerbread house at the included Holiday Workshop. Adults need a child. Last entry 90 min before close.";
const LEGOLAND_RACE_TIP =
  "Build a LEGO race car and try the test track. Bring a child and an adult. Check timed ticket prices and availability.";
const SWEET_PICKLE_HOURS = "Mo-Sa 10:00-21:00; Su 10:00-20:00";
const SWEET_PICKLE_TIP =
  "At 47 Orchard, find a used book with a great first line. Book or record donations for pickles are Tue–Wed only.";
const PIER_57_APPROACH = "Use the south gate by City Winery. The roof entrance faces Little Island.";

export const EXTRA_GUIDE: GuideVenue[] = [
  {
    key: "yonkers_past_present", area: "yonkers", name: "Yonkers Past & Present mural",
    category: "viewpoint", subtype: "public_art",
    lat: 40.9347, lon: -73.8999, pin: "35 Main St at Warburton Ave, Yonkers. RentHop address coordinates",
    url: "https://www.yonkersny.gov/m/newsflash/Home/Detail/2069",
    sources: ["https://www.renthop.com/building/35-main-street-yonkers-ny-10701"],
    // Exterior art seen from the sidewalk. No access to the building or evening lighting assumed.
    hours: null, through: "2027-01-10", admission: "walk_in", price: { free: true },
    solo: "At 35 Main St, find DMX in Richard Haas’s mural. Look for the painted Philipse Manor Hall near the real one.",
    family: "From the sidewalk at 35 Main St, take turns spotting City Hall, a garden and a rapper on the painted wall.",
    tip: "Find DMX and Untermyer Gardens on the wall at 35 Main St. Each pick a Yonkers landmark you’d add.",
  },
  {
    key: "esplanade_yonkers", area: "yonkers", name: "Esplanade Park", category: "park",
    lat: 40.9345677, lon: -73.9035339, pin: "100 Main St, Yonkers. Scenic Hudson directions",
    url: "https://www.scenichudson.org/explore-the-valley/scenic-hudson-parks/esplanade-park/",
    sources: ["https://ecode360.com/15090302", "https://www.travellens.co/free-things-to-do-in-yonkers-ny/",
      "https://www.hudsonriver.com/hhrt/find-your-path/city-of-yonkers-waterfront-esplanade-park/"],
    // Public riverside walk only. Lighting is unverified under Yonkers §100-17.
    hours: "Mo-Su 08:00-sunset; sunset-22:00 unknown", through: "2027-01-10", admission: "walk_in",
    price: { free: true }, suggestedMinimum: 15, typical: 25,
    solo: "Walk the 1,000-foot path from 100 Main St. Frame the Municipal Pier against the Palisades across the Hudson.",
    family: "Start at 100 Main St. Hunt for sculptures along the river and copy their shapes with your arms.",
    tip: "Follow the 1,000-foot walking path from 100 Main St. Head back toward the pier with the Hudson on your other side.",
  },
  {
    key: "van_der_donck", area: "yonkers", name: "Van der Donck Park", category: "park",
    lat: 40.9353765, lon: -73.901247, pin: "USGS Larkin Plaza, feature 2063148",
    url: "https://www.scenichudson.org/explore-the-valley/scenic-hudson-parks/van-der-donck-park-at-larkin-plaza/",
    sources: [
      "https://www.groundworkhv.org/wp-content/uploads/2020/08/Daylighting-Curriculum-Gr-3-8-compressed.pdf#page=4",
      "https://www.yonkersny.gov/1108/Parks",
      "https://ecode360.com/15090302",
      "https://www.thenineonefour.com/p/yonkers-used-to-park-cars-on-top-of-a-river",
      "https://www.anyplaceamerica.com/directory/ny/westchester-county-36119/parks/larkin-plaza-2063148/",
    ],
    // Yonkers §100-17 permits an evening stay only in lighted parks. Lighting here is unconfirmed.
    hours: "Mo-Su 08:00-sunset; sunset-22:00 unknown", through: "2027-01-10", admission: "walk_in",
    price: { free: true }, suggestedMinimum: 15, typical: 25,
    solo: "Start across from Yonkers station at the eel mosaic. Follow the uncovered Saw Mill River toward Mill Street.",
    family: "Find the eel mosaic together. Look at the river displays and see who can spot where the water goes under the street.",
    tip: "Find the eel mosaic at Larkin Plaza, then follow the river to the tidal pool. This stretch used to be under pavement.",
  },
  {
    key: "philipse_manor_hall", area: "yonkers", name: "Philipse Manor Hall", category: "museum",
    lat: 40.93556, lon: -73.89972, pin: "29 Warburton Avenue, 40°56′08″N 73°53′59″W",
    url: "https://www.philipsemanorhall.com/plan-your-visit",
    sources: ["https://www.philipsemanorhall.com/programs-and-events/exhibit-molded-by-revolution"],
    hours: "We-Su 10:00-17:00; 2026 Dec 24-25 off; 2026 Dec 31 off; 2027 Jan 01 off",
    through: "2027-01-10", admission: "ticket", minimum: 30, typical: 45, price: { min: 6, max: 6 },
    tip: "See over 20 medallions in Molded by Revolution. Pick the one you’d mint. $6 adults, $3 students with ID and ages 62+.",
  },
  {
    key: "seward_park", area: "les", name: "Seward Park", category: "park",
    lat: 40.7148304, lon: -73.9891502, pin: "LES capture, OpenStreetMap way 108235836",
    url: "https://www.nycgovparks.org/parks/seward-park",
    sources: [
      "https://www.sewardparkconservancy.org/present", "https://www.nypl.org/locations/seward-park",
      "https://www.loc8nearme.com/new-york/new-york/seward-park/6782252/",
      "https://freestuffnyc.com/place/f-seward-park-manhattan", "https://www.openstreetmap.org/way/108235836",
    ],
    // Take the later of the two reported opening times. The library is only a landmark.
    hours: "Mo-Su 07:00-22:00", reviewed: "2026-12-20", through: "2027-01-10",
    admission: "walk_in", price: { free: true },
    solo: "Start outside the East Broadway library and take a lap of Seward Park. Spot Togo the sled dog in the garden circle.",
    family: "Take a lap from the library on East Broadway. Find Togo the sled dog in the garden and see who spots his shiny ears.",
    tip: "Start outside the East Broadway library. Find Togo the sled dog in the garden circle, then loop back past the playground.",
  },
  {
    key: "hudson_river_pier_26", area: "les", name: "Pier 26 at Hudson River Park", category: "waterfront",
    lat: 40.721231, lon: -74.01445, pin: "Pier 26 in Tribeca, Wikimedia Commons pier coordinates",
    url: "https://hudsonriverpark.org/locations/pier-26/",
    sources: [
      "https://hudsonriverpark.org/visit/plan-your-visit/", "https://hudsonriverpark.org/advisories/",
      "https://hudsonriverpark.org/activities/tide-deck/",
      "https://gocity.com/en/new-york/things-to-do/free-things-to-do-near-one-world-observatory",
      "https://commons.wikimedia.org/wiki/Category:Pier_26_(Manhattan)",
    ],
    // Public upper walkway only. The tidal area below can be submerged.
    hours: "Mo-Su 06:00-01:00", reviewed: "2026-12-20", through: "2027-01-10",
    admission: "walk_in", price: { free: true }, suggestedMinimum: 20, typical: 35,
    tip: "Follow the Pier 26 boardwalk to the overlook above the salt marsh. The lower Tide Deck is for guided tours.",
    solo: "Walk Pier 26 from the woodland to the elevated walkway above the salt marsh. Stay on the public upper path.",
    family: "Walk Pier 26 and count how many habitats you can spot. Look down at the marsh from the upper walkway.",
    date: "Walk the Pier 26 boardwalk out to the upper overlook. Pick a skyline detail for each other to find on the way back.",
  },
  {
    key: "pier_57_rooftop", area: "les", name: "Pier 57 Rooftop Park", category: "waterfront",
    lat: 40.7428914, lon: -74.0091627, pin: "South gate off the Hudson River Park esplanade, OpenStreetMap node 11278764209",
    address: "25 11th Ave at W 15th St, New York, NY", url: "https://pier57nyc.com/rooftop/",
    sources: [
      "https://pier57nyc.com/location/", "https://hudsonriverpark.org/locations/pier-57/", "https://hudsonriverpark.org/advisories/",
      "https://www.openstreetmap.org/node/11278764209", "https://www.openstreetmap.org/node/9686821922",
      "https://citywinery.com/blogs/on-tap/new-years-eve-at-city-winery-2027",
    ],
    // Public roof only. The ticketed New Year's Eve rooftop party leaves holiday park access unconfirmed.
    hours: "Mo-Su 00:00-01:00,06:00-24:00, 2026 Dec 31 unknown, 2027 Jan 01 unknown, 2027 Jan 02 00:00-01:00 unknown",
    reviewed: "2026-12-29", through: "2027-01-10", admission: "walk_in", price: { free: true },
    suggestedMinimum: 20, typical: 30,
    tip: `${PIER_57_APPROACH} Follow the rooftop walking paths for harbor views.`,
    solo: `${PIER_57_APPROACH} Walk a lap and look south toward the harbor.`,
    date: `${PIER_57_APPROACH} Pick a skyline light for each other to find.`,
    family: `${PIER_57_APPROACH} See who spots the island’s concrete pots first.`,
  },
  {
    key: "brookfield_winter_garden", area: "les", name: "Winter Garden at Brookfield Place", category: "attraction",
    lat: 40.7130541, lon: -74.0145685, pin: "West Street glass pavilion entrance, OpenStreetMap node 8281922502",
    url: "https://www.bfplny.com/attractions/the-winter-garden/",
    sources: [
      "https://www.bfplny.com/faq/", "https://freestuffnyc.com/place/od-winter-garden",
      "https://pcparch.com/work/brookfield-place", "https://www.openstreetmap.org/node/8281922502",
      "https://www.panynj.gov/wtc/en/local/learn-about-wtc/oculus-transportation-hub.html",
      "https://media.bpca.ny.gov/wp-content/uploads/2026/11/09125344/BPC-Resiliency-Projects-CB1-Update-11.5.26.pdf#page=12",
    ],
    // The atrium is open 24/7. Limit the guide to the ordinary public approach by avoiding the
    // WTC overnight access restrictions and the marina-side construction. Holiday access is unverified.
    hours: "Mo-Su 00:00-01:00,05:00-24:00, Mo-Su 01:00-05:00 unknown" +
      ", 2026 Dec 31 unknown, 2027 Jan 01 unknown, 2027 Jan 02 00:00-01:00 unknown",
    reviewed: "2026-12-29", through: "2027-01-10", admission: "walk_in", price: { free: true },
    suggestedMinimum: 15, typical: 25,
    tip: "Enter through the West Street glass pavilion. Loop through the palms and look up at the vaulted glass roof.",
    solo: "Enter through the West Street glass pavilion. Find where the palms line up under the glass vault.",
    date: "Enter through the West Street glass pavilion. Take a lap under the palms and each pick a favorite angle.",
    family: "Use the West Street glass pavilion. Count the tall palms and see who spots the marble staircase first.",
  },
  {
    key: "skyscraper_museum", area: "les", name: "The Skyscraper Museum", category: "museum",
    lat: 40.705711, lon: -74.017478, pin: "39 Battery Place, NYC Planning GeoSearch address point",
    address: "39 Battery Place, New York, NY 10280", phone: "+1 212-945-6324",
    url: "https://www.skyscraper.org/visit/",
    sources: [
      "https://www.skyscraper.org/", "https://www.skyscraper.org/permanent-exhibition/",
      "https://ticketstripe.com/organizer/9061344841354512", "https://ticketstripe.com/events/5345109941461322",
    ],
    // The current holiday notice confirms Jan 2 hours, free entry and walk-ins.
    // Dec 29 check: Timed tickets are normally recommended. No Jan 2 slots were listed, and walk-in space is unconfirmed.
    hours: "2027 Jan 02 12:00-18:00", reviewed: "2026-12-29", through: "2027-01-02",
    admission: "unknown", price: { free: true }, lastEntryOffset: 30, suggestedMinimum: 20, typical: 35,
    tip: "Find the Empire State Building in Chesko’s model. Walk-ins usually welcome. Call to confirm Jan 2 walk-in space.",
    family: "Spot the Empire State Building in miniature first. Walk-ins usually welcome. Call to confirm Jan 2 walk-in space.",
  },
  {
    key: "moca_centre", area: "les", name: "Museum of Chinese in America", category: "museum",
    lat: 40.71946, lon: -73.99916, pin: "OpenStreetMap way 1233699772, https://mapcarta.com/W1233699772",
    address: "215 Centre St, New York, NY", url: "https://www.mocanyc.org/visit/plan-your-visit/",
    sources: ["https://www.mocanyc.org/event/ed-youngs-bright-worlds/"],
    hours: "We-Sa 11:00-18:00; Su 11:00-16:00; 2026 Dec 24-25 off; 2026 Dec 31 unknown; 2027 Jan 01 off",
    reviewed: "2026-12-20", through: "2027-01-24", admission: "ticket", price: { min: 15 },
    suggestedMinimum: 30, typical: 60,
    solo: "Find Ed Young’s original art for My Mei Mei. Look for the moment the story changes. NYC residents can ask about pricing.",
    family: "Find Ed Young’s art for The House Baba Built. Have kids tell the story. Under 12s free. Groups of 8+ must reserve.",
    tip: "Compare Ed Young’s drawings for My Mei Mei and The House Baba Built. Groups of 8+ must reserve.",
  },
  {
    key: "drawing_center", area: "les", name: "The Drawing Center", category: "gallery",
    lat: 40.72245, lon: -74.002906, pin: "https://maps.roadtrippers.com/us/new-york-ny/attractions/the-drawing-center",
    address: "35 Wooster St, New York, NY", url: "https://drawingcenter.org/visit",
    sources: [
      "https://drawingcenter.org/exhibitions/form-shadow-motion",
      "https://www.wxystudio.com/projects/the_drawing_center/",
    ],
    // The visitor page confirms accessible galleries and facilities, and the architect documents the entrance elevator.
    wheelchair: "yes",
    // The holiday week's schedule doesn't establish regular Thursday or Friday hours.
    hours: "We,Sa,Su 12:00-18:00; Th-Fr unknown; 2026 Dec 24-31 off; 2027 Jan 01 off",
    reviewed: "2026-12-20", through: "2027-01-24", admission: "walk_in", price: { free: true },
    suggestedMinimum: 20, typical: 45,
    family: "Play I Spy in Form, Shadow, Motion. Choose a shape in one drawing and see who can spot it in another.",
    date: "Split up in Form, Shadow, Motion. Each find a work on paper that reminds you of New York and show the other why.",
    tip: "In Form, Shadow, Motion, find two works on paper that make a still image feel like it’s moving. Compare the lines.",
  },
  {
    key: "icp_ludlow", area: "les", name: "International Center of Photography", category: "museum",
    lat: 40.7182002, lon: -73.9891854, pin: "LES capture, OpenStreetMap node 9371206934",
    url: "https://www.icp.org/visit", sources: ["https://www.icp.org/exhibitions"],
    hours: "Mo-We,Fr-Su 10:30-18:30; Th 10:30-20:00; 2026 Dec 24 10:30-15:00; 2026 Dec 25 off; 2026 Dec 31 10:30-15:00; 2027 Jan 01 off",
    through: "2027-01-11", admission: "ticket", lastEntryOffset: 30,
    price: { min: 18, reducedAdmission: { amount: 5, window: { weekday: 4, startMin: 17 * 60, endMin: 20 * 60 } } },
    suggestedMinimum: 30, typical: 60,
    solo: "Explore I’m So Happy You Are Here. Pick a portrait and write your own caption before reading the one on the wall.",
    tip: "Explore I’m So Happy You Are Here. Pick a photo that reminds you of someone. Tell the story before reading the caption.",
  },
  {
    key: "bitforms", area: "les", name: "bitforms gallery", category: "gallery",
    lat: 40.7200826, lon: -73.990232, pin: "LES capture, OpenStreetMap node 6236928057",
    url: "https://www.bitforms.art/about", sources: ["https://www.bitforms.art/exhibition/to-see-for-oneself"],
    // Keep the map's older Sunday hours from resurfacing during the exhibition.
    // The gallery lists regular hours, but no dates for the holiday break.
    hours: "Tu-Sa 11:00-18:00; 2026 Dec 24-31 unknown; 2027 Jan 01 unknown",
    through: "2027-01-09", admission: "walk_in", price: { free: true },
    solo: "Find the living sculpture in LaJuné McMillian’s To See for Oneself. What changes when you return to the virtual world?",
    tip: "Compare the plants in LaJuné McMillian’s hydroponic sculpture with the virtual world beside it. Which feels more alive?",
  },
  {
    key: "white_plains_library", area: "white_plains", name: "White Plains Public Library", category: "library",
    lat: 41.0303466, lon: -73.769955, pin: "White Plains capture, OpenStreetMap way 329212157",
    url: "https://whiteplainslibrary.org/", sources: ["https://calendar.whiteplainslibrary.org/",
      "https://whiteplainslibrary.org/2026/11/updated-hours-of-operation/", "https://calendar.whiteplainslibrary.org/event/13937506",
      "https://hudsonvalleywave.com/news/white-plains-public-library-earlier-hours-december-7-2026/",
      "https://www.cityofwhiteplains.com/332/Metered-Parking", "https://www.cityofwhiteplains.com/facilities/facility/details/Library-Garage-4"],
    // Dec 27 calendar check: Open Hours posts Jan 1 closed and Jan 2–10 regular hours.
    // The Dec 31 opening is inconsistent with the published 1pm close.
    hours: "Mo-Th 10:00-20:00; Fr-Sa 10:00-17:00; Su 13:00-17:00" +
      ", 2026 Dec 07-2027 Jan 10 Mo-Sa 09:00-10:00; 2026 Dec 24 10:00-13:00; 2026 Dec 25 off" +
      "; 2026 Dec 31 unknown; 2027 Jan 01 off",
    through: "2027-01-10", admission: "walk_in", price: { free: true },
    tip: "Ask for the Museum Gallery, then find a book on the same theme. Library Garage meters at 100 Martine cost $1.25/hr.",
  },
  {
    key: "legoland_discovery_center_westchester",
    area: "white_plains",
    name: "LEGOLAND Discovery Center",
    category: "attraction",
    lat: 40.966804,
    lon: -73.8567669,
    pin: "White Plains capture, OpenStreetMap node 13396547793 (39 Fitzgerald St)",
    url: "https://www.legolanddiscoverycenter.com/westchester/plan-your-day/before-you-visit/opening-times/",
    sources: [
      "https://www.legolanddiscoverycenter.com/westchester/plan-your-day/information/faqs/",
      "https://www.legolanddiscoverycenter.com/westchester/tickets-passes/",
      "https://ridgehill.com/retail/legoland/",
      "https://www.legolanddiscoverycenter.com/westchester/whats-inside/events/holiday/",
      "https://www.legolanddiscoverycenter.com/westchester/whats-inside/attractions-overview/lego-racers-build-test/",
      "https://westchester-support.legolanddiscoverycenter.com/hc/en-us/articles/115003064851-Can-I-buy-tickets-for-a-same-day-visit",
      "https://westchester-support.legolanddiscoverycenter.com/hc/en-us/articles/115003087752-Can-children-visit-LEGOLAND-Discovery-Center-Westchester-without-an-adult",
    ],
    // December calendar checked Dec 19. Dec 31 has its own Noon Year’s Eve program and rate.
    hours: "Mo-Fr 11:00-17:00; Sa-Su 10:00-19:00; 2026 Dec 24 10:00-19:00; 2026 Dec 25 off; 2026 Dec 26-30 10:00-19:00",
    through: "2026-12-30",
    // Dec 27 recheck. The attraction tab (ID 1716) closes at 7; the store has separate hours.
    nextSeason: {
      starts: "2027-01-01", reviewed: "2026-12-27", through: "2027-01-03",
      hours: "2027 Jan 01-03 10:00-19:00", price: { min: 27.99 }, tip: LEGOLAND_WORKSHOP_TIP,
      // Dec 28: advance the attraction calendar to January. Last entry is 90 minutes before close.
      // Standard Entry starts at $24.99 on Jan 4–8 and $27.99 on Jan 9–10. The selected ticket can cost more.
      nextSeason: {
        starts: "2027-01-04", reviewed: "2026-12-28", through: "2027-01-08",
        hours: "2027 Jan 04-08 11:00-17:00", price: { unknown: true, min: 24.99 }, tip: LEGOLAND_RACE_TIP,
        nextSeason: {
          starts: "2027-01-09", reviewed: "2026-12-28", through: "2027-01-10",
          hours: "2027 Jan 09-10 10:00-19:00", price: { unknown: true, min: 27.99 }, tip: LEGOLAND_RACE_TIP,
        },
      },
    },
    lastEntryOffset: 90,
    admission: "ticket",
    familyOnly: true,
    tip: LEGOLAND_WORKSHOP_TIP,
    // Dec 19 ticket page lists the regular same-day rate separately from advance tickets.
    price: { min: 27.99 },
    minimum: 120,
  },
  {
    key: "greenburgh_live_animal_museum",
    area: "white_plains",
    name: "Nature Center at Greenburgh – Live Animal Museum",
    category: "museum",
    lat: 41.0044444,
    lon: -73.8086111,
    pin: "Nature Center visitor directions, 99 Dromore Rd (41°00′16″ N, 73°48′31″ W)",
    url: "https://naturecentergb.org/hours-admission/",
    sources: [
      "https://naturecentergb.org/",
      "https://naturecentergb.org/indoor-live-animal-exhibits/",
      "https://naturecentergb.org/faq/",
      "https://naturecentergb.org/directions/",
    ],
    // Dec 25 recheck: the homepage confirms the New Year's Day closure.
    hours: "Tu-Su 10:00-16:00; 2026 Dec 24-25 off; 2027 Jan 01 off",
    through: "2027-01-10",
    admission: "ticket",
    family: "Start in the greenhouse, then head upstairs to see the live animals. $7 for adults and kids ages 2+.",
    tip: "Take the stairs to the live animals in the Manor House ($7 ages 2+). Trails and playground are free until dusk.",
    price: { min: 7, max: 7 },
    minimum: 45,
  },
  {
    key: "westchester_childrens_museum",
    area: "white_plains",
    name: "Westchester Children's Museum",
    category: "museum",
    lat: 40.964538,
    lon: -73.6771867,
    pin: "Museum directions map pin, North Bathhouse on Playland Boardwalk",
    url: "https://www.discoverwcm.org/tickets-admission",
    sources: [
      "https://www.discoverwcm.org/faq",
      "https://www.discoverwcm.org/physics-lab",
      "https://www.discoverwcm.org/new-events/2026/closed-christmas",
      "https://www.discoverwcm.org/new-events/2026/holiday-hours-december",
      "https://www.discoverwcm.org/calendar",
    ],
    // Dec 24 recheck: regular winter museum hours. Dec 29 is a special Tuesday opening.
    // Dec 31 is separately ticketed. No confirmed 2027 New Year's Day hours.
    hours: "Mo,We-Su 09:30-17:30; 2026 Dec 24-25 off; 2026 Dec 29 09:30-17:30; 2026 Dec 31 off; 2027 Jan 01 unknown",
    through: "2027-01-10",
    admission: "ticket",
    familyOnly: true,
    tip: "Build a roller coaster in the Physics Lab. Adults and kids enter together. Pay by card. Park free in the main Playland lot.",
    price: { min: 16, max: 16 },
  },
  {
    key: "made_art_studio_mamaroneck",
    area: "white_plains",
    name: "MADE – My Art + Design Experience",
    address: "118 W Boston Post Road, Mamaroneck, NY 10543", phone: "+1 914-341-1922",
    category: "activity",
    subtype: "pottery_painting",
    lat: 40.948585,
    lon: -73.733522,
    pin: "KidsOutAndAbout Westchester listing for 118 W Boston Post Rd, Mamaroneck",
    url: "https://www.madeartstudio.com/reservations",
    sources: [
      "https://www.madeartstudio.com/location-hours",
      "https://www.madeartstudio.com/what-we-offer",
      "https://westchester.kidsoutandabout.com/content/made-my-art-design-experience",
    ],
    // Dec 25 recheck. The studio’s published Tue–Sun hours and reservation guidance still agree.
    // No confirmed New Year holiday hours. Allow 90 minutes without claiming an available table.
    hours: "Tu-Su 13:00-18:00; 2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-21", through: "2027-01-10",
    admission: "reservation_available",
    tip: "Paint a mug. Call for prices. Pieces average $36.50 + tax. Reserve for all on weekends and school breaks. Pickup in a week.",
    date: "Paint mugs for each other. Call for prices. Pieces average $36.50 + tax. Reserve for two. Pick them up in a week.",
    family: "Paint a family plate. Call for prices. Pieces average $36.50 + tax. Reserve for nonpainters too. Pickup in a week.",
    suggestedMinimum: 90, typical: 90,
  },
  {
    key: "vash_church_street", area: "white_plains", name: "VASH mural on Hamilton Avenue",
    category: "viewpoint", subtype: "public_art",
    lat: 41.033972, lon: -73.76703, pin: "Hamilton Avenue side of 70 Church Street, White Plains",
    url: "https://www.cityofwhiteplains.com/m/NewsFlash/Home/Detail/2239",
    sources: ["https://www.cityofwhiteplains.com/332/Metered-Parking", "https://www.cityofwhiteplains.com/m/newsflash/Home/Detail/2236",
      "https://www.google.com/maps/search/?api=1&query=41.033972,-73.76703&query_place_id=ChIJFS_ntDaUwokR6vVT5bAmcZ4"],
    hours: null, through: "2027-01-31", admission: "walk_in", price: { free: true },
    tip: "Find VASH’s painted daffodils along the Hamilton Ave side of 70 Church St. Downtown street meters cost $1.50/hr.",
  },
  {
    key: "carpet_mills_murals", area: "yonkers", name: "Carpet Mills murals",
    category: "viewpoint", subtype: "public_art",
    lat: 40.9449, lon: -73.8829, pin: "YOHO Artists, 540/578 Nepperhan Avenue, Yonkers",
    url: "https://www.yonkersarts.org/mural-festival-at-cmad",
    sources: ["https://yonkerstimes.com/mural-fest-at-carpet-mills-art-district-yonkers/",
      "https://www.google.com/maps/search/?api=1&query=40.9449,-73.8829&query_place_id=ChIJweHo03vtwokRXjQ8Il8QeFw"],
    hours: null, through: "2027-01-31", admission: "walk_in", price: { free: true },
    tip: "Start at 540 Nepperhan and walk toward 530. From the sidewalk, frame the painted mill walls against the red brick.",
  },
  {
    key: "sweet_pickle_books", area: "les", name: "Sweet Pickle Books", category: "bookshop",
    lat: 40.7164085, lon: -73.9912406, pin: "LES capture, OpenStreetMap node 13095285102",
    url: "https://www.sweetpicklebooks.com/about/",
    sources: ["https://www.openstreetmap.org/node/13095285102", "https://nyslittree.org/locations/sweet-pickle-books/"],
    // Dec 24 recheck: the shop limits donations to Tuesday and Wednesday, not browsing.
    hours: SWEET_PICKLE_HOURS + ", 2026 Dec 24-25 unknown, 2026 Dec 31 unknown",
    through: "2026-12-30", admission: "walk_in",
    // Dec 27 recheck: the visitor page confirms regular hours and donation days. New Year hours remain unverified.
    nextSeason: {
      starts: "2027-01-02", reviewed: "2026-12-27", through: "2027-01-10",
      hours: SWEET_PICKLE_HOURS, tip: SWEET_PICKLE_TIP,
    },
    tip: SWEET_PICKLE_TIP,
    solo: "At 47 Orchard, look for a used book with a handwritten dedication. Book or record donations for pickles are Tue–Wed only.",
    date: "At 47 Orchard, pick a used book for each other. Book or record donations for pickles are Tue–Wed only.",
  },
];
