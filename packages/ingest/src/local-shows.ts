import { addEastVillageShows } from "./east-village-shows.js";
import { winterPrograms } from "./winter-programs.js";
import { neighborhoodGigs } from "./neighborhood-gigs.js";
import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";
import { filmForumFilms } from "./film-forum-films.js";
import { westchesterFilms } from "./westchester-films.js";
import { metrographFilms } from "./metrograph-films.js";

const ZONE = "America/New_York";
type Listing = Omit<EventInput, "id" | "start" | "end">;

/** Dated programs checked Dec 15–20, 2026. No ticket inventory or late entry is implied. */
export function localShows(now: Date, area?: string): EventInput[] {
  const events: EventInput[] = [...westchesterFilms(now, area), ...metrographFilms(now, area), ...filmForumFilms(now, area)];
  function show(key: string, date: string, open: number, close: number | null, listing: Listing) {
    const start = fromLocal(date, open, ZONE);
    const end = close === null ? null : fromLocal(date, close, ZONE);
    // When only the advertised start or doors are known, stop listing it at that time.
    if (now >= (end ?? start)) return;
    events.push({
      ...listing, id: `show:${key}:${date}:${open}`, start: start.toISOString(), end: end?.toISOString() ?? null,
    });
  }

  if (area === undefined || area === "new_rochelle") {
    // NoMa Social is inside Hotel NoMa at 1 Radisson Plaza. Hotel pin:
    // https://www.addressschool.com/company/2371781/hotel-noma-trademark-collection-by-wyndham
    const noma = { name: "NoMa Social", lat: 40.9139654, lon: -73.7779417 };
    for (const [day, source] of [
      ["07", "317880720/"],
      ["14", "317962000/?eventOrigin=group_upcoming_events"],
      ["21", "zgvqptykccbcc/?eventOrigin=group_upcoming_events"],
    ]) {
      show("noma-salsa-lesson", `2027-01-${day}`, 20 * 60, 21 * 60, {
        place: noma, title: "Take a salsa On2 lesson at NoMa Social",
        kinds: ["sports", "nightlife"], atBar: true, minAge: 21, lateEntry: false, price: { free: true },
        url: `https://www.meetup.com/salsa-398/events/${source}`,
        tip: "Beginner On2 with Audrey or intermediate with Nelson Flores. Listed 21+. Call 914-439-4532 to confirm age and class space.",
        evidence: "Dec 29 check. The organizer lists two free 8–9 pm lessons, followed by a separate DJ social, and provides a reservations phone. Class space, walk-in and late entry are unconfirmed. The listing at https://stepoutsocials.com/event-salsa-thursdays-ny1-143 gives 21+ for Salsa Thursdays.",
      });
    }

    // 1987 Palmer Avenue, Larchmont. Address match from the US Census Geocoder.
    for (let day = 5; day <= 23; day++) {
      const weekday = new Date(Date.UTC(2027, 0, day)).getUTCDay();
      if (weekday < 2) continue;
      show("mag-chasing-horizons", `2027-01-${String(day).padStart(2, "0")}`, 12 * 60, 17 * 60, {
        place: { name: "Mamaroneck Artists Guild", lat: 40.931134, lon: -73.761033 },
        title: "Compare landscapes at Chasing the Horizons in Larchmont",
        kinds: ["art"], programCategory: "gallery", price: { free: true }, selfPaced: true, lateEntry: true,
        url: "https://www.mamaroneckartistsguild.org/",
        tip: "At 1987 Palmer Ave, pick a realistic landscape and an abstract one. See how each artist makes the horizon feel far away.",
        evidence: "Dec 29 check. The Guild posts a Jan 5 reopening, Jan 5–23 exhibition and Tue–Sat noon–5 gallery hours. " +
          "Its ArtsWestchester listing marks the exhibition free and describes realistic and abstract landscapes. " +
          "https://artswestchester.org/events/chasing-the-horizon-exploring-the-landscape/",
      });
    }
  }

  if (area === undefined || area === "bronxville") {
    // 2 Station Plaza, Bronxville capture, OpenStreetMap node 12179324756.
    show("whistling-rail-nye", "2026-12-31", 22 * 60 + 30, null, {
      place: { name: "Whistling Rail", lat: 40.9413164, lon: -73.8351202 },
      title: "Hear the live band at Whistling Rail’s New Year’s Eve party",
      kinds: ["live_music", "nightlife"], atBar: true,
      price: { min: 5, currency: "USD" },
      url: "https://www.bxvlcoffeehouse.com/artist-exposition.html",
      tip: "Find the station’s north lantern. $5 cover, drinks extra. 10:30pm to past midnight. Call 914-600-8139 to check entry.",
      evidence: "Dec 26 check. The operator lists Dec 31 at 10:30 pm to past midnight, a $5 band cover and optional paid cocktails until midnight. Finish, age rules, door terms and late entry are unconfirmed. Entrance and phone at https://www.bxvlcoffeehouse.com/whistling-rail.html",
    });

    // 999 Wilmot Road, venue pin from https://westchester.kidsoutandabout.com/content/jcc-mid-westchester-jccmw
    show("jcc-j-singers", "2027-01-07", 16 * 60, 17 * 60 + 30, {
      place: { name: "JCC Mid-Westchester", lat: 40.982895, lon: -73.777847 },
      title: "Request a song and sing with live piano at J-Singers",
      kinds: ["live_music"], forAdults: true, admission: "reservation",
      price: { min: 18, currency: "USD" },
      url: "https://jccmw.org/event/j-singers-5/",
      tip: "Try solo karaoke or music trivia. Listed for adults 55+. Check eligibility and space with JCC before registering.",
      evidence: "Dec 25 check. JCC lists a 4–5:30 pm session, $18 drop-in rate and registration link, without confirming capacity or walk-up admission. Adult 55+ calendar: https://jccmw.org/events/category/adult-event/day/2027-01-07/",
    });

    // 1 Library Plaza. Pin from https://www.latlong.net/poi/new-rochelle-public-library-510648
    const nrpl = { name: "New Rochelle Public Library", lat: 40.9097454, lon: -73.7825150 };
    show("nrpl-nutcracker", "2026-12-28", 660, 705, {
      place: nrpl, title: "Sing in English and Spanish at Musiquita’s tap-dance Nutcracker",
      kinds: ["live_music", "theatre"], forKids: true, audienceMaxAge: 11, lateEntry: false,
      url: "https://www.newrochellelibrary.org/event/childrens-winter-vacation-nutcracker-tap-dance-special-80897",
      tip: "Ages 3–11. Arrive early at Ossie Davis Theater. First come, limited space. Call 914-813-3716 to check cost.",
      evidence: "Checked Dec 21. NRPL lists bilingual singing, tap, piano and violin Dec 28 from 11 to 11:45 am. No price stated.",
    });
    show("nrpl-turtle", "2026-12-30", 660, 705, {
      place: nrpl, title: "Dance through bubbles with Mr. Matt at Turtle Dance Music",
      kinds: ["live_music", "comedy"], forKids: true, lateEntry: false,
      url: "https://www.newrochellelibrary.org/event/childrens-winter-vacation-turtle-dance-music-80922",
      tip: "Ages 2+. Autism-friendly show at Ossie Davis Theater. First come, arrive early. Call 914-813-3716 to check cost.",
      evidence: "Checked Dec 21. NRPL lists the music, dance and comedy performance Dec 30 from 11 to 11:45 am. No price stated.",
    });

    // The library's pin for 530 Colonial Ave: https://www.pelhamlibrary.org/locations/pelham-library/
    const pelhamLibrary = { name: "Town of Pelham Public Library", lat: 40.9023929, lon: -73.814167 };
    show("pelham-winter-animals", "2026-12-30", 15 * 60, 16 * 60, {
      place: pelhamLibrary, title: "Meet Animal Embassy’s animals and learn how they spend winter",
      kinds: ["books"], lateEntry: false,
      url: "https://www.pelhamlibrary.org/programs/preparing-for-winter-with-animal-embassy/",
      tip: "Find out which animals hibernate or store food. Call 914-738-1234 to check cost, registration and space.",
      evidence: "Checked Dec 23. Pelham Public Library lists Preparing for Winter with Animal Embassy Dec 30, 3–4 pm. No price, capacity, age limit or late-entry policy stated.",
    });
    show("pelham-noon-years-eve", "2026-12-31", 11 * 60, 12 * 60 + 30, {
      place: pelhamLibrary, title: "Color and count down to noon at Pelham Library’s New Year’s Eve party",
      kinds: ["festivals", "art"], forKids: true, lateEntry: false,
      url: "https://www.pelhamlibrary.org/programs/noon-years-eve-2/",
      tip: "Color a page, then count down at noon with hats and noisemakers. Call 914-738-1234 to check cost and entry.",
      evidence: "Checked Dec 23. The library lists a family program Dec 31, 11 am–12:30 pm, with a noon countdown. No price, capacity or admission terms stated. https://www.pelhamlibrary.org/programs/2026-12-31/",
    });
  }

  if (area === undefined || area === "yonkers") {
    show("philipse-yoga", "2026-12-20", 630, 705, {
      place: { name: "Philipse Manor Hall", lat: 40.93556, lon: -73.89972 },
      title: "Try Hatha yoga with Berto in the Gothic Chamber",
      kinds: ["sports"], admission: "reservation", lateEntry: false, price: { min: 18, currency: "USD" },
      url: "https://www.philipsemanorhall.com/programs-and-events/morning-hatha-yoga-12-20-2026",
      tip: "Register first for the beginner-friendly 75-minute class at 29 Warburton Ave. Check space and what to bring.",
      evidence: "Museum requires registration at $18 per person. Instructor lists 10:30–11:45 am ET at https://neem-dewji.offeringtree.com/schedule/66593560-8946-4042-ad73-5ce4a9898908_1797780600",
    });

    // Dec 21 check. 1500 Central Park Ave, Yonkers (Bronxville capture, OSM node 6670887082).
    // YPL lists an adult audience without specifying a minimum age or entry terms.
    const will = { name: "Grinton I. Will Library", lat: 40.9513524, lon: -73.8445525 };
    const activityStation = (day: Date, key: string, title: string, url: string) => {
      const date = day.toISOString().slice(0, 10);
      const weekday = day.getUTCDay();
      const open = weekday === 0 ? 720 : weekday === 4 ? 600 : 540;
      const close = weekday >= 1 && weekday <= 4 && date !== "2026-12-31" ? 1200 : 1020;
      show(key, date, open, close, {
        place: will, title, kinds: ["art", "books"], forKids: true,
        childProgram: { supervisionUnder: 9 }, selfPaced: true, lateEntry: true, admission: "walk_in", url,
        tip: "Kids’ Activity Station. Under 9s need a caregiver aged 13+. School in session? School-aged kids need written permission.",
        evidence: "Dec 27 check. YPL lists the drop-in crafts and seek-and-find during library visits, with no price stated. " +
          "Branch hours: https://www.ypl.org/grinton-i-will-library. Holiday hours: https://www.ypl.org/node/39149. " +
          "Supervision: https://www.ypl.org/policies/policy-use-childrens-departments.",
      });
    };
    for (let day = 27; day <= 31; day++) {
      activityStation(new Date(Date.UTC(2026, 11, day)), "will-winter-wonderland",
        "Make holiday crafts and try the seek-and-find at Will Library",
        "https://www.ypl.org/event/winter-wonderland-holiday-activity-station-121815");
    }
    for (let day = 2; day <= 31; day++) {
      if (day === 18) continue; // Martin Luther King Jr. Day branch closure.
      activityStation(new Date(Date.UTC(2027, 0, day)), "will-hibernation-station",
        "Make winter-animal crafts and try the seek-and-find at Will Library",
        "https://www.ypl.org/event/hibernation-station-activities-124373");
    }
    // Dec 23 check. Each school-break session has its own YPL calendar entry.
    const willKids = {
      place: will, forKids: true, childProgram: { supervisionUnder: 9 }, lateEntry: false,
      evidence: "YPL lists a kids’ program from 2:30 to 3:30 pm. No registration. No price stated. " +
        "Under 9s need a caregiver aged 13+ per https://www.ypl.org/policies/policy-use-childrens-departments",
    } as const;
    const storytime = "Children’s Storytime Rug";
    const visit = (room: string) =>
      `${room}. No registration. Under 9s need a caregiver aged 13+. Call 914-771-9616 to check cost and space.`;
    // Registration for the entire series ends at the first session's start.
    show("will-wind-car", "2026-12-28", 840, 930, {
      place: will, title: "Build a wind-powered car with iCamp",
      kinds: ["games"], forKids: true, minAge: 7, audienceMaxAge: 12, childProgram: { supervisionUnder: 9 },
      admission: "reservation",
      url: "https://www.ypl.org/event/stem-workshops-kids-icamp-123003",
      tip: "Ages 7–12. Register for the series by 2pm. Will Conference Room. Under 9s need a caregiver aged 13+. Check price and space.",
      evidence: "YPL lists the first session Dec 28, 2–3:30 pm, with series registration ending at 2 pm. No price stated. " +
        "Supervision: https://www.ypl.org/policies/policy-use-childrens-departments",
    });
    for (const [day, id] of [
      ["2026-12-26", "122297"], ["2026-12-29", "122298"], ["2027-01-02", "122299"],
    ] as const) {
      show("will-puzzles", day, 870, 930, {
        ...willKids, title: "Team up on puzzles or pick a board game with the kids", kinds: ["games"],
        url: "https://www.ypl.org/event/vacation-puzzle-palooza-board-games-puzzles-will-" + id,
        tip: visit(storytime),
      });
    }
    show("will-lego", "2026-12-30", 870, 930, {
      ...willKids, title: "Build with the library’s LEGO bricks and put your creation on display", kinds: ["games"],
      url: "https://www.ypl.org/event/vacation-lego-club-will-122301",
      tip: visit(storytime),
    });
    show("will-crafts", "2026-12-31", 870, 930, {
      ...willKids, title: "Make New Year’s Eve crafts with the kids", kinds: ["art"],
      url: "https://www.ypl.org/event/new-years-eve-crafternoon-will-122302",
      tip: visit("Children’s Room"),
    });
    show("will-guitar", "2026-12-21", 18 * 60, 19 * 60 + 30, {
      place: will, title: "Bring your guitar to an adult jam at Will Library",
      kinds: ["live_music"], forAdults: true, lateEntry: false,
      url: "https://www.ypl.org/event/strings-attached-guitar-group-122334",
      tip: "Your own guitar is required. Trade techniques in Will Auditorium. Call 914-771-9616 to check cost and entry.",
      evidence: "Yonkers Public Library lists Strings Attached Guitar Group for adults from 6 to 7:30 pm. Bring your own instrument.",
    });
    show("will-timeless-trivia", "2026-12-30", 14 * 60 + 15, 16 * 60 + 30, {
      place: will, title: "Join Timeless Trivia’s adult team tournament at Will Library",
      kinds: ["games"], forAdults: true, lateEntry: false,
      url: "https://www.ypl.org/event/timeless-trivia-122323",
      tip: "Lower lobby: arrive 2:15 for the 2:30 start. Teams max four; bring one or join there. Call 914-771-9616 for cost/space.",
      evidence: "Dec 23 check. YPL lists adults/55+, arrivals at 2:15 for a 2:30 tournament, teams up to four and no registration required.",
    });
    show("will-ukulele", "2027-01-11", 12 * 60 + 45, 14 * 60 + 45, {
      place: will, title: "Bring your ukulele to an adult jam at Will Library",
      kinds: ["live_music"], forAdults: true, lateEntry: false,
      url: "https://www.ypl.org/event/ukulele-monthly-meetup-122312",
      tip: "Your own ukulele is required. Beginners welcome in the Will Teen Area. Call 914-771-9616 to check cost and entry.",
      evidence: "Yonkers Public Library lists the adult Ukulele Monthly Meetup from 12:45 to 2:45 pm. Bring your own instrument.",
    });
    show("will-jazz-rehearsal", "2027-01-06", 18 * 60, 20 * 60, {
      place: will, title: "Hear Will Library’s 17-piece jazz band rehearse",
      kinds: ["live_music"], forAdults: true, selfPaced: true,
      url: "https://www.ypl.org/event/library-jazz-band-rehearsal-120863",
      tip: "Listen for saxes, trumpets and trombones in Will Auditorium. Doors at 5:30pm. Call 914-771-9616 about cost and entry.",
      evidence: "Dec 27 check. YPL’s on-site adult listing invites listeners to the rehearsal, with doors at 5:30 pm and music from 6 to 8 pm. " +
        "No price, seat availability or admission after the start published.",
    });
    // Match the library’s babies/toddlers audience for discovery using its 0–5 Storytime Rug band.
    // https://www.ypl.org/event/storytime-will-92083
    show("will-robert-guitar", "2027-01-08", 675, 705, {
      place: will, title: "Move to live music with Robert the Guitar Guy at Will Library",
      kinds: ["live_music"], forKids: true, childProgram: { supervisionUnder: 9 }, audienceMaxAge: 5, lateEntry: false,
      url: "https://www.ypl.org/event/live-will-robert-guitar-guy-116792",
      tip: "Babies and toddlers: join in at the Children’s Storytime Rug. No registration. Call 914-771-9616 to check cost and space.",
      evidence: "Dec 27 check. YPL lists live music and movement for babies and toddlers at 11:15–11:45 am, with no registration. " +
        "Price and space not stated. Supervision: https://www.ypl.org/policies/policy-use-childrens-departments",
    });

    // Dec 18 check. West Center Church parcel 5.-5630-1 (EPSG:2260, 673755 E, 769684 N).
    // https://www.yonkersny.gov/DocumentCenter/View/16027/2026-Tentative-Assessment-Roll-Section-8-PDF#page=373
    show("west-center-opera", "2026-12-20", 14 * 60, 16 * 60, {
      place: { name: "West Center Church", lat: 40.944565, lon: -73.842487 },
      title: "Hear Verdi and join the Christmas carol sing",
      kinds: ["live_music"], minAge: 0, price: { free: true },
      url: "https://www.eventbrite.com/e/christmas-at-the-opera-tickets-2006677414164",
      tip: "Christmas at the Opera with Kelly Guerra Sedgwick, 101 Pondfield Rd West. Donations optional. Check entry at 914-337-3829.",
      evidence: "West Center Church lists a free all-ages concert and carol sing on Dec 20 from 2 to 4 pm.",
    });

    // 92 Main Street, Westchester KidsOutAndAbout venue directory. A brewery: a listing that states
    // no age is a question for a party with a minor (atBar), as it would be at the bar itself.
    const place = { name: "Yonkers Brewing Co.", lat: 40.934397, lon: -73.902822 };
    const base = "https://www.yonkersbrewing.com/event-details-registration/";
    show("drag", "2026-12-18", 20 * 60, 23 * 60, {
      place, atBar: true, title: "Catch Angel Elektra and Shay D’Pines on drag night",
      kinds: ["theatre", "nightlife"], admission: "reservation", price: { free: true },
      url: base + "drag-show-with-angel-elektra-shay-dpines-2",
      tip: "RSVP for a two-hour table. Late cancellations or no-shows cost $20 per guest. Check age rules.",
      evidence: "Yonkers Brewing lists free admission, table bookings and a Friday drag show from 8 to 11 pm.",
    });
    show("cutlass", "2026-12-19", 20 * 60, 23 * 60, {
      place, atBar: true, title: "Dance to DJ Frankie Cutlass’s Christmas freestyle set",
      kinds: ["nightlife"], minAge: 0, admission: "ticket", price: { min: 20, max: 50, currency: "USD" },
      url: base + "freestyle-christmas-party-with-dj-frankie-cutlass",
      tip: "Doors at 7, records at 8. Pick general admission or a VIP table and check the final ticket fees.",
      evidence: "All ages. The ticket page lists $20 to $50, with music starting an hour after doors.",
    });
    show("aspen", "2026-12-20", 12 * 60, 15 * 60, {
      place, atBar: true, title: "Wear your ski gear to a daytime DJ party with snow machines",
      kinds: ["nightlife"], minAge: 0, admission: "reservation", price: { free: true },
      url: base + "aspen-ski-party",
      tip: "The Aspen party runs from noon to 3. RSVP for entry and arrive early if you want a table.",
      evidence: "Free all-ages ski party. The venue asks for RSVPs but does not hold seats.",
    });
    show("icing", "2026-12-22", 19 * 60, 21 * 60, {
      place, atBar: true, title: "Decorate four sugar cookies with Andy Ortega",
      kinds: ["art", "food"], admission: "ticket", price: { min: 44.65, currency: "USD" },
      url: base + "holiday-cookie-decorating-class-with-andy-ortega",
      tip: "Try icing snowflakes and mittens from scratch. Beginners welcome. Check age rules and book one of 26 seats.",
      evidence: "Two-hour cookie class. Listed seat price $40 plus $3.56 tax and a $1.09 ticket fee.",
    });
    show("vinyl", "2026-12-26", 20 * 60, 23 * 60, {
      place, atBar: true, title: "Dance to three decades of vinyl with DJ Vinnie Campisi",
      kinds: ["nightlife"], minAge: 0, admission: "reservation", price: { free: true },
      url: base + "vinyl-night-with-dj-vinnie-campisi-1",
      tip: "Doors at 7 for an 8 pm set of freestyle and ’70s to ’90s records. An RSVP won’t hold a table.",
      evidence: "Free all-ages vinyl night. The venue requests RSVPs and does not reserve tables with them.",
    });
    show("noon-year", "2026-12-31", 12 * 60, 15 * 60, {
      place, atBar: true, title: "Count down to a 2 pm New Year’s Eve keg drop with the kids",
      kinds: ["festivals"], admission: "reservation", minAge: 0, forKids: true, price: { free: true },
      url: base + "family-noon-years-eve-1",
      tip: "Free entry. Reserve for the 2pm keg drop. Cancellations within 24 hours and no-shows cost $20 per guest.",
      evidence: "Dec 27 check. The brewery lists an all-ages noon–3 pm family event with the countdown at 2 pm. Its linked booking page " +
        "https://toast.app/r/yonkersbrewing/experiences/santa-brunch confirms free entry and a $20 per-guest late cancellation or no-show fee. " +
        "Table availability and entry after noon are unconfirmed.",
    });
    // One ticket covers all seven countdowns. A shorter visit can catch the
    // first one, but the listing gives no assurance of entry after 6 pm.
    show("every-midnight", "2026-12-31", 18 * 60, 25 * 60 + 30, {
      place, atBar: true, title: "Catch Italy’s 6 pm countdown with DJ Panda in Yonkers",
      kinds: ["nightlife", "festivals"], selfPaced: true, admission: "ticket", price: { min: 11.16, currency: "USD" },
      url: base + "new-years-eve-every-midnight-in-yonkers-1",
      tip: "Pick the evening event. $11.16 with fees covers seven countdowns, no table. Check age rules before booking.",
      evidence: "Yonkers Brewing lists a $10 cover, $0.89 sales tax and $0.27 service fee. Italy at 6 pm, Ireland at 7 pm, Portugal at 8 pm.",
    });
    // Dec 16 check. Only the dated class, even though the organizer mentions a series.
    show("pilates", "2027-01-05", 1080, 1140, {
      place, atBar: true, title: "Take Sheila’s 45-minute mat Pilates class at Yonkers Brewing",
      kinds: ["sports"], minAge: 18, admission: "ticket", price: { min: 28, currency: "USD" },
      url: "https://www.eventbrite.com/e/pilates-pints-fresh-start-strong-core-tickets-2005825688630",
      tip: "Doors at 5:50. Bring ID and check mat requirements and ticket fees. Ages 18+ for class, 21+ for beer.",
      evidence: "https://www.yonkersbrewing.com/events lists $28 for the 6–7 pm event. Eventbrite confirms ages 18+ and doors.",
    });
    show("drag-race-premiere", "2027-01-08", 19 * 60, 23 * 60, {
      place, atBar: true, title: "Join Angel Elektra and Shay D’Pines for a Drag Race watch party",
      kinds: ["nightlife"], admission: "reservation", selfPaced: true, price: { free: true },
      url: "https://toast.app/r/yonkersbrewing/experiences/drag-show-with-angel-elektra-shay-d-pines",
      tip: "Free entry. Reserve a table. $20 per guest for no-show or cancellation within 24h. Call 914-226-8327 about age rules.",
      evidence: "Dec 28 check. Yonkers Brewing’s booking lists the hosted watch party from 7–11 pm, free entry, and tables held " +
        "for two hours. The $20 per-guest cancellation fee applies to no-shows or cancellations under 24 hours. " +
        "The venue does not publish age rules, a specific screening start, seats or late admission.",
    });
    show("westford", "2027-01-09", 19 * 60, 19 * 60 + 50, {
      place, atBar: true, title: "Watch John Westford perform close-up magic at your table",
      kinds: ["theatre", "comedy"], admission: "ticket", price: { min: 27.90, currency: "USD" },
      url: base + "the-magic-of-john-westford-1",
      tip: "Only 25 seats in the speakeasy. Check age limits before booking this 50-minute show.",
      evidence: "The venue lists a $25 ticket, $2.22 tax and $0.68 in fees.",
    });
    show("latin-disco", "2027-01-10", 12 * 60, 16 * 60, {
      place, atBar: true, title: "Catch Soul Minister’s Latin disco set over brunch",
      kinds: ["food", "nightlife"], minAge: 0, admission: "reservation", selfPaced: true,
      url: base + "latin-disco-brunch-with-dj-soul-minister",
      tip: "Brunch starts at 11:30, DJ Soul Minister at noon. Check prices and book a table. All ages, 21+ to drink.",
      evidence: "Dec 20 check. Yonkers Brewing invites guests of all ages to choose a table time. DJ plays noon to 4 pm. No price listed.",
    });
    show("dowdy", "2027-01-15", 20 * 60 + 30, 23 * 60, {
      place, atBar: true, title: "Join Tray Dowdy for three comics and DJ JoJo",
      kinds: ["comedy", "nightlife"], admission: "ticket", price: { min: 25, max: 50, currency: "USD" },
      url: base + "comedy-brew",
      tip: "Doors at 7 for first-come seating, comedy at 8:30. VIP costs $200 for four. Check fees and age rules.",
      evidence: "The brewery lists $25 general admission or a four-seat VIP table at $50 per person.",
    });
    show("zacrichh-rnb", "2027-01-22", 20 * 60, 23 * 60, {
      place, atBar: true, title: "Dance to DJ Zacrichh’s R&B set",
      kinds: ["nightlife"], admission: "reservation", selfPaced: true, price: { free: true },
      url: base + "r-b-night-ii-with-dj-zacrichh",
      tip: "Doors at 7, DJ at 8. RSVP for free entry. Seating is booked separately. Call 914-226-8327 to check age rules.",
      evidence: "Dec 29 check. The venue posts free attendance with RSVP Jan 22, 8–11 pm, and doors at 7. " +
        "RSVPs do not hold seats; tables have a separate booking link. Age rules, seats and late admission are unconfirmed.",
    });
    for (const [date, day, bands, close] of [
      ["2027-01-23", "saturday", 5, 17], ["2027-01-24", "sunday", 7, 16],
    ] as const) {
      show("school-of-rock", date, 12 * 60, close * 60, {
        place, atBar: true, title: `Hear ${bands} Briarcliff Manor School of Rock bands play their season finale`,
        kinds: ["live_music"], minAge: 0, admission: "reservation",
        url: base + "school-of-rock-briarcliff-manor-season-end-show-" + day,
        tip: "The first student band starts as doors open at noon. RSVP and check the cover with the venue.",
        evidence: `The venue lists ${bands} student bands and an all-ages RSVP. No ticket price stated.`,
      });
    }

    // One Larkin Center, same Riverfront Library entrance as the venue guide.
    show("riverfront-bookmaking", "2027-01-06", 18 * 60, 19 * 60 + 45, {
      place: { name: "Riverfront Library", lat: 40.93621, lon: -73.90127 },
      title: "Make a book from recycled paper at Riverfront Library",
      kinds: ["art", "books"], forAdults: true, minAge: 19, admission: "reservation", lateEntry: false,
      price: { free: true }, url: "https://www.ypl.org/event/books-books-books-once-month-bookmaking-118572",
      tip: "Try a folded book using recycled paper. Supplies provided on the 4th floor. 19+. Check registration before leaving.",
      evidence: "Dec 28 check. The individual event lists Jan 6, 6–7:45 pm, supplied materials and eligibility over age 18. " +
        "Registration closes at 6 pm, with no seat or late admission confirmed. Free gallery programs: https://www.ypl.org/artgallery",
    });

    // Same pin as yonkers_riverfront_library at One Larkin Center. Use the branch’s Kids band
    // for discovery, up to 12: https://www.ypl.org/events/week/2026/04/07
    show("riverfront-music-zev", "2027-01-07", 675, 720, {
      place: { name: "Riverfront Library", lat: 40.93621, lon: -73.90127 },
      title: "Hear Zev play original kids’ music at Riverfront Library",
      kinds: ["live_music"], forKids: true, childProgram: { supervisionUnder: 9 }, audienceMaxAge: 12, lateEntry: false,
      url: "https://www.ypl.org/event/music-zev-114905",
      tip: "Original kids’ music in The Cove, 2nd floor. Call 914-375-7940 to check cost, entry and school-hours permission.",
      evidence: "Dec 27 check. YPL lists 11:15 am–noon for babies, toddlers and kids at One Larkin Center. " +
        "Price, registration and space not stated. Supervision and school-hours policy: https://www.ypl.org/policies/policy-use-childrens-departments",
    });
    // Dec 22 check. https://www.ypl.org/policies/policy-use-childrens-departments
    show("riverfront-zumba", "2026-12-28", 18 * 60, 18 * 60 + 45, {
      place: { name: "Riverfront Library", lat: 40.93621, lon: -73.90127 },
      title: "Try Zumba for Kids with Solyaris Ledesma",
      kinds: ["sports"], forKids: true, childProgram: { supervisionUnder: 9 }, lateEntry: false,
      url: "https://www.ypl.org/event/zumba-kids-122433",
      tip: "2nd-floor Community Room. Under 9s need a caregiver aged 13+. Call 914-375-7940 to check ages, cost and space.",
      evidence: "Yonkers Public Library lists a kids’ dance class on Dec 28 from 6 to 6:45 pm. No price or specific age range listed.",
    });

    // Hastings-on-Hudson falls within the Yonkers driving area. Pin at 583 Warburton Ave:
    // https://maps.roadtrippers.com/us/hastings-on-hudson-ny/food-drink/uncle-lefty-s
    show("leo-belsky", "2026-12-29", 19 * 60, 21 * 60, {
      place: { name: "Uncle Lefty’s", lat: 40.996193, lon: -73.882310 }, atBar: true,
      title: "Catch Leo Belsky + Friends in Hastings-on-Hudson",
      kinds: ["live_music"], price: { free: true },
      url: "https://www.uncleleftys.com/event/live-music-leo-belsky-friends/",
      tip: "Listen for Belsky’s mix of blues, rock and jazz. Call 914-231-5802 to check seating and age rules before heading out.",
      evidence: "Uncle Lefty’s lists free live music from 7 to 9 pm on Dec 29, 2026. https://www.uncleleftys.com/events/2026-12-29/",
    });

    // 4545 Independence Avenue, OSM way 277073240. Use the full dinner-and-show block.
    show("riverdale-temple-jazz", "2026-12-27", 18 * 60, 20 * 60 + 30, {
      place: { name: "Riverdale Temple", lat: 40.89172, lon: -73.91285 },
      title: "Hear the Jack Glottman Quartet play the American songbook",
      kinds: ["live_music"], admission: "reservation", lateEntry: false, price: { min: 25, currency: "USD" },
      url: "https://www.riverdaletemple.org/event/jazz-night_2026_1227.html",
      tip: "Register for $25. Light dinner at 6, jazz at 6:30 in the ballroom. Check space before heading over.",
      evidence: "Dec 26 check. Riverdale Temple lists a 6–8:30 pm event with dinner from 6–6:30, music at 6:30 and required $25 registration. No capacity or late entry stated.",
    });

    // 603 Fort Washington Avenue in the Yonkers drive capture. Jazz WaHi
    // explicitly welcomes listeners arriving during the jam.
    for (const date of ["2026-12-29", "2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"]) {
      show("kismat-jazz-jam", date, 19 * 60 + 30, 22 * 60, {
        place: { name: "Kismat Indian Restaurant", lat: 40.855244, lon: -73.937023 },
        title: "Drop in for the Jazz WaHi jam at Kismat",
        kinds: ["live_music"], selfPaced: true, lateEntry: true, price: { free: true },
        url: "https://www.jazzwahi.org/jazz-jam",
        tip: "Hear a rotating lineup with the house band. No cover or minimum. Call 212-795-8633 to check space.",
        evidence: `Dec 26 check. Jazz WaHi dates this jam ${date}, 7:30–10 pm: https://www.jazzwahi.org/events/. Its jam page confirms free attendance and says the music starts when you arrive. Venue contact: https://www.kismatrestaurant.com/contact`,
      });
    }

    // Riverdale is within the Yonkers capture. A fixed start makes no promise
    // of late admission, a free seat or a slot on the running order.
    for (const [date, slug] of [
      ["2026-12-15", "43wdyeazdzbdl25blefmbrfdd53b7m"],
      ["2026-12-22", "edan8m3c9k2nxwzjb4lfxg6g9fxl3m"],
    ] as const) {
      show("riverdale-open-mic", date, 21 * 60, 23 * 60 + 59, {
        place: { name: "An Beal Bocht Cafe", lat: 40.887373, lon: -73.904950 }, atBar: true,
        title: "Catch Eric Sullivan’s open mic in Riverdale",
        kinds: ["live_music", "nightlife"], url: "https://www.anbealbochtcafe.com/events-programs/" + slug,
        tip: "Listen from the café or ask about signing up. Call 718-884-7127 for the cover and door rules.",
        evidence: "Dated open mic at 445 W 238th Street, Bronx. Calendar at https://www.anbealbochtcafe.com/events-programs",
      });
    }

    const museum = { name: "Hudson River Museum", lat: 40.95422, lon: -73.89635 };
    // The museum also lists these four school-break weekdays at noon–4 pm.
    for (const date of [
      "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31",
      "2027-01-02", "2027-01-03",
    ]) {
      show("hrm-early-explorers", date, 720, 960, {
        place: museum, title: "Read and play with little kids at Early Explorers",
        // Designed for families with children up to five, not solo child visitors.
        kinds: ["museums", "games"], forKids: true, audienceMaxAge: 5, childProgram: { supervisionUnder: 6 }, selfPaced: true, lateEntry: true,
        admission: "ticket", price: { min: 15, currency: "USD" },
        url: "https://www.hrm.org/events/early-explorers/",
        tip: "With a caregiver: books and toys for ages 0–5 in the Greene Education Center. Entry $15 adults, $8 ages 3–18, free under 3.",
        evidence: "The museum's family calendar lists each date 12–4 pm: https://www.hrm.org/calendar/?audience=families. The program is a dedicated family play space for children up to five, included with general admission. Prices: https://www.hrm.org/plan-your-visit/",
      });
    }
    // Dec 25 recheck. Only use dates listed on the museum's family calendar.
    for (const date of [
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31",
      "2027-01-02", "2027-01-03", "2027-01-09", "2027-01-10", "2027-01-16", "2027-01-17", "2027-01-23",
    ]) {
      show("hrm-family-backpacks", date, 690, 960, {
        place: museum, title: "Try gallery bingo with a Hudson River Museum family backpack",
        kinds: ["museums", "art"], forKids: true, childProgram: {}, selfPaced: true, lateEntry: true,
        entryCutoff: fromLocal(date, 15 * 60, ZONE).toISOString(),
        admission: "ticket", price: { min: 15, currency: "USD" },
        url: "https://www.hrm.org/events/hike-the-hudson-backpacks/",
        tip: "Try a gallery bingo hunt. Check backpack stock before going. Adults $15, ages 3–18 $8. Return the kit by 4 pm.",
        evidence: "Family calendar https://www.hrm.org/calendar/?audience=families lists these dates. The museum gives 3 pm last checkout, 4 pm return and inclusion with general admission. Prices: https://www.hrm.org/plan-your-visit/",
      });
    }
    // Dec 16 calendar. Pick one project per day in the Greene Education Center.
    for (const date of ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-23", "2026-12-24"]) {
      show("creature-cabinet", date, 720, 1020, {
        place: museum, title: "Draw an imaginary insect for the museum’s cabinet of creatures",
        kinds: ["art", "museums"], selfPaced: true, admission: "ticket", price: { min: 15, currency: "USD" },
        url: "https://www.hrm.org/events/art-and-nature-workshop-cabinet-of-colorful-creatures/",
        tip: "Pick a silhouette in the Greene Education Center. Add your drawing to the lobby display. Designed for adults.",
        evidence: "Noon–5 pm at https://www.hrm.org/calendar/ with supplies included in museum entry per https://www.hrm.org/plan-your-visit/",
      });
    }
    for (const date of ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]) {
      show("nebula-ornament", date, 720, 960, {
        place: museum, title: "Make a glowing nebula ornament with the kids",
        kinds: ["art", "museums"], forKids: true, selfPaced: true, admission: "ticket", price: { min: 15, currency: "USD" },
        url: "https://www.hrm.org/events/family-studio-science-workshop-nebula-in-a-bubble-holiday-ornament/",
        tip: "Best for ages 4+. Find the Greene Education Center. Supplies included with admission. Ages 3–18 pay $8.",
        evidence: "The museum lists four noon–4 pm holiday science workshops. Admission and materials at https://www.hrm.org/plan-your-visit/",
      });
    }
    // Dec 20 calendar. A family audience and suggested age do not restrict entry.
    for (const date of ["2026-12-26", "2026-12-28", "2026-12-30", "2027-01-02"]) {
      show("holiday-lanterns", date, 720, 960, {
        place: museum, title: "Make a holiday lantern from a mason jar and tissue paper",
        kinds: ["art", "museums"], forKids: true, selfPaced: true, lateEntry: false,
        admission: "ticket", price: { min: 15, currency: "USD" },
        url: "https://www.hrm.org/events/family-art-workshop-holiday-lanterns/",
        tip: "Best for ages 4+. Find the Greene Education Center. Admission includes supplies. Adults $15, ages 3–18 $8.",
        evidence: "Noon–4 pm on the four listed dates at https://www.hrm.org/calendar/ with fees and materials at https://www.hrm.org/plan-your-visit/",
      });
    }
    // Dec 16 check. The museum lists a different program and running time each night.
    for (const [date, slug, minutes, artist] of [
      ["2026-12-29", "gaga", 54, "Lady Gaga"],
      ["2026-12-30", "floyd-the-wall", 55, "Pink Floyd’s The Wall"],
      ["2026-12-31", "zeppelin", 54, "Led Zeppelin"],
    ] as const) {
      show("laser-" + slug, date, 1020, 1020 + minutes, {
        place: museum, title: "Watch a planetarium laser show set to " + artist,
        kinds: ["museums", "art"], admission: "ticket", lateEntry: false, price: { min: 25, currency: "USD" },
        url: "https://www.hrm.org/events/planetarium-laser-show-laser-" + slug + "/",
        tip: "Arrive before showtime. Museum entry included until 5pm. Ages 3–18 and members $16. Check seats and laser sensitivity notice.",
        evidence: "Festival lists 5 pm shows, $25 general tickets and museum access until 5 pm. No late entry per https://www.hrm.org/planetarium/.",
      });
    }
    // The museum's dated calendar skips the two holiday weekends.
    for (const date of ["2026-12-19", "2026-12-20", "2027-01-09", "2027-01-10", "2027-01-16", "2027-01-17", "2027-01-23", "2027-01-24", "2027-01-30"]) {
      show("little-skywatchers", date, 690, 720, {
        place: museum, title: "Sing about stars under the planetarium dome with kids ages 3–6",
        kinds: ["museums", "theatre"], forKids: true, audienceMaxAge: 6, admission: "ticket", price: { min: 23, currency: "USD" },
        url: "https://www.hrm.org/events/little-skywatchers-a-cosmic-adventure/",
        tip: "Book Little Skywatchers before going. Museum entry and show together cost $23 per adult and $14 per child ages 3–18.",
        evidence: "Dated 11:30 am program at https://www.hrm.org/calendar/ and museum plus planetarium fees at https://www.hrm.org/plan-your-visit/",
      });
    }
    for (const date of ["2026-12-19", "2026-12-20", "2026-12-26", "2026-12-27"]) {
      const dropIn = date >= "2026-12-26";
      show("origami-box", date, 720, 960, {
        place: museum, title: "Fold a gift box from paper at a family origami workshop",
        kinds: ["art"], forKids: true, selfPaced: true, admission: "ticket", price: { min: 15, currency: "USD" },
        ...(dropIn && { lateEntry: true }),
        url: "https://www.hrm.org/events/family-art-workshop-origami-gift-box/",
        tip: dropIn ? "Drop in at the Greene Education Center. Best ages 6+. Supplies included. Museum entry $15 adults, $8 ages 3–18."
          : "Best for ages 6+. Find the Greene Education Center. Supplies included with admission. Kids ages 3–18 pay $8.",
        evidence: "HRM lists the noon–4 pm workshop with general admission. Museum admission at https://www.hrm.org/plan-your-visit/." +
          (dropIn ? " The Dec 26–27 drop-in format is described at https://www.theragettereport.com/events/family-art-workshop-origami-gift-box-2026-12-26" : ""),
      });
    }
  }

  if (area === undefined || area === "bronxville") {
    // 1940 Palmer Avenue, Larchmont. Pin from the organizer's Eventbrite directions link.
    show("larchmont-standup", "2026-12-26", 20 * 60, 21 * 60 + 30, {
      place: { name: "The Idea Kitchen", lat: 40.9315212, lon: -73.759783 },
      title: "See Joanna Briley and Boris Khaykin at Comedy From Scratch",
      kinds: ["comedy"], forAdults: true, admission: "ticket",
      price: { min: 30, max: null, currency: "USD" },
      url: "https://www.eventbrite.com/e/stand-up-westchester-comedy-club-presents-comedy-from-scratch-1226-byob-tickets-2003852756537",
      tip: "Day-of tickets $30 before fees. BYOB. Adult material. Under 16s should come with a parent or guardian. Check seats.",
      evidence: "Checked Dec 24. The organizer lists Dec 26, 8–9:30 pm, $25 advance or $30 day of the show, BYOB with no drink minimum, and adult material. Under 16s should have a parent or guardian. Under 11s are discouraged. Same-day ticket fees and seats unconfirmed. https://standupwestchester.com/faq.html",
    });

    // 14 Memorial Hwy, https://maps.roadtrippers.com/us/new-rochelle-ny/food-drink/alvin-friends-new-rochelle
    // A suggested reservation does not establish an entry requirement or a free meal.
    for (const [day, artist] of [["20", "Charles Carrington"], ["27", "Lawrence Lamkin"]] as const) {
      show("alvin-jazz", `2026-12-${day}`, 750, 930, {
        place: { name: "Alvin & Friends", lat: 40.908796, lon: -73.782676 },
        title: `Hear ${artist} at a New Rochelle jazz brunch`,
        kinds: ["live_music"], lateEntry: false,
        url: "https://www.alvinandfriendsrestaurant.com/events.html",
        tip: "No music cover. Budget for brunch. Call 914-654-6549 to reserve a table and check minimums and age rules.",
        evidence: "Checked Dec 19. Dec 20 and 27 jazz brunches run 12:30–3:30 pm. Reservations strongly suggested. https://www.alvinandfriendsrestaurant.com/12alvin.png",
      });
    }

    // 897 S Columbus Ave, Mount Vernon. Pin from https://www.topozone.com/new-york/westchester-ny/park/saint-pauls-church-national-historic-site/
    const stPauls = { name: "Saint Paul’s Church National Historic Site", lat: 40.8928351, lon: -73.8257728 };
    const schedule = "https://www.nps.gov/sapa/sapaprogsched.htm";
    const details = "https://www.nps.gov/planyourvisit/event-details.htm?id=";
    for (const [date, start, end, title, tip, link] of [
      ["2026-12-19", 870, 930, "Hear Kathryn Jones play the historic Erben pipe organ",
        "Listen for the sopranos singing with the organ. The concert starts at 2:30 and lasts an hour.",
        details + "DC88005C-DE36-0495-BDFF6F1CDE73128E"],
      ["2026-12-26", 780, 840, "Hear a Bronx choir sing a cappella carols in Mount Vernon",
        "Catch an hour of seasonal songs at 897 S Columbus Ave. No reservation needed for the live concert.",
        details + "5F6B93F3-C36A-61FC-3CDB8D7D666C6C31"],
      ["2027-01-02", 780, null, "Sing along to three centuries of American songs",
        "David Osborn shares the history behind the songs. Call 914-667-4116 for the finish time.", schedule],
      ["2027-01-09", 780, null, "Hear harp and French horn together for Twelfth Night",
        "Listen to Alyssa and Peter Reit at the historic church. Call 914-667-4116 to check when the music ends.", schedule],
    ] as const) {
      // The concerts need no reservation, but no late entry is published.
      show("st-pauls", date, start, end, {
        place: stPauls, url: link, title, tip, kinds: ["live_music"], price: { free: true },
        evidence: `NPS lists in-person performances without reservations. ${schedule} https://www.nps.gov/sapa/planyourvisit/fees.htm`,
      });
    }

    // Dec 20 check. The Picture House Pelham, 175 Wolfs Lane, OSM way 761493057.
    show("holiday-ramble", "2026-12-30", 19 * 60, 22 * 60, {
      place: { name: "The Picture House Pelham", lat: 40.90737, lon: -73.81161 },
      title: "Hear Redtail Revival and The Wild Life at the Holiday Ramble",
      kinds: ["live_music"], admission: "ticket", price: { min: 25, max: null, currency: "USD" },
      url: "https://www.thepicturehouse.org/movie/holiday-ramble-2026/",
      tip: "Listen for three-part harmonies in this Americana double bill. Check $25 general or $35 VIP tickets and fees.",
      evidence: "Pelham lists 7pm and a three-hour runtime. Prices and 10pm finish at https://hearitthere.com/event/the-holiday-ramble-pelham-picture-house-pelham-ny/",
    });

    // ChurchesList, Saint Joseph’s Church, 15 Cedar Street, Bronxville.
    const place = { name: "Church of St. Joseph, Bronxville", lat: 40.93831, lon: -73.834317 };
    const url = "https://www.saintjosephsbronxville.org/music-ministry";
    show("bronxville-carols", "2026-12-20", 15 * 60, null, {
      place, url, title: "Sing carols with two choirs, brass and pipe organ",
      kinds: ["live_music"], price: { free: true },
      tip: "Join the children’s and adult choirs for the community sing. The free program starts at 3 on Cedar Street.",
      evidence: "St. Joseph’s Friends of Music lists the Dec 20 carol sing in its free public concert series. No end time given.",
    });
    show("bronxville-organ", "2027-01-31", 15 * 60, null, {
      place, url, title: "Hear David Tisbert play Bach and Mendelssohn on the Möller organ",
      kinds: ["live_music"], price: { free: true },
      tip: "Listen for the same hymn tune in both composers’ works. The free recital benefits the Friends of Music Fund.",
      evidence: "St. Joseph’s free public concert series lists the Jan 31 pipe organ benefit at 3 pm, with no end time.",
    });

    // 14 Memorial Hwy, https://maps.roadtrippers.com/us/new-rochelle-ny/food-drink/alvin-friends-new-rochelle
    // No music cover does not establish a free table. Reservations are suggested, with no late entry specified.
    for (const [day, hour, title, source] of [
      ["23", 18, "Hear Latin bandleader José “Juicy” Jusino in New Rochelle", ""],
      ["26", 19, "Hear Joy F. Brown sing with the Wayne Henderson Group", " https://hearitthere.com/event/wayne-henderson-group-2/"],
    ] as const) {
      show("alvin-evening", "2026-12-" + day, hour * 60, (hour + 3) * 60, {
        place: { name: "Alvin & Friends", lat: 40.908796, lon: -73.782676 },
        title, kinds: ["live_music"], lateEntry: false,
        url: "https://alvinandfriendsrestaurant.com/events.html",
        tip: "No music cover. Call 914-654-6549 to reserve at 14 Memorial Hwy and check table minimums and age rules.",
        evidence: "Checked Dec 20. Dinner music Dec 23, 6–9 pm and Dec 26, 7–10 pm. Reservations strongly suggested. " +
          "https://alvinandfriendsrestaurant.com/12alvin.png" + source,
      });
    }
  }

  if (area === undefined || area === "white_plains") {
    show("rye-treefingers", "2027-01-10", 16 * 60, 17 * 60, {
      place: { name: "The Rye Arts Center", lat: 40.97793, lon: -73.68316 },
      title: "Hear Treefingers play violin and upright bass in Rye",
      kinds: ["live_music"], price: { free: true },
      url: "https://artswestchester.org/events/tree-fingers/",
      tip: "Hear Lauren Jenkins and Mike Roninson put a new spin on familiar songs. Call 914-967-0700 to check entry and seats.",
      evidence: "Dec 28 check. The Rye Arts Center calendar lists Treefingers Jan 10, 4–5 pm: https://www.ryeartscenter.org/. " +
        "The presenter’s ArtsWestchester listing confirms free admission and 51 Milton Rd. Entry, seats and late arrival unconfirmed. " +
        "Pin: https://www.openstreetmap.org/way/1393093518.",
    });

    // The listed programs are at the Main Library, not the Valhalla branch.
    const mountPleasant = { name: "Mount Pleasant Public Library", lat: 41.135376, lon: -73.78589 };
    show("mppl-mahjong", "2026-12-28", 1095, 1230, {
      place: mountPleasant, title: "Play mahjong with a group at Mount Pleasant Library",
      kinds: ["games"], forAdults: true, selfPaced: true, price: { free: true },
      url: "https://mountpleasant.librarycalendar.com/event/mahjongg-monday-11229",
      tip: "Bring a current mahjong card. Come solo or bring your group of four. No instruction. Check Community Room entry.",
      evidence: "Dec 27 check. Main Library lists free adult open play from 6:15–8:30 pm at 350 Bedford Rd. The building's regular hours end at 8 pm, so entry after the event starts is unconfirmed. Pin: https://maps.me/catalog/recreation/amenity-library/united-states-of-america/pleasantville-158853923/",
    });
    show("mppl-game-night", "2026-12-29", 1110, 1230, {
      place: mountPleasant, title: "Play Rummikub or try adult coloring at Mount Pleasant Library",
      kinds: ["games", "art"], forAdults: true, selfPaced: true, price: { free: true },
      url: "https://mountpleasant.librarycalendar.com/event/game-night-and-adult-coloring-11331",
      tip: "Use the library's board games or bring one to share. Coloring supplies provided. Check Community Room entry.",
      evidence: "Dec 27 check. Main Library lists the adult event from 6:30–8:30 pm. Entry after the event starts is unconfirmed because regular building hours end at 8 pm. Free, no library card per https://mountpleasantlibrary.org/index.php/about/news/199-upcoming-programs-for-adults.",
    });
    // The library advises supervision for elementary-age children. This playdate only covers ages 1–5.
    show("mppl-playdate", "2027-01-08", 660, 720, {
      place: mountPleasant, title: "Play with blocks and puppets at a library playdate",
      kinds: ["games"], forKids: true, childProgram: { supervisionUnder: 6 }, minAge: 1, audienceMaxAge: 5,
      selfPaced: true, lateEntry: true,
      admission: "walk_in", price: { free: true }, url: "https://mountpleasant.librarycalendar.com/event/library-playdate-16938",
      tip: "Ages 1–5 with a caregiver in the Main Library Children's Room. Free drop-in, no library card.",
      evidence: "Dec 27 check. Main Library lists a free drop-in 11 am–noon for ages 1–5. The library advises supervision for elementary-age children. https://mountpleasantlibrary.org/index.php/children/upcoming-programs https://mountpleasantlibrary.org/images/policies/unsupervised_children.pdf",
    });
    // Apply a conservative solo recommendation guard for elementary-age children, not a published numerical admission rule.
    show("mppl-crafterday", "2027-01-09", 840, 960, {
      place: mountPleasant, title: "Make a seasonal craft with the kids at Crafterday",
      kinds: ["art"], forKids: true, childProgram: { supervisionUnder: 12 }, selfPaced: true, lateEntry: true,
      admission: "walk_in", price: { free: true }, url: "https://mountpleasant.librarycalendar.com/event/crafterday-17382",
      tip: "Children's Room: free drop-in, no card, supplies and books provided. Keep children who need supervision with a caregiver.",
      evidence: "Dec 27 check. Main Library lists an all-ages family craft drop-in 2–4 pm with supplies and books. No registration. Price and age: https://mountpleasantlibrary.org/index.php/children/upcoming-programs. The library advises supervision for elementary-age children and does not publish a numerical cutoff. https://mountpleasantlibrary.org/images/policies/unsupervised_children.pdf.",
    });

    // Use the announced Main/Church pedestrian gate (OSM node 254251578), not the stage at Main/Court.
    show("white-plains-nye", "2026-12-31", 22 * 60, 24 * 60 + 30, {
      place: { name: "New Year’s Eve Family Spectacular, Main & Church gate", lat: 41.0327347, lon: -73.7663456 },
      title: "Hear live New Year’s Eve music in downtown White Plains",
      kinds: ["live_music", "festivals"], outdoors: true, selfPaced: true, lateEntry: true, price: { free: true },
      url: "https://www.cityofwhiteplains.com/CivicAlerts.aspx?AID=2263",
      tip: "Enter at Main and Church. DJ at 10pm, McLean Avenue Band at 11pm. Check gate lines and street closures.",
      evidence: "Dec 17 city announcement lists gated entry only starting at 10 pm, a DJ at 10, live band at 11 and the ball drop at midnight. " +
        "Council packet p. 57 lists a 12:30 am end: https://www.cityofwhiteplains.com/AgendaCenter/ViewFile/Agenda/_11022026-2671#page=57. " +
        "The City Recreation & Parks 2026 brochure lists this event among its free public special events: https://www.cityofwhiteplains.com/DocumentCenter/View/12275/2026-Sponsorship-Brochure_Fillable?bidId=",
    });

    // The organizer links this Kendal Way trailhead pin, not the preserve's main entrance.
    show("rockwood-hall-history", "2027-01-02", 600, 720, {
      place: { name: "Rockwood Hall trailhead", lat: 41.111248, lon: -73.861897 },
      title: "Hike to Rockwood Hall’s mansion ruins with a park historian",
      kinds: ["outdoors", "museums"], outdoors: true, admission: "ticket", lateEntry: false,
      price: { min: 4, max: null, currency: "USD" },
      url: "https://www.eventbrite.com/e/history-of-rockwood-hall-tickets-2006448947815",
      tip: "Book from $4; check fees and spots. Walk 2+ miles. Meet at the kiosk uphill from Kendal Way, not the main preserve entrance.",
      evidence: "Checked Dec 23. The preserve’s ticket page lists Jan 2, 10 am–noon, $4, a two-mile minimum and the kiosk meeting point. Trailhead pin at https://secure.nynjtc.org/hike/rockwood-hall-sleepy-hollow",
    });

    // Same entrance as the Pleasantville day-pass listing. A clinic is a separate booking.
    for (const day of ["2026-12-29", "2026-12-30"]) {
      show("wttc-clinic", day, 600, 900, {
        place: { name: "Westchester Table Tennis Center", lat: 41.130906, lon: -73.788428 },
        title: "Train and play in a five-hour table tennis clinic",
        kinds: ["sports"], lateEntry: false, price: { min: 95, currency: "USD" },
        url: "https://portalpong.com/wttc/camps/2026-holiday-clinic",
        tip: "Kids and adults. $95 a day, members $85. Sign up online or at the door. Text 845-269-5583 to check space.",
        evidence: "Dec 29 and 30, 10 am–3 pm. Single days offered online or at the door. https://www.westchestertabletennis.com/",
      });
    }
    show("wttc-nye", "2026-12-31", 20 * 60, null, {
      place: { name: "Westchester Table Tennis Center", lat: 41.130906, lon: -73.788428 },
      title: "Spend New Year’s Eve over food, music and games at Westchester TTC",
      kinds: ["games", "food"], minAge: 0, lateEntry: false,
      price: { min: 20, max: null, currency: "USD" },
      url: "https://www.westchestertabletennis.com/events.asp?id=216",
      tip: "Starts 8pm. Shah’s Halal food listed; call 914-741-0738 about registration, space, what $20 includes and end time.",
      evidence: "Dec 23 check. The club lists Dec 31 at 8 pm, $20/person, food, music, games, BYOB and everyone welcome. End, capacity and inclusions unstated.",
    });
    const childrensMuseum = { name: "Westchester Children's Museum", lat: 40.964538, lon: -73.6771867 }; // North Bathhouse on Playland Boardwalk
    show("wcm-solstice", "2026-12-21", 570, 1050, {
      place: childrensMuseum, title: "Make paper lanterns for the winter solstice in Rye",
      kinds: ["art", "museums"], familyOnly: true, selfPaced: true, admission: "ticket", price: { min: 16, currency: "USD" },
      url: "https://www.discoverwcm.org/new-events/2026/winter-solstice",
      tip: "Adults and kids must enter together. Pay by card and find the Make Station. Park in Playland’s main lot.",
      evidence: "Dec 21 crafts from 9:30 am to 5:30 pm. Programs included and accompaniment required per https://www.discoverwcm.org/faqs. General admission at https://www.discoverwcm.org/tickets-admission",
    });
    // One regular Monday only. The next is the December Open and January has new rates.
    show("wttc-group-lesson", "2026-12-21", 19 * 60 + 30, null, {
      place: { name: "Westchester Table Tennis Center", lat: 41.130906, lon: -73.788428 },
      title: "Join Ben Nisbet’s group table tennis lesson",
      kinds: ["sports"], lateEntry: false, price: { min: 15, currency: "USD", youthRate: { under: 20, amount: 12 } },
      url: "https://www.westchestertabletennis.com/lessons.asp",
      tip: "Unrated or USATT under 1600. Day pass includes lesson and paddle. $15 adults, $12 under 20. Check space at 914-741-0738.",
      evidence: "Dec 20 check. Club lists Monday lessons at 7:30pm, no finish or availability. Day pass through Dec 31 at " +
        "https://www.westchestertabletennis.com/membership.asp and tournament dates at https://www.westchestertabletennis.com/upcoming.asp",
    });
    // These ticket windows stand on their own after the venues' regular schedules expire.
    show("lego-noon", "2026-12-31", 11 * 60, 13 * 60, {
      place: { name: "LEGOLAND Discovery Center", lat: 40.966804, lon: -73.8567669 }, // OSM node 13396547793
      title: "Watch the LEGO ball drop at noon and toast with apple cider",
      kinds: ["festivals", "games"], familyOnly: true, admission: "ticket", price: { min: 29.99, max: null, currency: "USD" },
      url: "https://www.legolanddiscoverycenter.com/westchester/whats-inside/events/noon-year-s-eve-celebration/",
      tip: "Book the 11am visit, from $29.99. Adults and kids must enter together. Check tickets before leaving.",
      evidence: "Dec 31, 2026 event runs 11am–1pm, included with admission. Adult and child required per https://www.legolanddiscoverycenter.com/westchester/plan-your-day/information/faqs/",
    });
    // The overview also links to 2025 tickets. Use the two 2026 registration pages for times and rates.
    for (const [open, link] of [
      [9 * 60 + 30, "nye-non-member-morning-session-2026/3167776"],
      [13 * 60, "nye-non-member-afternoon-session/3167884"],
    ] as const) {
      show("wcm-countdown", "2026-12-31", open, open + 150, {
        place: childrensMuseum,
        title: "Decorate a cupcake and dance to the kids’ confetti countdown",
        kinds: ["festivals", "art"], familyOnly: true, admission: "ticket", price: { min: 25, currency: "USD" },
        url: "https://discoverwcm.doubleknot.com/event/" + link,
        tip: "Book ahead. Adults and kids must enter together. $25 per nonmember, free under age 1. Allow 2½ hours.",
        evidence: "Dec 31, 2026 nonmember registration, 2½ hours per session. Program at https://www.discoverwcm.org/kids-countdown and entry policy at https://www.discoverwcm.org/faqs",
      });
    }

    // The Trove desk distributes the Igloo program's tickets. Auditorium shows are separate.
    const library = { name: "White Plains Public Library", lat: 41.0303466, lon: -73.769955 }; // OSM way 329212157
    show("wppl-arctic-search", "2027-01-02", 660, 690, {
      place: library, title: "Spot Arctic animals on the library’s Igloo walls with the kids",
      kinds: ["games"], forKids: true, childProgram: {}, admission: "ticket", lateEntry: false, price: { free: true },
      url: "https://calendar.whiteplainslibrary.org/event/17211869",
      tip: "For ages 2+ and family. Pick up free tickets at the Trove desk from 10:30am. Check space before leaving.",
      evidence: "Dec 26 check. The library lists Up in the Arctic on Jan 2, 11–11:30 am, in the Igloo. The Trove desk starts distributing free tickets 30 minutes before the program; capacity and late entry are not stated.",
    });
    // Dec 20 check. These auditorium listings give audience ages, but no price or entry policy.
    show("wppl-kurt", "2026-12-28", 660, 705, {
      place: library, title: "Clap along to Mr. Kurt’s homemade gas can guitar",
      kinds: ["live_music"], forKids: true, lateEntry: false,
      url: "https://calendar.whiteplainslibrary.org/event/17398290",
      tip: "Ages 2+ in the auditorium at 100 Martine Ave. Call 914-422-1400 to check cost and entry.",
      evidence: "The library lists Songs for Playful Children with Mr. Kurt on Dec 28 from 11 to 11:45 am.",
    });
    show("wppl-turtle", "2026-12-29", 660, 720, {
      place: library, title: "Sing and dance at Turtle Dance Music’s bubble show",
      kinds: ["live_music", "comedy"], forKids: true, audienceMaxAge: 8, lateEntry: false,
      url: "https://calendar.whiteplainslibrary.org/event/17691887",
      tip: "Ages 1–8 in the auditorium at 100 Martine Ave. Call 914-422-1400 to check cost and entry.",
      evidence: "The library lists Turtle Dance Music’s Bubble, Comedy and Music Show on Dec 29 from 11 am to noon.",
    });

    // Grace Episcopal Church, OSM way 329210730. Use each event's published calendar block.
    function lunch(date: string, slug: string, title: string, tip: string) {
      show(slug, date, 12 * 60 + 10, 13 * 60, {
        place: { name: "Grace Church, 33 Church St", lat: 41.03302, lon: -73.76683 },
        title, tip, kinds: ["live_music"], price: { free: true }, minAge: 0,
        url: `https://www.dtmusic.org/20262027-season/${slug}`,
        evidence: "Downtown Music lists free public concerts of about 45 minutes, with 12:10 to 1 pm calendar blocks. https://www.dtmusic.org/20262027-season",
      });
    }
    lunch("2026-12-16", "angelica-chamber-choir", "Hear Angelica sing seven centuries of holiday music at midday",
      "Listen for medieval English carols alongside Monteverdi. The free weekday concert runs about 45 minutes.");
    lunch("2027-01-13", "spuqudpxdfvtz63g1tfrcbv2d8ng98", "Catch Maron Khoury and Nabeel Hayek on flute and piano",
      "A Met Orchestra flutist and the 2025 Iturbi piano winner share the stage for a free lunchtime set.");
    lunch("2027-01-20", "katherine-lerner-lee-mezzo-soprano-and-erika-switzer-piano", "Hear Ravel’s Shéhérazade for voice and piano",
      "Katherine Lerner Lee and Erika Switzer pair Ravel with Debussy and Chen Yi in a free midday recital.");
    lunch("2027-01-27", "irena-portenko-piano", "Watch Irena Portenko pair photographs with a live piano recital",
      "The free program opens with Sibelius’s Finlandia. Each piece comes with its own set of photographs.");

    show("creature", "2027-01-09", 12 * 60, 14 * 60, {
      place: { name: "ArtsWestchester, Peckham Gallery", lat: 41.031625, lon: -73.76606 },
      title: "Make a recycled creature and a robot fossil with kids ages 5–12",
      kinds: ["art"], forKids: true, admission: "reservation", price: { free: true },
      url: "https://artswestchester.org/events/future-creature-collage-ancient-future-fossil-jan-9/",
      tip: "Register free for the first-floor workshop. Doors at 11:55. Parking costs extra.",
      evidence: "ArtsWestchester lists two family projects in the Peckham Gallery from noon to 2 pm, subject to change. https://www.eventbrite.com/e/1998381597152",
    });
    // 12 W Main St, Elmsford. Address pin from https://www.whereorg.com/rini-s-restaurant-31217427
    show("rinis-streets-of-the-bronx", "2027-01-09", 19 * 60, 22 * 60, {
      place: { name: "Rini’s Restaurant & Wine Bar", lat: 41.05537, lon: -73.82094 },
      title: "Hear the Streets of the Bronx Band over dinner at Rini’s",
      kinds: ["live_music"],
      url: "https://rinisrestaurant.com/page/our-events",
      tip: "No cover with dinner. Call 914-592-6799 to ask about a table, dinner prices and age rules.",
      evidence: "Dec 28 check. Rini’s lists Butch Barbella’s Streets of the Bronx Band on Jan 9, 7–10 pm, at 12 W Main St, Elmsford. " +
        "The restaurant recommends reservations and lists no cover with dinner. Meal minimum, seating, age rules and late entry are unconfirmed.",
    });
    // Winter school pin, OpenStreetMap way 1556795754. Patriots Park is the summer location.
    for (const date of ["2027-01-09", "2027-01-16", "2027-01-23", "2027-01-30"]) {
      show("tash-winter-market", date, 9 * 60, 12 * 60 + 30, {
        place: { name: "John Paulding School", lat: 41.08198, lon: -73.8575 },
        title: "Browse the indoor TaSH winter market",
        kinds: ["markets", "food"], selfPaced: true, lateEntry: true, admission: "walk_in",
        url: "https://tashfarmersmarket.org/hours-directions-parking-winter-2",
        tip: "Pick a seasonal ingredient for dinner. Inside John Paulding School, 154 N Broadway. Check the week's vendors and prices.",
        evidence: "Dec 29 check. The market organizer lists the indoor winter hours as Saturdays 9 am–12:30 pm from Jan 9. " +
          "Entry prices, item prices and vendor stock are not published on the hours page. School address: https://jp.tufsd.org/our-school123",
      });
    }

    // Shames JCC campus pin: https://maps.roadtrippers.com/us/tarrytown-ny/sports/harold-elaine-shames-jcc-on-the-hudson
    show("ark-broadway-sing-along", "2027-01-09", 19 * 60 + 30, 21 * 60, {
      place: { name: "The Ark at Shames JCC", lat: 41.06162, lon: -73.86295 },
      title: "Sing Broadway songs together at The Ark",
      kinds: ["theatre"], forAdults: true, admission: "ticket",
      price: { min: 25, max: null, currency: "USD" },
      url: "https://register.thearkevents.org/events/EVT1153",
      tip: "Sing with the original cast recordings and lyrics on screen. Book ahead. $25 for nonmembers. Check fees and seats.",
      evidence: "Dec 27 check. The Ark registration and Shames JCC both list Jan 9, 7:30–9 pm, with a $25 nonmember ticket. " +
        "Shames JCC lists Adult Enrichment as the program category. Fees, seats and late entry unconfirmed. " +
        "https://www.shamesjcc.org/event/gotta-sing-broadway-classics/",
    });
    // The former station building east of the tracks, not the park entrance. OSM way 315501360.
    const writersCenter = { name: "Hudson Valley Writers Center", lat: 41.0946, lon: -73.86948 };
    show("hvwc-open-write", "2027-01-09", 19 * 60 + 30, 21 * 60 + 30, {
      place: writersCenter, title: "Draft and swap stories at Open Write",
      kinds: ["books"], admission: "ticket", lateEntry: false,
      price: { min: 10.25, currency: "USD" },
      url: "https://www.writerscenter.org/event-details/open-write-in-person-via-zoom-23",
      tip: "Choose the in-person ticket, $10.25 with fee. Use the former Philipse Manor station building east of the tracks.",
      evidence: "Dec 28 check. The organizer lists Jan 9, 7:30–9:30 pm, writing and story swapping, with separate in-person and Zoom tickets. " +
        "Nonmember in-person admission is $10 plus a $0.25 fee. Seat availability and late entry aren't confirmed. " +
        "https://www.writerscenter.org/get-here",
    });
    show("hvwc-open-mic-audience", "2027-01-15", 19 * 60 + 30, 22 * 60, {
      place: writersCenter, title: "Hear local writers read in the old Philipse Manor station",
      kinds: ["books"], admission: "reservation", lateEntry: false, price: { free: true },
      url: "https://www.writerscenter.org/event-details/open-mic-in-person-via-zoom-25",
      tip: "Check for a free in-person audience seat. Doors at 7:20pm in the former station east of the tracks.",
      evidence: "Dec 28 check. The organizer lists Jan 15, 7:30–10 pm, with doors at 7:20 and limited free in-person audience tickets. " +
        "This listing is for listeners. Performer tickets are separate and close Jan 14. " +
        "https://www.writerscenter.org/get-here",
    });

    // 1 Dixon Lane, Tarrytown, OSM way 1241846413.
    const place = { name: "Jazz Forum, Tarrytown", lat: 41.0778, lon: -73.85893 };
    const policy = "https://jazzforumarts.org/plan-your-visit/";
    function sets(slug: string, title: string, dates: string[], first: number, ticket: number, tip: string) {
      for (const date of dates) for (const hour of [first, first + 2]) {
        show(slug, date, hour * 60, null, {
          typicalMinutes: 60,
          title, place, kinds: ["live_music"], minAge: 0, admission: "ticket",
          price: { min: ticket + 10, currency: "USD" }, url: `https://artswestchester.org/events/${slug}/`,
          tip: `${tip} About 1 hour. $${ticket} plus a $10 food or drink minimum per set. Check fees.`,
          evidence: `Jazz Forum Arts lists two sets and $${ticket} admission. All ages. Sets run roughly one hour, sometimes longer. $10 minimum per person per set. ${policy}`,
        });
      }
    }
    sets("ekep-nkwelle", "Hear jazz vocalist Ekep Nkwelle with her quartet",
      ["2026-12-18", "2026-12-19"], 19, 40, "Catch the Tiny Desk singer in a small club.");
    sets("tito-puente-jr-latin-jazz-ensemble-3", "Catch Tito Puente Jr. leading his Latin jazz ensemble",
      ["2027-01-02"], 19, 40, "Watch a percussionist lead the band.");
    sets("tito-puente-jr-latin-jazz-ensemble-5", "Catch Tito Puente Jr. leading his Latin jazz ensemble",
      ["2027-01-03"], 16, 40, "Pick an early Sunday set.");
    sets("mathis-picard-trio", "Hear Mathis Picard’s piano trio",
      ["2027-01-08", "2027-01-09"], 19, 35, "Listen for classical runs in the jazz set.");
    // Dec 20 check. ArtsWestchester lists both hour-long sets at https://artswestchester.org/events/?pno=23
    for (const hour of [16, 18]) {
      show("minnozzi", "2027-01-10", hour * 60, (hour + 1) * 60, {
        place, title: "Hear Mafalda Minnozzi’s quartet celebrate Brazilian singers with bossa nova",
        kinds: ["live_music"], admission: "ticket", minAge: 0,
        price: { min: 35, max: null, currency: "USD" },
        url: "https://artswestchester.org/events/mafalda-minnozzi-quartet-voci-di-donne-voci-di-dive-voices-of-women-voices-of-divas/",
        tip: "$25 ticket plus a $10 food or drink minimum per person per set. Check fees. Child tickets require an adult.",
        evidence: `Jazz Forum Arts lists 4–5 and 6–7 pm. All ages, bar seats 21+ only. Second set can run longer. ${policy}`,
      });
    }
    sets("gabrielle-cavassa", "Hear Gabrielle Cavassa sing from Diavola",
      ["2027-01-15", "2027-01-16"], 19, 40, "Try the KeyBank lot on Dixon Street.");
    sets("eileina-dennis", "Hear Eileina Dennis sing a Sunday jazz set",
      ["2027-01-17"], 16, 25, "Look for free parking in Lot 5.");
    sets("benny-green-3", "Watch Benny Green and Aaron Diehl trade phrases on two grand pianos",
      ["2027-01-23"], 19, 35, "Try Lot 5 on McKeel after 6.");
    show("janeway", "2027-01-03", 20 * 60, 22 * 60, {
      place, title: "Sit in or listen at David Janeway’s open jazz jam",
      kinds: ["live_music"], minAge: 0,
      url: "https://jazzforumarts.org/jam-sessions/",
      tip: "No cover. Artist lists a $10 minimum. Club lists none. Call 914-631-1000 to confirm cost and space.",
      evidence: `Dec 27 check. The club lists no cover or minimum for monthly jams. ${policy} ` +
        "The artist confirms Jan 3, 8–10 pm, and lists no cover with a $10 minimum. https://www.davidjaneway.com/tour/2026/12/16/david-janeway-trio-at-jazz-forum",
    });
  }

  if (area === undefined || area === "les") {
    // 21 Spring Street, NYC Planning GeoSearch address point.
    show("garden-of-memory-opening", "2026-12-30", 19 * 60, 21 * 60, {
      place: { name: "Garden of Memory at 21 Spring Street", lat: 40.721563, lon: -73.994947 },
      title: "See the Garden of Memory exhibition open in Nolita",
      kinds: ["art"], programCategory: "gallery", admission: "reservation", selfPaced: true, price: { free: true },
      url: "https://luma.com/pzvw4pqv",
      tip: "See photographs and textiles about wartime memory. Free RSVP for the 7pm opening at 21 Spring St. Check space.",
      evidence: "Dec 30 check. The organizer’s registration page lists the Dec 30 opening at 21 Spring St, 7–9 pm, and $0 General Admission in its event data. " +
        "The Asian American Arts Alliance confirms the show’s photographs, textiles and address: https://www.aaartsalliance.org/events/the-war-we-forgot-garden-of-memory. " +
        "Age policy, space and later admission are unconfirmed.",
    });

    // 99 Gansevoort Street, NYC Planning GeoSearch address point.
    const whitney = { name: "Whitney Museum of American Art", lat: 40.739636, lon: -74.008938 };
    const whitneyFridays = "https://whitney.org/visit/free-admission/free-friday-nights";
    for (const tour of [
      {
        key: "lichtenstein", artist: "Roy Lichtenstein", floor: 5, hour: 19,
        url: "https://whitney.org/events/15-min-tour-lichtenstein",
      },
      {
        key: "minnie-evans", artist: "Minnie Evans", floor: 8, hour: 20,
        url: "https://whitney.org/events/minnie-evans-15-min-tours",
      },
    ]) {
      for (const minute of [tour.hour * 60, tour.hour * 60 + 30]) {
        show(`whitney-${tour.key}-tour`, "2027-01-01", minute, null, {
          place: whitney, title: `See ${tour.artist}’s art on a short Whitney tour`,
          kinds: ["art", "museums"], admission: "ticket", price: { free: true },
          typicalMinutes: 20, url: whitneyFridays,
          tip: `Floor ${tour.floor}. Get a free museum ticket. The 15–20 min tour has 20 first-come spots. Check the time and arrive early.`,
          evidence: `Dec 29 check. The museum’s dated Jan 1 Free Friday calendar lists this tour: ${whitneyFridays}. ` +
            `The tour page lists 15–20 minutes and 20 first-come spots with museum admission: ${tour.url}. A free museum ticket is required. ` +
            "The recommendation allows 20 minutes for the tour. Admission inventory and late entry are unconfirmed.",
        });
      }
    }
    show("whitney-free-friday-djs", "2027-01-08", 18 * 60, 22 * 60, {
      place: whitney, title: "Hear Kieren Taylor open the Whitney’s Friday DJ night",
      kinds: ["nightlife"], admission: "ticket", price: { free: true }, selfPaced: true,
      url: "https://whitney.org/events/dj-sets-kieren-taylor-astro-raw",
      tip: "Lobby sets start at 6pm (Kieren Taylor) and 8pm (Astro Raw). Get a free museum ticket. Check capacity before leaving.",
      evidence: "Dec 29 check. The Whitney lists the Jan 8 lobby program from 6 to 10 pm and each DJ’s start time. " +
        `Free museum entry requires a ticket and capacity is limited: ${whitneyFridays}. Individual set ends, ticket stock and late entry are unconfirmed.`,
    });

    // Same 170 Forsyth Street entrance as the Ki Smith Gallery guide.
    show("ki-smith-malanga-reading", "2027-01-02", 16 * 60, 17 * 60 + 30, {
      place: { name: "Ki Smith Gallery", lat: 40.7212881, lon: -73.9912165 },
      title: "Hear Gerard Malanga read poetry at Ki Smith Gallery",
      kinds: ["books", "art"], admission: "ticket", price: { min: 25.63, currency: "USD" },
      url: "https://www.kismithgallery.com/event-details/poetry-reading-with-gerard-malanga-2",
      tip: "Hear Malanga read from his new collection, then stay for the Q&A. $25.63 with the listed fee. Check tickets before leaving.",
      evidence: "Dec 27 check. The gallery's current event listing gives Jan 2, 4–5:30 pm and $25 general admission plus a $0.63 service fee. " +
        "The signed catalog is optional. Ticket inventory and late admission are unconfirmed. https://www.kismithgallery.com/events-2",
    });

    // NYC Planning GeoSearch address point for 13 Monroe Street, Manhattan.
    const musicGallery = { name: "Downtown Music Gallery", lat: 40.711663, lon: -73.995927 };
    for (const [start, title, detail] of [
      [18 * 60 + 30, "Hear KnCurrent at Downtown Music Gallery", "Listen for Cooper-Moore on diddley bo."],
      [19 * 60 + 30, "Hear the Jeff Miles trio at Downtown Music Gallery", "Hear guitar with Evan Palmer on bass and James Paul Nadien on drums."],
      [20 * 60 + 30, "Hear the Max Johnson trio at Downtown Music Gallery", "Hear bass with Alden Hellmouth on sax and Connors Parks on drums."],
    ] as const) {
      show("downtown-music-gallery-free-sets", "2027-01-05", start, null, {
        place: musicGallery, title, kinds: ["live_music"], price: { free: true },
        typicalMinutes: 60, url: "https://downtownmusicgallery.com/shows.php",
        tip: `${detail} Free at 13 Monroe St. Check space, age rules and finish.`,
        evidence: "Dec 28 check. The operator lists three free in-store sets at 6:30, 7:30 and 8:30 pm on Jan 5. " +
          "One hour is a planning estimate based on the scheduled spacing. Entry, age rules and set end are unconfirmed. " +
          "Dated venue newsletter: https://downtownmusicgallery.com/newsletter_detail.php?newsID=6221",
      });
    }

    // NYC Planning GeoSearch pin for the Assembly Hall entrance at 239 Thompson Street.
    show("peoples-voice-acoustic", "2027-01-09", 20 * 60, 23 * 60, {
      place: { name: "Peoples’ Voice Cafe at Judson Assembly Hall", lat: 40.730046, lon: -73.998787 },
      title: "Hear J.M. Clifford and Lydia Sylvia Martin & Friends play acoustic folk and bluegrass",
      kinds: ["live_music"], url: "https://www.judson.org/calendar/peoples-voice-cafe-1-9-27",
      tip: "Doors 7:15, 239 Thompson. Alcohol-free. $20 suggested, $12 students/youth, less if needed. Walk in. Check space.",
      evidence: "Dec 29 check. Judson lists Jan 9, 8–11 pm in the Assembly Hall. The organizer’s flyer confirms the acoustic bill, 7:15 doors, " +
        "and flexible contributions. Seats, age rules and late entry are unconfirmed. https://www.peoplesvoicecafe.org/pvcjan27.pdf",
    });

    // NYC Planning GeoSearch pin for the club's published address, 183 West 10th Street.
    const smalls = { name: "Smalls Jazz Club", lat: 40.734396, lon: -74.002705 };
    for (const [date, host, slug] of [
      ["2027-01-02", "Tyler Mitchell", "35000-smalls-afternoon-jam-session-hosted-by-tyler-mitchell"],
      ["2027-01-03", "the Ryo Sasaki Quartet", "35133-smalls-afternoon-jam-session-hosted-by-ryo-sasaki-quartet"],
      ["2027-01-09", "David Sandman", "35143-smalls-afternoon-jam-session-hosted-by-david-sandman"],
      ["2027-01-10", "the Ryo Sasaki Quartet", "35144-smalls-afternoon-jam-session-hosted-by-ryo-sasaki-quartet"],
    ] as const) {
      show("smalls-afternoon-jam", date, 14 * 60, 17 * 60 + 15, {
        place: smalls, title: `Hear ${host} lead an afternoon jazz jam`,
        kinds: ["live_music"], atBar: true, minAge: 0, selfPaced: true,
        url: "https://www.smallslive.com/events/" + slug + "/",
        tip: "No cover. One drink each per set (nonalcoholic OK). No advance booking. Check prices and seats. Very young kids discouraged.",
        evidence: "Dec 27 check. Smalls lists an open jam from 2 to 5:15 pm without a cover or advance reservations. " +
          "The ticket FAQ welcomes all ages, discourages bringing very young children, and requires one drink per person per set. " +
          "Drink prices, seating and late arrival are unconfirmed. https://www.smallslive.com/tickets/",
      });
    }

    // NYC Planning Geosearch, 108 Greenwich Street. The early sets use a separate policy from the main act.
    const oneFlightUp = { name: "One Flight Up", lat: 40.708613, lon: -74.013606 };
    const keyedUp = "https://www.oneflightupjazz.com/live-music-calendar/ctgd53hbsys7cd4-xw9a8-ypszf-h6kcy-al5dl-lzl8t-n57ca-fzy2e-sg23j-";
    for (const [date, slug] of [
      ["2026-12-29", "52zg9"], ["2026-12-30", "52zg9-zywr6"],
      ["2026-12-31", "52zg9-zywr6-l5e56"], ["2027-01-01", "9p258-nbegk"],
    ] as const) {
      show("one-flight-up-keyed-up", date, 16 * 60, 18 * 60, {
        place: oneFlightUp, title: "Listen to the KEYED UP! jazz set above Greenwich Street",
        kinds: ["live_music"], selfPaced: true, atBar: true, minAge: 0, requiresAdultCompanion: { underAge: 18 },
        url: keyedUp + slug,
        tip: "No cover. One drink minimum, including nonalcoholic. Minors need a parent and cannot sit at the bar. Check space.",
        evidence: "Dec 27 check. The club lists these dates 4–6 pm without a cover. The FAQ lists the one-drink minimum and parental rule. Drink prices, seats and late admission unconfirmed. https://www.oneflightupjazz.com/faq",
      });
    }
    show("one-flight-up-late-jam", "2027-01-09", 22 * 60, 23 * 60 + 30, {
      place: oneFlightUp, title: "Hear saxophonist Jacob Chung host a late-night jazz jam",
      kinds: ["live_music"], selfPaced: true, lateEntry: true, admission: "walk_in",
      atBar: true, minAge: 0, requiresAdultCompanion: { underAge: 18 },
      url: "https://www.oneflightupjazz.com/live-music-calendar/jam-session-guest-host-l6332-fygsb-4nzzr-jsxfb-aszcm-n638z-mgkea-fyz82-we675-s666r-rww5g-p76wb-9bmft-mcl75-22jsb",
      tip: "Walk in. No cover. One drink minimum (nonalcoholic OK). Minors need a parent and can’t sit at the bar. Check space and cost.",
      evidence: "Dec 29 check. Use the dated calendar window of 10–11:30 pm. The listing describes a jam from 10 pm to close with no cover and a one-drink minimum. " +
        "The venue FAQ confirms jam walk-ins without reservations from 10 pm, nonalcoholic drinks and the parental rule. Drink total and space are unconfirmed. https://www.oneflightupjazz.com/faq",
    });

    addEastVillageShows(show);

    // LES capture, OpenStreetMap node 6223203434. Early bird pricing ended Dec 2.
    show("30-30-30", "2026-12-30", 19 * 60, null, {
      place: { name: "Dixon Place", lat: 40.7205838, lon: -73.992773 },
      title: "Watch 30 dance companies perform short pieces at 30-30-30",
      kinds: ["theatre"], typicalMinutes: 120, admission: "ticket", price: { min: 35, max: 40, currency: "USD" },
      url: "https://dixonplace.org/performances/303030-2026/",
      tip: "Doors at 6:45. About two hours. $35 advance or $40 at the door. Check fees and student, senior or IDNYC discounts.",
      evidence: "Dixon Place lists a 7pm performance, estimated two hours with intermission. Discount tickets $25 advance or $30 at the door.",
    });
    // 12 St. Marks Place, same building as https://findagym.org/new-york/new-york/st-marks-yoga/
    show("kosher-chinese", "2026-12-25", 18 * 60 + 30, null, {
      place: { name: "St. Marks Comedy Club", lat: 40.72901, lon: -73.98932 },
      title: "Catch Kosher Chinese – A Christmas Comedy Show!",
      kinds: ["comedy"], typicalMinutes: 90, admission: "ticket", minAge: 18,
      price: { min: 15.25, max: null, currency: "USD" }, extraPurchaseRequired: true,
      url: "https://www.tixr.com/groups/stmarkscomedyclub/events/kosher-chinese-a-christmas-comedy-show--219629",
      tip: "Dumplings included. $15.25 with fees plus two drinks per person. Doors at 6 pm. Check seats and total before leaving.",
      evidence: "Dec 25 recheck. Official seller Tixr shows this 6:30 pm event, 6 pm doors, $15.25 with fees and two drinks required. Seats and drink prices unconfirmed. Keep the venue's stricter published 18+ rule and estimated show length. https://www.stmarkscomedy.com/faq",
    });
    show("st-marks-monday", "2026-12-28", 19 * 60 + 30, 21 * 60, {
      place: { name: "St. Marks Comedy Club", lat: 40.72901, lon: -73.98932 },
      title: "Catch Monday night stand-up at St. Marks Comedy Club",
      kinds: ["comedy"], admission: "ticket", minAge: 18,
      price: { min: 3, max: null, currency: "USD" }, extraPurchaseRequired: true,
      url: "https://www.stmarkscomedy.com/shows/3-monday-night-standup-show-2026-12-28-4863ff9e",
      tip: "Doors at 7pm. $3 ticket with fees plus two drinks per person. Nonalcoholic options count. Check seats and total.",
      evidence: "Dec 24 check. The dated venue page lists 7:30 to 9 pm, ages 18+, a $1 ticket plus $2 fee, and a two-drink minimum. " +
        "Nonalcoholic options count per https://www.stmarkscomedy.com/faq.",
    });

    // Dec 20 check. Same Centre Street entrance as the museum guide.
    show("moca-texture", "2027-01-09", 14 * 60, 16 * 60, {
      place: { name: "Museum of Chinese in America", lat: 40.71946, lon: -73.99916 },
      title: "Use foil and bubble wrap to make prints with Yu Rong",
      kinds: ["art", "museums"], forKids: true, admission: "ticket", lateEntry: false,
      price: { min: 15, currency: "USD" }, url: "https://www.mocanyc.org/event/texturetexture/",
      tip: "Hunt for textures in the galleries, then print your own. Included with admission. RSVP and check space. Under 12s free.",
      evidence: "MOCA lists a 2–4 pm workshop, RSVP appreciated. Adult admission $15. NYC residents may pay what they wish with proof.",
    });

    // Overture Places NYC, 941c6328-b28a-4b42-a4a8-18c67777f5b3 and d9043251-2961-4c8f-8950-c12d8b9f79ed.
    const drom = { name: "Drom, 85 Avenue A", lat: 40.725294, lon: -73.984249 };
    show("persian-after-dark", "2026-12-26", 22 * 60, null, {
      place: drom, title: "Dance to Persian remixes at Drom",
      kinds: ["nightlife"], minAge: 21, admission: "ticket", price: { min: 44, max: null, currency: "USD" },
      url: "https://dromnyc.com/event/vienna-entertainment-group-presents-persian-after-dark/",
      tip: "DJ Aliaz, 21+. $44 standing or $55 seated. Check the $20 per-person table minimum before buying. Nonrefundable.",
      evidence: "Drom lists a 10 pm DJ night. Both ticket prices include fees. No end time posted.",
    });
    show("mert-firat", "2027-01-09", 20 * 60, null, {
      place: drom, title: "Hear Mert Fırat sing Turkish songs at Drom",
      kinds: ["live_music"], minAge: 21, admission: "ticket",
      url: "https://dromnyc.com/event/mert-firat-sevdigimiz-sarkilar/",
      tip: "21+. Doors at 7, show at 8. Check the nonrefundable ticket price and $20 table minimum per person.",
      evidence: "Drom lists Mert Firat in concert at 8 pm. The table minimum is not a ticket price. No finish posted.",
    });
    for (const [slug, date, doors, title, advance, door] of [
      ["anatolian-folk-ensemble", "2026-12-17", 18 * 60, "Hear the Anatolian Folk Ensemble sing across eight languages", 20, 30],
      ["fantcha-cesaria-evora-15-year-anniversary", "2026-12-17", 21 * 60, "Hear Fantcha’s band honor Cesária Évora with Cape Verdean morna", 35, 45],
      ["ny-gypsy-all-stars-holiday-party-3", "2026-12-18", 22 * 60 + 30, "Dance to Balkan jazz with the New York Gypsy All-Stars", 20, 25],
    ] as const) {
      show(slug, date, doors, null, {
        place: drom, title, kinds: ["live_music"], admission: "ticket", minAge: 21,
        price: { min: advance + 20, max: door + 20, currency: "USD" },
        url: `https://dromnyc.com/event/${slug}/`,
        tip: `Time is doors. 21+. $${advance} advance or $${door} at the door plus a $20 table minimum per person. Check fees.`,
        evidence: "Drom lists nonrefundable tickets and a required $20 table spend per person. Doors per https://dromnyc.com/events/",
      });
    }

    // Dec 20 check. 217 E Houston St, https://musicbrainz.org/place/d7cb3789-c62f-4f5c-a0e0-9e1ceb525114
    // The venue gives doors, not set times. Use day-of prices for a trip starting now.
    // Keep the calendar titles for cancellation matching, including short names like DJR.
    for (const [slug, date, doors, age, dayOf, title, lineup] of [
      ["dinho-dinho", "2026-12-22", 18, 21, 15, "DINHO DINHO", "Hear Oystermen too."],
      ["kiss-me-under-the-streetlamp-the-streetlamp", "2026-12-22", 21, 21, 14, "Kiss Me Under The Streetlamp: The Streetlamp", "With Fodi and Julian Mikijaniec."],
      ["big-shrimp-visions-album-release-party", "2026-12-26", 21, 21, 20, "Big Shrimp: Visions Album Release Party", "Catch the album launch."],
      ["djr", "2026-12-30", 18, 16, 12, "DJR", "Hear Circle Drive and 2/14 too."],
      // Checked Dec 28 against the venue event page and its linked Ticketmaster listing.
      ["alan-vuong", "2027-01-08", 18, 16, 20, "Alan Vuong", "Hear Make Out City and Morning Silk too."],
    ] as const) {
      show(slug, date, doors * 60, null, {
        place: { name: "Mercury Lounge", lat: 40.721998, lon: -73.986842 },
        title, kinds: ["live_music"], admission: "ticket", minAge: age, lateEntry: false,
        price: { min: dayOf, max: null, currency: "USD" },
        url: `https://mercuryeastpresents.com/tm-event/${slug}/`,
        tip: `${lineup} Doors at ${doors - 12} pm. ${age}+. Government-issued photo ID. Check tickets and fees. Day-of $${dayOf}.`,
        evidence: "Mercury East lists doors, age and day-of admission. No finish posted. ID policy at https://mercuryeastpresents.com/mercurylounge/faq/",
      });
    }

    function showroom(key: string, date: string, title: string, ticket: number, tip: string, kind = "live_music", hour = 19) {
      show(key, date, hour * 60, null, {
        place: { name: "Pianos, Showroom", lat: 40.721052, lon: -73.987751 },
        title, kinds: [kind], minAge: 21, admission: ticket === 0 ? "reservation" : "ticket",
        price: ticket === 0 ? { free: true } : { min: ticket, currency: "USD" },
        url: "https://pianosnyc.com/shows", tip: `${tip} Bring physical ID, 21+.`,
        evidence: `Pianos lists a ${hour - 12} pm Showroom event. Check the date on the venue calendar for ticket availability. ID policy at https://pianosnyc.com/faq`,
      });
    }
    for (const date of ["2026-12-16", "2026-12-17"]) {
      showroom("delicate-steve", date, "Catch Delicate Steve’s holiday show", 28.33,
        "Pick the right night on the calendar. It’s a two-night run in the Showroom.");
    }
    showroom("martin-rev", "2026-12-18", "See Martin Rev and Point Break 2 at a tribute to Suicide", 28.33,
      "Justin Strauss, Muscle Memory and Delicate Steve are also on the bill.");
    showroom("holiday-karaoke", "2026-12-19", "Sing holiday karaoke in the Pianos Showroom", 0,
      "Check the free Saturday ticket and ask how to join the song queue.", "nightlife");
    showroom("stereo-mandrax", "2026-12-20", "Catch Liz Lamere and Nightshining at Stereo Mandrax", 0,
      "RSVP for the free Sunday bill with Threat of Innocence.");
    showroom("nino", "2026-12-22", "Sing holiday karaoke with Nino in the Showroom", 10,
      "Look for the holiday karaoke ticket on the Tuesday calendar.", "nightlife");
    showroom("nothing-happens", "2026-12-23", "Catch the Nothing Happens Film Fest", 0,
      "Check the venue calendar for a free ticket to Wednesday’s screening.", "film");
    for (const [date, title, slug, runtime, afi] of [
      ["2026-12-24", "Die Hard", "die-hard-xmas-screening-free", 132, 55749],
      ["2026-12-25", "Die Hard 2", "die-hard-xmas-day-movie-screening-free", 124, 67916],
    ] as const) {
      // The advertised block includes the party. Use film runtime plus a buffer, not a posted finish.
      show("holiday-screening", date, 20 * 60, null, {
        place: { name: "Pianos, Showroom", lat: 40.721052, lon: -73.987751 },
        title: `Watch ${title} at Pianos`, kinds: ["film"], minAge: 21, contentRating: "R",
        admission: "reservation", price: { free: true }, lateEntry: false, typicalMinutes: runtime + 15,
        url: `https://posh.vip/e/${slug}`,
        tip: `${runtime} min film. Check free RSVP, space and screening time. Bring physical ID, 21+.`,
        evidence: `Pianos lists this 8 pm Showroom event and names ${title} on Posh. No film-only end or stock confirmed. Runtime and R rating: https://catalog.afi.com/Catalog/moviedetails/${afi}. ID: https://pianosnyc.com/faq`,
      });
    }
    showroom("santos", "2026-12-26", "Hear Santos in the Pianos Showroom", 17,
      "Look for the Saturday show at Pianos and check ticket fees.");
    showroom("theywantnick", "2026-12-27", "Catch TheyWantNick live at Pianos", 17,
      "Check the Sunday Showroom ticket and final price before going.");
    showroom("sneaki-bandit", "2026-12-29", "Hear Sneaki Bandit and Olivia Himes at Pianos", 17,
      "Tyler Berd and Emily Ringel share the bill. Check final ticket fees.");
    showroom("half-dizzy", "2026-12-30", "Catch Half Dizzy and Dead Vixens on a four-band bill", 17,
      "One ticket covers Regular Degular and Bad Static too.");
    showroom("galland", "2027-01-02", "Hear Jordan Galland, Only Son and Maya Luz", 17,
      "Three acts share the Showroom on the first Saturday of the year.");
    showroom("zerozero", "2027-01-08", "See Give My Remains to Broadway at ZeroZero’s showcase", 17,
      "Fashn and Elegy for Lenore round out the Friday lineup.");
    showroom("broken-vinyls", "2027-01-09", "See Broken Vinyls, Cestari, Lawns and Razaz on one bill", 10,
      "Choose the Saturday Showroom ticket for the four-band bill and check final fees.");
    showroom("grandma-drinks", "2027-01-14", "Catch Grandma Drinks, The Smugs and Bad Timing", 17,
      "Thursday’s Showroom ticket covers all three bands.");
    showroom("grey-oakes", "2027-01-15", "Hear Grey Oakes play an album release show", 17,
      "Look for the release gig on Friday’s Showroom calendar.");

    // Dec 20 check. The two curtains have different dates, including a New Year's Day matinee.
    // 155 First Ave, https://michaelminn.net/newyork/theatres/downtown/theatre-for-the-new-city/index.html
    for (const [start, days] of [
      [900, ["2026-12-26", "2026-12-27", "2026-12-30", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-10"]],
      [1200, ["2026-12-26", "2026-12-30", "2027-01-02", "2027-01-07", "2027-01-08", "2027-01-09"]],
    ] as const) {
      for (const day of days) {
        show("marionette-carol", day, start, start + 75, {
          place: { name: "Theater for the New City", lat: 40.728629, lon: -73.984884 },
          title: "Watch Scrooge and the ghosts in a marionette Christmas Carol",
          kinds: ["theatre", "live_music"], forKids: true, lateEntry: false, admission: "ticket",
          price: { min: 20, max: null, currency: "USD" },
          url: "https://theaterforthenewcity.net/shows/czechoslovak-american-marionette-theatre-a-christmas-carol-oy-hanukkah-merry-kwanzaa-happy-ramadan/",
          tip: "Hear a live choir in the Cabaret Theater. $20 regular, $15 for kids, students and seniors. Check seats and fees.",
          evidence: "The theater lists seven matinees and six evenings, 75 minutes without intermission. Discount eligibility varies by person.",
        });
      }
    }

    // The gift age range is not an entry restriction. Pin at https://westchester.kidsoutandabout.com/content/teatro-sea
    show("three-kings", "2027-01-06", 900, 1020, {
      place: { name: "The Clemente", lat: 40.719155, lon: -73.986263 },
      title: "See Teatro SEA’s giant Three Kings puppets and hear live Latin music",
      kinds: ["festivals", "live_music"], forKids: true, lateEntry: false, price: { free: true },
      url: "https://teatrosea.org/teatro-sea-presents-its-26th-annual-three-kings-day-celebration/",
      tip: "The procession starts at 3 pm at 107 Suffolk St. Check space at 212-529-1545. Gifts are limited to the first 1,000 kids 2–12.",
      evidence: "Teatro SEA lists a free community event on Jan 6, 3–5 pm, opening with the procession. Contact at https://teatrosea.org/",
    });
  }

  if (area === undefined || area === "les") {
    // Dec 21 check. 167 Orchard St, OpenStreetMap node 4426900990. One ticket covers both performances.
    for (const [date, start] of [["2026-12-26", 23 * 60], ["2026-12-27", 15]] as const) {
      show("slipper-midnight", date, start, null, {
        place: { name: "The Slipper Room", lat: 40.72141, lon: -73.98869 },
        title: "Catch Stache Novak’s bawdy variety show",
        kinds: ["theatre", "nightlife"], minAge: 21, admission: "ticket",
        price: { min: 25.63, currency: "USD" },
        url: "https://www.slipperroom.com/event-details/slipper-room-midnight-show-december-26",
        tip: "Check the Dec 26 Midnight Show ticket ($25.63 with fee). Enter on Stanton St. Seating isn’t guaranteed.",
        evidence: "Doors 10:45 pm. Shows at 11 pm and 12:15 am, finish unlisted. 21+, $25 + $0.63 service fee, no drink minimum. " +
          "Arrival allowed for either performance per https://www.slipperroom.com/bookinginfo",
      });
    }
    show("slipper-sundays", "2026-12-27", 20 * 60 + 30, null, {
      place: { name: "The Slipper Room", lat: 40.72141, lon: -73.98869 },
      title: "Catch Bastard Keith and Andrea Flow at Slippery Sundays",
      kinds: ["theatre", "nightlife"], minAge: 21, admission: "ticket",
      price: { min: 30.75, max: null, currency: "USD" },
      url: "https://www.slipperroom.com/event-details/slippery-sundays-december-27",
      tip: "Doors at 8pm. $30.75 general admission with fee. Enter on Stanton St. No drink minimum. Check tickets and seating.",
      evidence: "Dec 24 check. The dated venue page lists the 8:30 pm performance, 21+ entry, and $30 plus a $0.75 fee " +
        "for general admission. End and general admission inventory are unconfirmed.",
    });
  }

  events.push(...neighborhoodGigs(now, area), ...winterPrograms(now, area));
  return events.sort((a, b) => a.start.localeCompare(b.start));
}
