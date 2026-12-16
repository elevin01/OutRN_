import type { GuideVenue } from "./guide.js";

export const SHORT_GUIDE: GuideVenue[] = [
  {
    key: "periwinkle_books", area: "bronxville", name: "Periwinkle Books", category: "bookshop",
    lat: 40.940289, lon: -73.833588, pin: "76 Pondfield Road, Bronxville",
    url: "https://www.periwinklebooks.com/",
    sources: [
      "https://bookshop.org/shop/periwinklebooks",
      "https://shelf-awareness.com/theshelf/2026-09-25/periwinkle_books_opens_in_bronxville_n.y..html",
      "https://www.google.com/maps/search/?api=1&query=40.940289,-73.833588&query_place_id=ChIJzQ4vccSTwokRCb7yMWdQyUY",
    ],
    hours: "Tu-Sa 10:00-17:30; Su 12:00-17:00", through: "2026-12-23", admission: "walk_in",
    suggestedMinimum: 15, typical: 20,
    solo: "Start with Meredith Hanson’s mural in India’s Corner. Find its colors in the art books at the front of the shop.",
    tip: "Find Meredith Hanson’s mural in India’s Corner. Then pick an art book from the front display for each other.",
  },
  {
    key: "bronxville_library", area: "bronxville", name: "Bronxville Public Library", category: "library",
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
    solo: "Walk the hallway to the Yeager Community Room. Pick a Currier & Ives print and sketch one detail in five minutes.",
    tip: "Follow the Currier & Ives prints to the Yeager Community Room. Each choose a scene you’d send as a postcard.",
  },
];
