import type { GuideVenue } from "./guide.js";

const TRANSOM_HOURS = "Mo-Sa 11:00-18:00; Su 11:00-16:00";
const TRANSOM_TIP = "At 23 Main St, browse the local folklore titles and choose a Sleepy Hollow story to read next.";

// Self-guided stops without scheduled starts or required session lengths.
// Durations budget time to see the named works or try a single play area.
export const QUICK_GUIDE: GuideVenue[] = [
  {
    key: "dobbs_ferry_waterfront", area: "yonkers", name: "Dobbs Ferry Waterfront Park", category: "park",
    lat: 41.012986, lon: -73.880194,
    pin: "November 2026 public park history plaque photo, just beyond the High Street bridge on the river side",
    url: "https://ecode360.com/50023523",
    sources: [
      "https://www.dobbsferry.gov/sites/g/files/vyhlif3031/f/pages/df_lwrppost.pdf#page=68",
      "https://www.dfwaterfrontpark.org/",
      "https://commons.wikimedia.org/wiki/File:Historic_Plaque_at_Waterfront_Park_in_Dobbs_Ferry,_New_York.jpg",
    ],
    // The hours exception is for this park. Limit the outing to its public river path.
    hours: "Mo-Su 05:00-23:00", reviewed: "2026-12-29", through: "2027-01-07", admission: "walk_in",
    requiresAdultCompanion: { underAge: 18 }, suggestedMinimum: 15, typical: 25, price: { free: true },
    tip: "Cross the High Street bridge sidewalk to the Hudson walking path by the history plaque. Skip it if icy or flooded.",
    solo: "Cross High Street bridge to the history plaque. Follow the Hudson path and turn back. Skip it if icy or flooded.",
    friends: "Cross High Street bridge and walk the Hudson path together. Groups of 12+ need a permit. Skip it if icy or flooded.",
    family: "Cross High Street bridge to the Hudson path. Adults supervise under-18s. Skip the walk if the path is icy or flooded.",
  },
  {
    key: "scenic_hudson_riverwalk_tarrytown", area: "tarrytown", name: "Scenic Hudson RiverWalk Park at Tarrytown",
    category: "park", lat: 41.0771748, lon: -73.8678065,
    pin: "Scenic Hudson Directions pin at the 250 W Main St waterfront esplanade",
    address: "250 W Main St, Tarrytown, NY 10591",
    url: "https://www.scenichudson.org/explore-the-valley/scenic-hudson-parks/scenic-hudson-riverwalk-park-at-tarrytown/",
    sources: [
      "https://www.tarrytownny.gov/1303/Parks-Recreation-Department",
      "https://ecode360.com/10674385",
      "https://www.tarrytownny.gov/DocumentCenter/View/2664/Green-Infrastructure-in-Tarrytown#page=5",
      "https://www.scenichudson.org/explore-the-valley/our-parks/",
    ],
    // The village code's regular park hours cover daylight here. The 11 p.m. exception is for the Pierson Park trail.
    hours: "Mo-Su sunrise-sunset", reviewed: "2026-12-27", through: "2027-01-10", admission: "walk_in",
    suggestedMinimum: 15, typical: 25, price: { free: true },
    tip: "Take the paved walking path from 250 W Main St toward the Cuomo Bridge. Turn around and retrace the waterfront path.",
    solo: "At 250 W Main St, follow the paved esplanade. Stop for a photo of the Cuomo Bridge before turning back.",
    family: "From 250 W Main St, see who can spot the bridge towers first along the paved esplanade, then retrace the path.",
    date: "Start at 250 W Main St. Take the paved esplanade and pick a favorite view of the Cuomo Bridge before turning back.",
  },
  {
    key: "pierson_park_riverwalk_tarrytown", area: "tarrytown", name: "Pierson Park RiverWalk", category: "park",
    lat: 41.0772294, lon: -73.8686198,
    pin: "West end of West Main Street, OSM node 2575941690 on the footway connecting to the paved RiverWalk",
    url: "https://ecode360.com/10674385",
    sources: [
      "https://www.tarrytownny.gov/1303/Parks-Recreation-Department",
      "https://www.tarrytownny.gov/village-trustees/agenda/board-of-trustees-work-session-agenda-wdoc-9-16-15#page=33",
      "https://www.openstreetmap.org/way/248402333",
      "https://www.openstreetmap.org/way/248402340",
      "https://www.openstreetmap.org/way/248402341",
    ],
    // §221-1 closes the path from Andre Brook to the village border at 11 pm.
    // This route covers evening visits. Earlier hours are outside the recommendation window,
    // so leave them unknown here to avoid treating 6 pm as the trail's opening time.
    hours: "Mo-Su 18:00-23:00, Mo-Su 05:00-18:00 unknown",
    reviewed: "2026-12-29", through: "2027-01-10", admission: "walk_in",
    price: { free: true }, suggestedMinimum: 15, typical: 25,
    tip: "At the end of W Main St, follow the paved walking path north. Turn back where it bends inland. Skip it if icy.",
    solo: "From W Main St’s end, look out over the Hudson from the path north. Turn back at the inland bend. Skip it if icy.",
    date: "From W Main St’s end, walk north and pick a spot to pause together. Turn back at the inland bend. Skip it if icy.",
    family: "From W Main St’s end, walk north. See who can spot the inland bend first, then turn around. Skip it if icy.",
  },
  {
    key: "transom_bookshop", area: "tarrytown", name: "Transom Bookshop", category: "bookshop",
    lat: 41.076707, lon: -73.859389, pin: "23 Main Street storefront, Roadtrippers directions pin",
    address: "23 Main St, Tarrytown, NY 10591", phone: "+1 914-848-4232",
    url: "https://www.transombookshop.com/",
    sources: [
      "https://www.transombookshop.com/sleepy-hollow-fact-and-fiction",
      "https://www.transombookshop.com/frequently-asked-questions",
      "https://nyslittree.org/locations/transom-bookshop/",
      "https://maps.roadtrippers.com/us/tarrytown-ny/shopping/transom-bookshop",
    ],
    // The shop lists 7 pm on Fri/Sat. Restrict the guide to hours shared by both regular schedules.
    // New Year's Eve and New Year's Day hours aren't confirmed.
    reviewed: "2026-12-28", through: "2026-12-30", hours: TRANSOM_HOURS, admission: "walk_in",
    nextSeason: { starts: "2027-01-02", reviewed: "2026-12-28", through: "2027-01-10", hours: TRANSOM_HOURS, tip: TRANSOM_TIP },
    suggestedMinimum: 15, typical: 25, tip: TRANSOM_TIP,
    solo: "At 23 Main St, browse the Sleepy Hollow folklore picks. Choose one you haven't heard of and read the jacket.",
    family: "At 23 Main St, let each child pick a cover from the kids’ shelves and invent a title before reading it.",
    date: "At 23 Main St, find a local folklore title for each other. Swap books and compare jacket descriptions.",
  },
  {
    key: "city_center_atrium_art", area: "white_plains", name: "City Center atrium art", category: "gallery", subtype: "installation_art",
    lat: 41.032479, lon: -73.764874, pin: "City Center, 237 Martine Ave. Google ChIJ7V5OJTeUwokRUdHqpMpb6mk",
    url: "https://artswestchester.org/public-art-projects-at-the-city-center-recently-unveiled/",
    sources: ["https://find-open.com/white-plains/city-center-1002894",
      "https://www.google.com/maps/search/?api=1&query=41.032479,-73.764874&query_place_id=ChIJ7V5OJTeUwokRUdHqpMpb6mk"],
    hours: "Mo-Su 08:00-22:00", through: "2026-12-23", admission: "walk_in",
    suggestedMinimum: 10, typical: 15, price: { free: true },
    tip: "Look for Piero Manrique’s two-story mural in the Mamaroneck Ave lobby. Check the atrium for the glass sculpture.",
  },
  {
    key: "cross_county_walk_through_tree", area: "yonkers", name: "Cross County walk-through tree", category: "viewpoint", subtype: "holiday_lights",
    lat: 40.92689, lon: -73.85303, pin: "Cross County Center, 8000 Mall Walk, OSM way 527912581. Follow signs to Center Court.",
    url: "https://www.crosscountycenter.com/hours",
    sources: [
      "https://www.crosscountycenter.com/event/32117-pop-up-ice-skating-rink",
      "https://meet-village.com/guides/christmas-lights-westchester",
      "https://www.townplanner.com/edgemont/ny/event/local-events/cross-county-center-holiday-tree-lighting/20261113/893799/",
      "https://mapcarta.com/W527912581",
    ],
    // Dec 22 check. The free display follows mall hours, independent of skating sessions.
    hours: "Mo-Sa 10:00-21:00; Su 11:00-19:00; " +
      "2026 Dec 22-23 09:00-22:00; 2026 Dec 24 08:00-17:00; 2026 Dec 25 off; 2026 Dec 31 10:00-19:00",
    reviewed: "2026-12-22", through: "2027-01-03", admission: "walk_in", suggestedMinimum: 10, typical: 20, price: { free: true },
    tip: "Find the 40-foot tree near Center Court. Walk inside and point your camera straight up through the lights.",
    family: "Play I Spy near Center Court. Let the kids pick a decoration for you to find, then walk through the 40-foot tree.",
    date: "Trade portraits at the 40-foot tree near Center Court. Use the opening as a frame, then switch places.",
    friends: "Make a mock album cover near Center Court. Pose under the 40-foot tree and let everyone pitch a title.",
  },
  {
    key: "play_at_the_westchester", area: "white_plains", name: "PLAY at The Westchester", category: "activity", subtype: "indoor_play",
    lat: 41.031491, lon: -73.759525, pin: "Savor Food Hall, retail level 4 at 125 Westchester Ave, Roadtrippers",
    url: "https://www.simon.com/mall/the-westchester/stores/play",
    sources: [
      "https://www.simon.com/mall/the-westchester/hours",
      "https://www.simon.com/mall/the-westchester/about",
      "https://www.simon.com/brands/play-westchester",
      "https://westchestercountymom.com/spotlight-westchester-white-plains/",
      "https://maps.roadtrippers.com/us/white-plains-ny/shopping/savor-westchester",
    ],
    // PLAY's own page published 9am–9pm on Dec 22 and Dec 23. On Christmas Eve the mall's
    // hours do not establish PLAY's. Sunday private-party hours are not public play hours.
    // Dec 25 recheck: Simon lists regular public play hours but gives only mall hours for
    // Dec 31 and Jan 1. Westchester County Mom confirms free play in its July 2026 guide.
    hours: "Mo-Th 10:00-20:00; Fr-Sa 10:00-21:00; Su 12:00-18:00" +
      ", 2026 Dec 19 09:00-10:00 unknown, 2026 Dec 20 10:00-12:00,18:00-19:00 unknown" +
      ", 2026 Dec 21 09:00-10:00,20:00-21:00 unknown; 2026 Dec 22-23 09:00-21:00" +
      "; 2026 Dec 24 08:00-18:00 unknown; 2026 Dec 25 off; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    through: "2027-01-10", admission: "walk_in", familyOnly: true,
    suggestedMinimum: 15, typical: 25, price: { free: true },
    tip: "Take a play break in Savor Food Hall, level 4. Nursing lounge inside, family restrooms nearby. Garage parking is $5.",
  },
];
