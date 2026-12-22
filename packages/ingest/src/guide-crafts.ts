import type { GuideVenue } from "./guide.js";

export const CRAFT_GUIDE: GuideVenue[] = [
  {
    key: "gather_paper_clay", area: "bronxville", name: "Gather Paper & Clay",
    category: "activity", subtype: "pottery_painting",
    lat: 40.950259, lon: -73.827473, pin: "50 Main St, Tuckahoe",
    url: "https://gatherpaperandclay.com/potterypainting",
    sources: [
      "https://gatherpaperandclay.com/potteryclasses",
      "https://www.google.com/maps/search/?api=1&query=40.950259,-73.827473&query_place_id=ChIJrVlEIzE6tSsR65Il-5TO4tU",
    ],
    // The weekend drop-in schedule has midday gaps even while the shop is open.
    // Regular schedule rechecked Dec 19. Do not infer holiday opening or a class slot.
    address: "50 Main St, Tuckahoe, NY",
    hours: "Mo-Fr 10:00-20:30; Sa 11:00-14:00,16:00-20:30; Su 10:00-13:00,15:00-19:00; 2026 Dec 24-31 unknown; 2027 Jan 01 unknown",
    through: "2027-01-17",
    admission: "walk_in", minAge: 3, minimum: 60, typical: 90,
    // Dec 20. The studio charges $25–125 per piece. Plan one per painter.
    projectMinimum: 25,
    date: "Paint a piece for each other at the bookshop. From $25 per piece. Check the shelf first. Pickup in 1–2 weeks.",
    family: "Kids 3+ can paint their initials under their own pottery. From $25 per piece. Pick up at the bookshop in 1–2 weeks.",
    tip: "Paint pottery at the bookshop. Pieces start at $25 and most cost $25–55. Ages 3+. Pick up in 1–2 weeks.",
  },
  {
    key: "honest_art_ardsley", area: "white_plains", name: "Honest Art",
    category: "activity", subtype: "candle_making",
    lat: 41.0127394, lon: -73.8471812, pin: "Studio directions to 708 Saw Mill River Road, Ardsley",
    url: "https://www.honestart.com/ardsley-pottery",
    sources: ["https://www.honestart.com/ardsley"],
    // Friday closes earlier on the studio schedule than on the general school page.
    address: "708 Saw Mill River Road, Ardsley, NY", phone: "+19149013388",
    hours: "Su-Fr 11:00-18:00; Sa 11:00-19:00; 2026 Dec 24-31 unknown; 2027 Jan 01 unknown",
    reviewed: "2026-12-19", through: "2027-01-17",
    date: "Choose a scent and color for each other’s candles. Call 914-901-3388 to check project prices and pickup times.",
    admission: "walk_in",
    tip: "Walk into the Ardsley studio to pour a candle in your choice of scent and color, or lay out a tile mosaic.",
  },
  {
    key: "bees_yonkers", area: "yonkers", name: "Bee's Arts and Crafts Studio",
    category: "activity", subtype: "plaster_painting", reviewed: "2026-12-22",
    address: "51 Cole Street, Yonkers, NY 10710", phone: "+1 914-501-1101",
    lat: 40.964972, lon: -73.856188, pin: "Ridge Hill, 51 Cole Street, Yonkers",
    url: "https://bee-s-arts-and-crafts-studio.webnode.page/yonkers-kids-activities/",
    sources: [
      "https://ridgehill.com/retail/bees-arts-and-crafts-studio/",
      "https://www.google.com/maps/search/?api=1&query=40.964972,-73.856188&query_place_id=ChIJi3Sdy2ftwokRiZoyHP39F1k",
    ],
    // The business listing says 10 on Sundays, Ridge Hill lists 11. Neither confirms Christmas hours.
    hours: "Th 12:00-18:00; Fr 12:00-19:00; Sa-Su 10:00-19:00, Su 10:00-11:00 unknown, 2026 Dec 24-25 unknown",
    through: "2026-12-27",
    // Walk-ins are advertised but the final start time isn't posted. Prompt families to check.
    admission: "unknown", familyOnly: true,
    tip: "Paint plaster to take home today or mix two slimes with an instructor. Call 914-501-1101 for prices and the last start.",
  },
  {
    key: "happy_medium_market", area: "les", name: "Happy Medium",
    category: "activity", subtype: "art_cafe",
    lat: 40.711898, lon: -73.994555, pin: "49 Market Street, Manhattan",
    url: "https://www.happy-medium.co/locations/market-street",
    sources: [
      "https://www.happy-medium.co/book/offering/00000000-0000-0003-0001-000000000001?loc=00000000-0000-0000-0000-000000000001",
      "https://publicartsculturealliance.org/events/happy-medium-art-cafe",
      "https://www.google.com/maps/search/?api=1&query=40.711898,-73.994555&query_place_id=ChIJ8x4nPnRbwokRozC-WjZ0VMI",
    ],
    hours: "Mo 12:00-22:30; Tu 12:00-21:30; We-Th 12:00-22:30; Fr 12:00-23:00; Sa-Su 12:00-21:00; 2026 Dec 24-25 off; 2026 Dec 31 off; 2027 Jan 01 off",
    through: "2027-01-31", admission: "reservation", minAge: 16, minimum: 120,
    // Dec 20 Market Street booking menu. Each guest is asked to order an experience.
    projectMinimum: 28,
    tip: "Make a ring dish with air-dry clay. From $28 each. Book two hours, ages 16+. The deposit goes toward your bill.",
  },
];
