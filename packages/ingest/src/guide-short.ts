import type { GuideVenue } from "./guide.js";

export const SHORT_GUIDE: GuideVenue[] = [
  {
    key: "new_rochelle_main_library", area: "new_rochelle", name: "New Rochelle Public Library",
    category: "library", subtype: "art_collection",
    lat: 40.9097454, lon: -73.7825150, pin: "1 Library Plaza, same Main Library pin as the Ossie Davis Theater programs",
    address: "1 Library Plaza, New Rochelle, NY 10801", phone: "914-632-7878",
    url: "https://www.newrochellelibrary.org/about/location-hours",
    sources: [
      "https://www.newrochellelibrary.org/event/new-years-eve-early-closing-100-pm-82571",
      "https://www.newrochellelibrary.org/media/518#page=1",
      "https://www.newrochellelibrary.org/lumen-winter-gallery",
      "https://www.newrochellelibrary.org/media/355#page=12",
      "https://www.newrochellelibrary.org/policies/code-conduct",
    ],
    // Self-guided art in the public lobby. No exhibition ticket or reserved room is part of the idea.
    hours: "Mo-Tu,Th 09:00-20:00; We 10:00-18:00; Fr-Sa 09:00-17:00; Su 13:00-17:00; " +
      "2026 Dec 31 09:00-13:00; 2027 Jan 01 off",
    reviewed: "2026-12-28", through: "2027-01-10", admission: "walk_in", price: { free: true },
    requiresAdultCompanion: { underAge: 10 }, suggestedMinimum: 15, typical: 20,
    tip: "Compare the lobby banners and the tile wall by the Ossie Davis Theater at 1 Library Plaza.",
    solo: "Look for the tile wall by the Ossie Davis Theater. Pick one shape and sketch it in five minutes.",
    date: "Look up at the lobby banners together. Each pick a favorite color and find it in the tile wall by the theater.",
    family: "Find a shape in the tile wall by the theater and give a clue for the kids to find it. Stay with children under 10.",
  },
  {
    key: "periwinkle_books", area: "bronxville", name: "Periwinkle Books", category: "bookshop",
    lat: 40.940289, lon: -73.833588, pin: "76 Pondfield Road, Bronxville",
    address: "76 Pondfield Road, Bronxville, NY 10708", phone: "+1 914-215-5115",
    url: "https://www.periwinklebooks.com/",
    sources: [
      "https://bookshop.org/shop/periwinklebooks",
      "https://shelf-awareness.com/theshelf/2026-09-25/periwinkle_books_opens_in_bronxville_n.y..html",
      "https://www.google.com/maps/search/?api=1&query=40.940289,-73.833588&query_place_id=ChIJzQ4vccSTwokRCb7yMWdQyUY",
    ],
    // Dec 26 recheck: the shop still lists these browsing hours and no New Year's exception.
    hours: "Tu-Sa 10:00-17:30; Su 12:00-17:00; 2026 Dec 24-25 unknown; 2026 Dec 31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-26", through: "2027-01-10", admission: "walk_in",
    suggestedMinimum: 15, typical: 20,
    solo: "Start at 76 Pondfield. Pick an art book and find a color that matches Meredith Hanson’s mural in India’s Corner.",
    family: "Let the kids pick a color in Meredith Hanson’s mural in India’s Corner. Hunt for a book cover to match.",
    tip: "Browse the art books at 76 Pondfield. Each pick a cover you think the other person would hang on the wall.",
  },
  {
    key: "yonkers_riverfront_library", area: "yonkers", name: "Riverfront Library", category: "library",
    lat: 40.93621, lon: -73.90127, pin: "One Larkin Center, OpenStreetMap way 557410442",
    address: "One Larkin Center, Yonkers, NY 10701",
    url: "https://www.ypl.org/riverfront-library",
    sources: [
      "https://www.ypl.org/node/39149", "https://www.ypl.org/policies/privacy-policy",
      "https://www.ypl.org/policies/policy-use-childrens-departments", "https://mapcarta.com/W557410442",
      "https://www.ypl.org/locations", "https://www.ypl.org/branch/riverfront-library", "https://www.ypl.org/",
      "https://www.ypl.org/events/week/2026/12/31",
    ],
    // Dec 24 recheck. On-site reading only. No borrowing, reserved room or gallery access required.
    // Branch listings differ on Thursday and Saturday mornings. Retain only the shared hours.
    // The Dec 23 all-branches notice supersedes the older Christmas Eve 5 pm closure.
    hours: "Mo-Th 09:00-20:00; Fr 10:00-17:00; Sa 09:00-17:00, Sa 09:00-10:00 unknown; Su 12:00-17:00; " +
      "2026 Dec 24 09:00-12:00; 2026 Dec 25 off; 2026 Dec 31 09:00-17:00, Th 09:00-10:00 unknown; 2027 Jan 01 off",
    reviewed: "2026-12-24", through: "2027-01-10", admission: "walk_in", price: { free: true },
    suggestedMinimum: 30, typical: 40,
    solo: "Look out toward the Palisades at One Larkin Center. Read a first chapter and write your own last line. No card needed.",
    family: "With kids, visit the second-floor Children’s Room together. Pick a picture book and guess the story from the cover.",
    tip: "Pick a book for each other at One Larkin Center. Read the first page, then swap by the Hudson River windows.",
  },
  {
    key: "yonkers_will_library", area: "yonkers", name: "Grinton I. Will Library", category: "library",
    lat: 40.9513524, lon: -73.8445525, pin: "1500 Central Park Avenue, OpenStreetMap node 6670887082",
    address: "1500 Central Park Avenue, Yonkers, NY 10710", phone: "914-771-9616",
    url: "https://www.ypl.org/grinton-i-will-library",
    sources: ["https://www.ypl.org/policies/privacy-policy", "https://www.ypl.org/events/week/2026/12/31",
      "https://www.ypl.org/policies/policy-use-childrens-departments", "https://www.openstreetmap.org/node/6670887082",
      "https://www.yonkerspublicschools.org/o/ps5/events", "https://www.yonkerspublicschools.org/page/school-day-start-end-times"],
    // On-site reading only. The published New Year notice applies to every branch.
    hours: "Mo-We 09:00-20:00; Th 10:00-20:00; Fr-Sa 09:00-17:00; Su 12:00-17:00; " +
      "2026 Dec 31 10:00-17:00; 2027 Jan 01 off",
    reviewed: "2026-12-27", through: "2027-01-10", admission: "walk_in", price: { free: true },
    requiresAdultCompanion: { underAge: 9 }, suggestedMinimum: 20, typical: 30,
    // Jan 4 reopening to the last school day covered by this guide. District bell times span 7:35–4:00.
    schoolPermissionHours: "2027 Jan 04-08 07:35-16:00",
    solo: "Read a magazine you’d never pick at home. No card needed. School-aged kids need written permission during school hours.",
    family: "Pick a book together. Under 9s need a caregiver aged 13+. School-aged kids need written permission during school hours.",
    tip: "Swap books. Under 9s need a caregiver aged 13+. School-aged kids need written permission during school hours.",
  },
  {
    key: "bronxville_library", area: "bronxville", name: "Bronxville Public Library", category: "library", subtype: "art_collection",
    address: "201 Pondfield Road, Bronxville, NY 10708", phone: "914-337-7680", lastEntryOffset: 5,
    lat: 40.9358914, lon: -73.8306626, pin: "Bronxville capture, OpenStreetMap way 469494034",
    url: "https://bronxvillelibrary.org/about/art-collection/",
    sources: [
      "https://bronxvillelibrary.org/about/",
      "https://www.openstreetmap.org/way/469494034",
    ],
    // Christmas Eve and New Year's Eve close at 1 pm, when Thursday hours normally start.
    hours: "Mo,We,Fr 09:30-17:30; Tu,Th 13:00-21:00; Sa 09:30-17:00; Su 13:00-17:00; " +
      "2026 Dec 24-25 off; 2026 Dec 31 off; 2027 Jan 01 off; 2027 Jan 18 off",
    through: "2027-01-31", admission: "walk_in", price: { free: true }, suggestedMinimum: 15, typical: 20,
    family: "Pick a Currier & Ives print on the walk to the Yeager Community Room. Describe a detail and let the kids find it.",
    solo: "Walk the hallway to the Yeager Community Room. Pick a Currier & Ives print and sketch one detail in five minutes.",
    tip: "Follow the Currier & Ives prints to the Yeager Community Room. Each choose a scene you’d send as a postcard.",
  },
];
