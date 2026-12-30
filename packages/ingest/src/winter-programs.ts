import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

const zone = "America/New_York";

/** Published sessions, Dec 18–19 review. Never extrapolate a recurring date or assume ticket stock. */
export function winterPrograms(now: Date, area?: string): EventInput[] {
  const rows: EventInput[] = [];
  function add(key: string, day: string, start: number, minutes: number | null,
    listing: Omit<EventInput, "start" | "end" | "id">) {
    const at = fromLocal(day, start, zone);
    const end = minutes === null ? null : fromLocal(day, start + minutes, zone);
    if ((end ?? at) <= now) return;
    rows.push({ ...listing, id: "winter:" + key + ":" + day + ":" + start,
      start: at.toISOString(), end: end?.toISOString() ?? null });
  }
  if (!area || area === "yonkers") {
    // 379 McLean Avenue, the map pin on the studio’s booking page. Choose the first
    // dated meetings of the three weekday slots on the drop-in product selector.
    for (const [day, start] of [
      ["2027-01-05", 12 * 60], ["2027-01-05", 18 * 60], ["2027-01-07", 11 * 60],
    ] as const) {
      add("yonkers-pottery-drop-in", day, start, 150, {
        place: { name: "Yonkers Pottery Studio", lat: 40.9101391, lon: -73.8891747 },
        title: "Try wheel throwing or handbuilding at Yonkers Pottery Studio",
        kinds: ["art"], minAge: 16, admission: "reservation", lateEntry: false,
        price: { min: 85, max: null, currency: "USD" }, extraPurchaseRequired: true,
        url: "https://yonkerspottery.com/classes/class-payment/#!/Drop-In-Pottery-Class/p/76142290",
        tip: "16+. $85 plus clay and firing. Bring tools or buy a $25 kit. Call 646-316-0554 to confirm a spot. Arrive early.",
        evidence: "Dec 28 check. The single-session product lists $85 and Tue noon, Tue 6 pm, Thu 11 am. The schedule dates these 2.5-hour classes at https://yonkerspottery.com/classes/class-schedule/. Supplies and age terms: https://yonkerspottery.com/classes/drop-in-class/. Capacity and materials total are unconfirmed.",
      });
    }
    add("toy-drive", "2026-12-19", 1080, null, {
      title: "Rock for a Reason benefit show · doors at 6",
      place: { name: "Simple Motive Brewing Co.", lat: 40.945384, lon: -73.882089 },
      atBar: true, kinds: ["live_music"], price: { free: true },
      tip: "Bring a toy to 222 Lake Ave, Suite 1B. Ask about age rules and set time. Only doors are confirmed.",
      url: "https://simplemotivebrew.com/events",
      evidence: "Brewery calendar lists free entry and 6 pm doors. Building pin at 222 Lake Avenue. No end time posted.",
    });
    add("conte", "2026-12-22", 1140, 120, {
      place: { name: "Uncle Lefty’s", lat: 40.996193, lon: -73.882310 }, atBar: true,
      title: "Hear the Chris Conte Holiday Trio in Hastings",
      kinds: ["live_music"], url: "https://www.uncleleftys.com/event/live-music-chris-conte-holiday-trio-food-drive/",
      tip: "Holiday jazz and a food drive at 583 Warburton Ave. Call 914-231-5802 about cover, seating and door rules.",
      evidence: "The venue lists the trio on Dec 22 from 7 to 9 pm. No cover price stated.",
    });
    const cafe = { name: "An Beal Bocht Cafe", lat: 40.887373, lon: -73.904950 };
    for (const [day, slot, length, slug, title, kind] of [
      ["2026-12-19", 1290, 90, "the-conversation", "Hear The Conversation in Riverdale", "live_music"],
      ["2026-12-21", 1200, 60, "childs-christmas-in-wales", "See A Child’s Christmas in Wales", "theatre"],
      ["2026-12-27", 1200, 120, "david-newman-3", "Catch David Newman in Riverdale", "live_music"],
      ["2027-01-30", 1200, 120, "on-dope-1", "Hear On Dope at An Beal Bocht", "live_music"],
    ] as const) add(slug, day, slot, length, {
      place: cafe,
      atBar: true, kinds: [kind], title,
      url: "https://www.anbealbochtcafe.com/events-programs/" + slug,
      tip: "Call 718-884-7127 about seats, cover and entry rules. The café is at 445 W 238th St.",
      evidence: "Individual performance page on the café calendar. No assumptions about weekly repeats.",
    });
    add("johnny-sevens-nye-extravaganza", "2026-12-31", 22 * 60, null, {
      place: cafe, title: "Hear Johnny Seven at An Beal Bocht’s NYE party", atBar: true, kinds: ["live_music"],
      url: "https://www.anbealbochtcafe.com/events-programs/johnny-sevens-nye-extravaganza",
      tip: "Music starts at 10 pm. Call 718-884-7127 about cover, entry, seats and finish. 445 W 238th St.",
      evidence: "Dec 29 recheck. The individual listing and https://www.anbealbochtcafe.com/events-programs agree on 10 pm, " +
        "superseding the earlier 8 pm listing. The description leaves the finish open. Cover, door rules and capacity are unconfirmed.",
    });
    const museum = { name: "Hudson River Museum", lat: 40.95422, lon: -73.89635 };
    for (const day of ["2027-01-02", "2027-01-03"]) {
      add("hrm-exquisite-patterns", day, 10 * 60 + 30, 30, {
        place: museum, title: "Meditate under stars and abstract patterns in the planetarium",
        kinds: ["museums", "art"], forTeensAndAdults: true, admission: "ticket",
        price: { min: 15, currency: "USD", youthRate: { under: 19, amount: 8 } },
        url: "https://www.hrm.org/events/exquisite-patterns-meditation-under-the-dome/",
        tip: "For adults and teens. Museum entry covers it ($8 ages 13–18 at standard rate). Register ahead and confirm early entry.",
        evidence: "Dec 29 check. The event page and https://www.hrm.org/calendar/ list 10:30 am both days. " +
          "The 30-minute program takes place before the museum opens and is included with admission. " +
          "Standard adult and youth admission: https://www.hrm.org/plan-your-visit/. " +
          "Capacity and late admission for this program are unconfirmed.",
      });
    }
    add("sound", "2027-01-08", 1020, 180, {
      place: museum, title: "Explore Aquatic Sound Journey beneath Maya Lin’s sculpture",
      kinds: ["live_music"], selfPaced: true, lateEntry: true, price: { free: true },
      url: "https://www.hrm.org/events/free-first-fridays-aquatic-sound-journey/",
      tip: "Check last entry and Daniel Lauter’s set time. Sketch or browse the galleries during the free 5–8pm program.",
      evidence: "Dec 26 recheck. The museum’s free 5–8 pm gallery program invites visitors to sit and listen, draw or browse exhibitions. " +
        "The listing gives the program window without an individual set time or capacity. https://www.hrm.org/free-first-fridays/",
    });
    // The January calendar and the sound program confirm the sketch workshop that Friday.
    add("hrm-sketch", "2027-01-08", 1050, 120, {
      place: museum, title: "Sketch the river and gallery art with Carolina Amarillo",
      kinds: ["art"], selfPaced: true, lateEntry: true, price: { free: true },
      url: "https://www.hrm.org/calendar/",
      tip: "Free lobby drop-in in English and Spanish, 5:30–7:30pm. Check space before you go.",
      evidence: "Dec 26 recheck. The museum calendar lists Stop In and Sketch on Friday Jan 8, 2027 from 5:30 to 7:30 pm. " +
        "The workshop page describes a free bilingual lobby drop-in for general audiences but has a year typo. " +
        "https://www.hrm.org/events/stop-in-and-sketch/",
    });
    add("pigment", "2027-01-10", 780, 180, {
      place: museum, title: "Mix paint from plants and minerals with Patricia Miranda",
      kinds: ["art"], admission: "ticket", price: { min: 15, currency: "USD" },
      url: "https://www.hrm.org/events/origins-of-color-painting-with-nature/",
      tip: "Head to the Greene Education Center. Materials come with museum entry. Check remaining spaces first.",
      evidence: "Museum lists a 1–4 pm workshop. Adult admission at https://www.hrm.org/plan-your-visit/",
    });
    // Each row is a distinct show. Recorded music must not match a live band request.
    const laser = (day: string, start: number, slug: string, artist: string, minutes: number) =>
      add(slug, day, start, minutes, {
        place: museum, title: "Watch a planetarium laser show set to " + artist,
        kinds: ["museums", "art"], admission: "ticket", lateEntry: false, price: { min: 25, currency: "USD" },
        url: "https://www.hrm.org/events/planetarium-laser-show-" + slug + "/",
        tip: "Arrive before showtime. Museum entry included until 5pm. Ages 3–18 and members $16. Check seats and laser sensitivity notice.",
        evidence: "Festival schedule at https://www.hrm.org/events/planetarium-laser-show-festival-2026-2027/. No late entry per https://www.hrm.org/planetarium/.",
      });
    for (const day of ["2026-12-24", "2026-12-26"]) {
      // Dec 19 check. Holiday Magic alternates with the longer Nutcracker program.
      for (const start of [690, 840]) laser(day, start, "holiday-magic", "Holiday Magic", 30);
      for (const start of [750, 930]) laser(day, start, "nutcracker-fantasy", "Nutcracker Fantasy", 36);
    }
    for (const day of ["2026-12-27", "2027-01-02"]) {
      laser(day, 690, "laser-beyonce", "Beyoncé", 55);
      laser(day, 750, "laser-the-weeknd", "The Weeknd", 53);
      laser(day, 930, "laser-bruno-mars", "Bruno Mars", 49);
      laser(day, 1020, "laser-bad-bunny", "Bad Bunny", 56);
    }
    for (const day of ["2026-12-28", "2027-01-03"]) {
      laser(day, 690, "laser-abba", "ABBA", 54);
      laser(day, 750, "laser-queen", "Queen", 53);
      laser(day, 930, "laser-bowie", "David Bowie", 54);
      laser(day, 1020, "laser-prince", "Prince", 55);
    }
    laser("2026-12-29", 690, "laser-taylor-swift", "Taylor Swift", 55);
    laser("2026-12-29", 750, "laser-billie-eilish", "Billie Eilish", 56);
    laser("2026-12-29", 930, "laser-bieber", "Justin Bieber", 32);
    laser("2026-12-30", 690, "sgt-peppers-laser-light-show", "Sgt. Pepper’s", 50);
    laser("2026-12-30", 750, "laser-rolling-stones", "The Rolling Stones", 58);
    laser("2026-12-30", 930, "laser-elton-john", "Elton John", 55);
    laser("2026-12-31", 690, "laser-doors-hendrix", "The Doors and Jimi Hendrix", 55);
    laser("2026-12-31", 750, "laser-gorillaz", "Gorillaz", 54);
    laser("2026-12-31", 930, "lazirvana-nirvana", "Nirvana", 54);
  }
  if (!area || area === "irvington") {
    // The library's calendar pin at 12 South Astor Street.
    add("irvington-tabletop", "2027-01-05", 18 * 60 + 30, 135, {
      place: { name: "Irvington Public Library", lat: 41.0396, lon: -73.8727 },
      title: "Play Codenames or Wingspan at Irvington’s board game night",
      kinds: ["games"], forAdults: true, selfPaced: true, admission: "walk_in", price: { free: true },
      url: "https://irvingtonlibrary.libcal.com/event/15876532",
      tip: "Adults only. No registration. Bring a game or pick one in the Martucci Program Room. Check for room at a table.",
      evidence: "Dec 30 check. The Jan 5 calendar entry invites adults and seniors to stop by from 6:30 to 8:45 pm and lists both games. " +
        "The library confirms free entry, adults only, and no registration at https://irvingtonlibrary.org/. Table space is unconfirmed.",
    });
  }
  if (!area || area === "white_plains") {
    add("wcec-game-night", "2027-01-15", 18 * 60 + 30, 210, {
      place: { name: "Westchester Community for Ethical Culture", lat: 40.988593, lon: -73.745883 },
      title: "Join a board-game table at White Plains Game Night",
      kinds: ["games"], minAge: 0, selfPaced: true,
      url: "https://www.meetup.com/westchester-community-for-ethical-culture/events/317553993/",
      tip: "Learn a strategy or word game at 7 Saxon Woods Rd. All ages. RSVP and check cost and the current date before leaving.",
      evidence: "Dec 28 check. The host's occurrence and group calendar show Jan 15, 6:30–10 pm, superseding older Jan 8 cross-posts. " +
        "Visitors can bring games or learn at a table. RSVP helps with headcount. Entry cost, space and late arrival are unconfirmed. " +
        "Address and directions pin: https://ethicalsocietywestchester.org/contact-us/",
    });
    const place = { name: "Emelin Theatre", lat: 40.9492597, lon: -73.7340167 };
    // Only the five individual performance pages checked Dec 19. The season
    // overview lists both times together and cannot verify a sixth session.
    for (const day of ["19", "20", "23"]) {
      for (const start of day === "23" ? [810] : [810, 1020]) {
        const slot = start === 810 ? "130pm" : "5pm";
        add("nutcracker-dream", "2026-12-" + day, start, 90, {
          place, title: "Nutcracker Dream", kinds: ["theatre"], admission: "ticket",
          price: { min: 30, max: 59, currency: "USD" },
          url: `https://emelin.org/event/nutcracker-dream-dec-${day}-2026-${slot}/`,
          tip: "See Ballet des Amériques perform the 90-minute ballet at 153 Library Lane. Check seats for this exact show before leaving.",
          evidence: "Emelin performance page lists 90 minutes, $30–$59 and a low-ticket alert. No seat count confirmed.",
        });
      }
    }
    add("darlene-love", "2026-12-19", 1200, 120, {
      place: { name: "Tarrytown Music Hall", lat: 41.07669, lon: -73.85879 },
      title: "Darlene Love: Love For The Holidays", kinds: ["live_music"], admission: "ticket",
      price: { min: 76, max: 116, currency: "USD" },
      url: "https://tickets.tarrytownmusichall.org/eventperformances.asp?evt=3225",
      tip: "Hear Darlene Love at 13 Main St. Check seats for everyone, including kids. The listed prices include fees.",
      evidence: "Hall lists $76–$116 and tickets for all ages. OSM way 608735058. Promoter lists 8–10 pm at https://musicwb.squarespace.com/venues/2026/12/19/darlene-love-love-for-the-holidays-tarrytown-music-hall-121926",
    });
    for (const day of ["2027-01-22", "2027-01-23"]) add("chorus", day, 1170, 90, {
      place, title: "Hear Mamaroneck Community Chorus with a live band", kinds: ["live_music"],
      price: { min: 35, currency: "USD" }, admission: "ticket",
      url: "https://emelin.org/event/mamaroneck-community-chorus-5/",
      tip: "Check seats for the right night. The performance is being filmed.",
      evidence: "Emelin calendar, both nights 7:30–9 pm. Building at 153 Library Lane, OSM way 783373050.",
    });
    add("green-river", "2027-01-30", 1200, 120, {
      place, title: "Hear Green River play Creedence Clearwater Revival", kinds: ["live_music"],
      price: { min: 41, max: 53, currency: "USD" }, admission: "ticket",
      url: "https://emelin.org/event/green-river/",
      tip: "Check seats and ticket fees for the tribute set at 153 Library Lane.",
      evidence: "Venue calendar lists the band from 8 to 10 pm.",
    });
  }
  return rows;
}
