import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

const ZONE = "America/New_York";
type Listing = Omit<EventInput, "id" | "start" | "end" | "atBar">;

/** House calendars and ticket pages checked Dec 15–29, 2026. Each room is a bar,
 * including the daytime family shows. Never infer ticket stock or a repeat. */
export function neighborhoodGigs(now: Date, area?: string): EventInput[] {
  const events: EventInput[] = [];
  function gig(key: string, date: string, open: number, close: number | null, listing: Listing) {
    const start = fromLocal(date, open, ZONE);
    const end = close === null ? null : fromLocal(date, close, ZONE);
    if (now >= (end ?? start)) return;
    events.push({
      kinds: ["live_music"], ...listing, atBar: true, id: `gig:${key}:${date}:${open}`,
      start: start.toISOString(), end: end?.toISOString() ?? null,
    });
  }

  if (area === undefined || area === "les") {
    // 101 Avenue A, NYC Planning Geosearch address point.
    gig("night-club-101-nye-vinyl", "2026-12-31", 20 * 60, 28 * 60, {
      place: { name: "Night Club 101", lat: 40.725862, lon: -73.984038 },
      title: "Dance to vinyl disco for New Year’s Eve at Night Club 101",
      kinds: ["nightlife"], selfPaced: true, minAge: 21, admission: "reservation",
      price: { free: true },
      url: "https://ra.co/events/2613607",
      tip: "Downstairs disco and new wave. RSVP free, bring ID (21+). Check space and later admission.",
      evidence: "Dec 29 check. Lower East Record Club lists the downstairs party Dec 31, 8 pm–4 am, free RSVP and ages 21+. " +
        "The venue operator confirms $0 and 21+ through the same ticket link: https://www.knittingfactory.com/tm-event/no-cover-after-dark-nye-edition/. " +
        "RSVP stock and later admission are unconfirmed.",
    });

    // 116 Avenue C, NYC Planning Geosearch address point.
    gig("ding-a-ling-rumor", "2027-01-14", 21 * 60, 26 * 60, {
      place: { name: "Ding-a-Ling", lat: 40.724287, lon: -73.978412 },
      title: "Dance to reggaeton and hip-hop at RUMOR on Avenue C",
      kinds: ["nightlife"], selfPaced: true, minAge: 21, admission: "reservation",
      price: { free: true }, url: "https://partiful.com/e/0W38x2SAK5Ef9DuRnABR?source=discover",
      tip: "Two DJs at 116 Avenue C. Free RSVP, 21+. Check space, door rules and any drink minimum before leaving.",
      evidence: "Dec 29 check. Bradley John’s dated Partiful listing gives Jan 14, 9 pm–2 am at 116 Avenue C, free RSVP and ages 21+. " +
        "The organizer lists reggaeton, dembow and hip-hop with two DJs. Lineup, RSVP stock, drink minimum and later admission are unconfirmed.",
    });

    // Peck Slip Social, 36 Peck Slip; pin: https://maps.roadtrippers.com/us/new-york-ny/entertainment/peck-slip-social
    const peckSlip = { name: "Peck Slip Social", lat: 40.707562, lon: -74.001804 };
    gig("peck-slip-faustones", "2026-12-29", 19 * 60, 22 * 60, {
      place: peckSlip, title: "Hear the Fabulous Faustones at Peck Slip Social",
      selfPaced: true, url: "https://www.peckslipsocial.com/events/live-music-fabulous-faustones-2",
      tip: "Catch the 7pm set at 36 Peck Slip. Call 212-217-0449 for the cover, any minimum, age rules and seats.",
      evidence: "Dec 27 check. The venue posts the Fabulous Faustones from 7 to 10 pm on Dec 29. It does not give the cover, any minimum, age policy, capacity or late entry.",
    });
    gig("peck-slip-nye", "2026-12-31", 21 * 60, 23 * 60 + 59, {
      place: peckSlip,
      title: "Hear Sugar and the Highs at Peck Slip Social",
      selfPaced: true, price: { free: true },
      url: "https://www.peckslipsocial.com/events/c5zspazhkpkela8kmdf2acps5h998f",
      tip: "No cover for the 9pm band. Call 212-217-0449 before leaving to check space, age rules and any minimum.",
      evidence: "Dec 26 check. The venue lists Sugar and the Highs from 9 to 11:59 pm on New Year's Eve. " +
        "The Seaport lists no cover: https://theseaport.nyc/events/holiday-season/. Capacity and admission after the start are unconfirmed.",
    });

    // 178 Second Avenue, NYC Planning Geosearch address point.
    gig("pangea-hermida", "2026-12-27", 20 * 60 + 30, 22 * 60 + 30, {
      place: { name: "Pangea", lat: 40.730478, lon: -73.985896 },
      title: "Hear Gabriel Hermida play tango and flamenco guitar at Pangea",
      selfPaced: true, url: "https://www.pangeanyc.com/show/front-lounge-anyway-stories-gabriel-hermida-friends-830pm-no-cover/",
      tip: "No cover in the front lounge. Call 212-995-0900 about reservations, any food or drink minimum and age rules.",
      evidence: "Dec 27 check. Pangea lists Gabriel Hermida and friends in the front lounge from 8:30 to 10:30 pm. " +
        "It states no cover and gives a reservation phone, with no published front-lounge minimum, late entry or capacity.",
    });

    // Sour Mouse, 110 Delancey St; LES capture, OpenStreetMap node 11918630622.
    const sourMouse = { name: "Sour Mouse", lat: 40.7188557, lon: -73.9883675 };
    gig("sour-mouse-blues-rockets", "2026-12-29", 20 * 60 + 30, 23 * 60 + 59, {
      place: sourMouse, title: "Catch the NY Blues Rockets downstairs at Sour Mouse",
      selfPaced: true, minAge: 21, price: { free: true },
      url: "https://www.eventbrite.com/e/live-music-ny-blues-rockets-at-sour-mouse-no-cover-tickets-2006874333154",
      tip: "No cover, 21+. Online RSVP closes at 7:30pm. Without an RSVP, check door entry before leaving. Ask about any drink minimum.",
      evidence: "Dec 27 check. Sour Mouse's dated Eventbrite listing gives 8:30–11:59 pm, no cover and ages 21+, with online RSVP closing at 7:30 pm. " +
        "Door entry, capacity, drink minimum and late entry are unconfirmed.",
    });
    for (const [date, id] of [
      ["2026-12-30", "2006876714276"],
      ["2027-01-06", "2006889875642"],
    ] as const) {
      const participationFeeListed = date === "2026-12-30";
      gig("sour-mouse-russ-nolan", date, 20 * 60, 23 * 60, {
        place: sourMouse, title: "Hear saxophonist Russ Nolan’s live jazz at Sour Mouse",
        selfPaced: true, minAge: 21, price: { free: true },
        url: "https://www.eventbrite.com/e/russ-nolan-jazz-trio-and-jam-at-sour-mouse-no-cover-tickets-" + id,
        tip: "No cover, 21+. Online RSVP closes at 7pm. Check door entry without an RSVP. " +
          (participationFeeListed ? "Artist lists $5 to participate." : "Ask about any drink minimum."),
        evidence: "Dec 27 check. Each dated Sour Mouse listing gives live jazz and a jam from 8 to 11 pm, no cover and ages 21+. " +
          "The organizer's checkout lists a $0 admission RSVP and the offer closes at 7 pm. Door entry, capacity, drink minimum and late entry are unconfirmed." +
          (participationFeeListed ? " The artist separately lists a $5 participation fee for Dec 30 at https://russnolan.com/gigs/." : ""),
      });
    }

    gig("sour-mouse-star69", "2027-01-01", 22 * 60, 25 * 60, {
      place: sourMouse,
      title: "Hear Star69 play ’90s rock and funk at Sour Mouse",
      selfPaced: true, minAge: 21, price: { free: true },
      url: "https://www.eventbrite.com/e/star69-cover-band-at-sour-mouse-free-tickets-2007050679611",
      tip: "Free entry for the 10pm cover band. Bring ID (21+). Check RSVP, space and any drink minimum.",
      evidence: "Dec 26 check. Sour Mouse's dated listing names Star69 and lists free entry 10 pm–1 am, ages 21+. " +
        "The page does not confirm an RSVP requirement, capacity or admission after the start.",
    });
    gig("sour-mouse-scaries", "2027-01-02", 22 * 60, 25 * 60, {
      place: sourMouse,
      title: "Hear the Scaries and live karaoke at Sour Mouse",
      selfPaced: true, minAge: 21, price: { free: true },
      url: "https://www.eventbrite.com/e/scaries-cover-band-live-karaoke-at-sour-mouse-free-tickets-2007039512209",
      tip: "Free entry to listen, $5 to request a song. Bring ID (21+). Check RSVP, space and any drink minimum.",
      evidence: "Dec 26 check. Sour Mouse's dated listing gives a 10 pm to 1 am live karaoke program, free entry, $5 per request and ages 21+. " +
        "Listen to the band or request a song. The page does not confirm an RSVP requirement or admission after the start.",
    });
    gig("sour-mouse-nye-scaries", "2026-12-31", 21 * 60, 27 * 60, {
      place: sourMouse, title: "Go to Sour Mouse’s New Year’s Eve party",
      kinds: ["nightlife"], selfPaced: true, minAge: 21, admission: "ticket",
      price: { min: 14.75, currency: "USD" },
      url: "https://www.eventbrite.com/e/new-years-eve-lower-east-side-tickets-2005426031244",
      tip: "Ticket time 9pm. Scaries and DJ Nuisance. $14.75 general admission with fees, 21+. Check set times and tickets.",
      evidence: "Dec 27 check. Sour Mouse's Eventbrite ticket window is 9 pm–3 am; the venue flyer gives 8 pm for the wider party. " +
        "The organizer names the Scaries as the opening live band. The ticket picker shows $14.75 all-in General Admission, separate from group packages. " +
        "Set timing, ticket stock on arrival and late entry are unconfirmed. https://www.eventbrite.com/checkout-external?eid=2005426031244",
    });

    gig("sour-mouse-jazz-basement", "2027-01-04", 20 * 60 + 30, 23 * 60 + 30, {
      place: sourMouse,
      title: "Hear the Jazz in the Basement house band at Sour Mouse",
      selfPaced: true, minAge: 21, price: { free: true },
      url: "https://www.eventbrite.com/e/jazz-in-the-basement-and-jam-at-sour-mouse-no-cover-tickets-2006876521700",
      tip: "No cover for the 8:30pm house set. Open jam after 9:30 if time allows. Ages 21+. Check RSVP, space and any minimum.",
      evidence: "Dec 26 check. Sour Mouse lists a Monday house band with Charles Colizza and Trevor Robertson, no cover, 21+, and an open jam after 9:30 pm. " +
        "Robertson posts Jan 4, 8:30–11:30 pm at https://trevorrobertsonmusic.com/. Capacity and admission after the start are unconfirmed.",
    });

    gig("sour-mouse-brass", "2027-01-16", 22 * 60, 24 * 60, {
      place: sourMouse,
      title: "Hear Brass Meets World play throwback hits on horns at Sour Mouse",
      selfPaced: true, minAge: 21, price: { free: true },
      url: "https://www.sourmousenyc.com/events",
      tip: "Free show at 110 Delancey. Bring ID (21+). Check space, door entry and any drink minimum.",
      evidence: "Dec 29 check. The venue’s dated calendar lists Brass Meets World on Sat Jan 16 from 10 pm to midnight and marks it free. " +
        "Sour Mouse publishes a 21+ rule on Saturdays after 8 pm. Capacity, minimum purchases and late entry are unconfirmed.",
    });

    // Club Cumming, 505 E 6th St. LES capture, OpenStreetMap node 9147146733.
    const place = { name: "Club Cumming", lat: 40.7253473, lon: -73.9834179 };
    const calendar = "https://clubcummingnyc.com/schedule/";
    const piano = "4zxtyly3np2gz2h-bzgmd-xy38j-c489k-gk4jr-e8tsl-rlkbb-2ymdy-8rrdn-cdkp5-pmr23-mknje-hxmkp-nxj6g-779yx-jyn3n";
    for (const [date, suffix] of [["2026-12-21", ""], ["2026-12-28", "-mmmgj"]] as const) {
      gig("mondays-in-the-club", date, 1290, 1439, {
        place, url: calendar + piano + suffix, minAge: 21,
        title: "Gather around the piano with Lance Horne and Hunter Canning",
        tip: "No cover for Mondays in the Club. Check space around the piano and any drink minimum before heading over.",
        evidence: "Dated venue page lists the hosts, no cover and 9:30–11:59 pm. Piano and 21+ policy at https://clubcummingnyc.com/burlesque",
      });
    }
    // Dec 20 check. No cover is not a statement about the total cost.
    const craft = "9m94bn44p4czydk-hb4cr-kn8x3-e4f3r-st7ks-9acnk-l2exx-xm5js-jcknf-p2jrc-pz8rj-4fk64-dbzew-p583y-y5j6a-";
    for (const [date, suffix] of [["2026-12-22", "r62yt"], ["2026-12-29", "t5ezs"]] as const) {
      gig("make-it", date, 1080, 1200, {
        place, url: calendar + craft + suffix, minAge: 21, kinds: ["art"], lateEntry: false,
        title: "Join Brini Maxwell for Make It craft night",
        tip: "No cover, but there's a two-drink minimum. Check prices, space and what supplies to bring. Ages 21+.",
        evidence: "Dated Club Cumming calendar, formerly Knit @ Nite, 6–8 pm. Age policy at https://clubcummingnyc.com/burlesque",
      });
    }
    // Only the starting price is certain. The page does not confirm fees or remaining tiers.
    gig("ruckus-nye", "2026-12-31", 1260, 1620, {
      place, url: calendar + "ccnye27", minAge: 21, admission: "ticket", price: { min: 20, max: null, currency: "USD" },
      title: "Hear The Ruckus play funk, then dance into the new year",
      tip: "Doors at 8pm, funk at 9, dance party at 11:30. Check tickets and fees for the $20–30 general admission.",
      evidence: "Club Cumming lists a 9pm show after doors, then a dance party. The event ends at 3am on Jan 1. Ages 21+.",
    });
  }

  if (area === undefined || area === "les") {
    // LES capture, OpenStreetMap node 6991451741. Dated listings checked Dec 16, 18, 19 and 24.
    const place = { name: "11th St. Bar", lat: 40.7280803, lon: -73.9812286 };
    const url = "https://11thstbar.com/new-york-east-village-11th-st-bar-events";
    for (const [date, start, end, title, tip] of [
      ["2026-12-16", 1230, 1380, "Hear the Phil Kadet Quartet play A Charlie Brown Christmas", "Bobby Butler and Brian Senders join Kadet."],
      ["2026-12-17", 1260, 1380, "Catch the Hugh Pool Band playing Delta blues and rock", "Listen for Pool’s steel resonator guitar."],
      ["2026-12-20", 1080, 1260, "Sing Christmas carols with P.J. O’Connor’s band", "Join the neighborhood singalong at 6pm."],
      // The Dec 20 listing says 10 pm–2 am. The finish is on Monday.
      ["2026-12-20", 1320, 1560, "Hear Tony DeMarco’s traditional Irish session", "Guest players join in as the night goes on."],
      ["2026-12-21", 1200, 1380, "Hear the 11th St. Bar Quintet play Monday night jazz", "Listen for the tenor sax and trumpet."],
      ["2026-12-22", 1230, 1380, "Catch Chris Campion’s originals and covers", "Stay for the stories between songs."],
      ["2026-12-23", 1230, 1380, "Hear the Mark McKay Band play roots rock", "McKay plays with a rotating lineup."],
      ["2026-12-27", 1320, 1560, "Hear Tony DeMarco’s traditional Irish session", "Guest players join in as the night goes on."],
      ["2026-12-28", 1200, 1380, "Hear the 11th St. Bar Quintet play Monday night jazz", "Listen for the tenor sax and trumpet."],
      ["2026-12-30", 1230, 1380, "Hear James Maddock play folk and Americana", "Catch the former Wood member in a small room."],
      ["2027-01-06", 1230, 1380, "Catch Greg Humphreys & Friends in the East Village", "The Dillon Fence frontman joins local musicians."],
      ["2027-01-07", 1230, 1380, "Hear Jay Sanford play songs spanning decades", "Look for “Sanford:” on the Thursday calendar."],
      ["2027-01-12", 1230, 1380, "Hear the Bakersfield Breakers play instrumental surf rock", "Listen for vintage guitar covers alongside the trio’s originals."],
      ["2027-01-13", 1200, 1380, "Catch The Brothers Yee with P.J. O’Connor and Billy Ryan", "The band changes up the songs for its monthly residency."],
      ["2027-01-14", 1200, 1380, "Catch Muller and Kolker on a double bill", "Hear Mike Muller’s five-piece band and songwriter Kolker."],
    ] as const) {
      gig("11th-st", date, start, end, {
        place, url, title,
        tip: tip + " Call 212-982-3929 to check the cover, age rules and seating.",
        evidence: "11th St. Bar lists the start and finish at 510 E 11th St. No cover price or age policy listed for this show. https://11thstbar.com/",
      });
    }
    gig("11th-st", "2026-12-29", 1230, 1380, {
      place, title: "Hear Tarantinos NYC play surf guitar and soundtrack themes",
      url: "https://www.eventbrite.com/e/tarantinosnyc-the-11th-street-bar-tickets-2006729963340",
      minAge: 21, price: { free: true },
      tip: "Two sets from 8:30pm. Ages 21+. No cover. Call 212-982-3929 about seating and any drink minimum.",
      evidence: "The band's Dec 29 listing specifies ages 21+ and no cover. The venue calendar confirms the two sets: " + url,
    });

    // Checked Dec 21. Five Spot Jazz, 231 E 9th St, LES capture OSM node 13003153501.
    // The doors open at 5:30pm. Both quartets play from 8 to 10pm.
    const fiveSpot = { name: "Five Spot Jazz", lat: 40.7296107, lon: -73.9878145 };
    for (const [date, title, listing] of [
      ["2026-12-22", "Hear jazz violin with the Benjamin Sutin Quartet", "benjamin-sutin-quartet-at-five-spot-jazz-on-december-22"],
      ["2026-12-23", "Catch vocalist Noa Havakook and her quartet", "noa-havakook-quartet-at-five-spot-jazz-on-december-23"],
    ] as const) {
      gig("five-spot", date, 1200, 1320, {
        place: fiveSpot, title, url: "https://www.fivespotjazz.com/upcomingshows",
        price: { min: 20, max: null, currency: "USD" }, lateEntry: false,
        tip: "$20 music cover per person. Check Resy for seats and call 347-855-7768 about age rules and any food or drink minimum.",
        evidence: "Venue lists the quartet and set times. Weeknight cover and phone at https://www.fivespotjazz.com/resv " +
          "Dated listing: https://www.jazznearyou.com/nyc/events/" + listing,
      });
    }
  }

  if (area === undefined || area === "les") {
    // LES capture, OpenStreetMap node 9128276521. Time the visit from the first song, excluding the
    // half hour between doors and music. No separate tickets or late entry inferred.
    const place = { name: "The Delancey", lat: 40.717912, lon: -73.9853522 };
    const url = "https://thedelancey.com/live-music.html";
    gig("delancey", "2026-12-23", 18 * 60, 23 * 60 + 30, {
      place, url, title: "Hear Lindsay B. Davis open downstairs at Georgie’s",
      minAge: 21, admission: "reservation", selfPaced: true, lateEntry: false,
      tip: "Doors at 5:30, music at 6pm. Paige Lipsey follows at 7. RSVP, check the door price and bring ID to 168 Delancey St.",
      evidence: "Dec 20 check. Venue lists the bill and 21+ ID rule. For The Love Of Music lists set times and payment at the door. " +
        "https://www.eventbrite.com/e/kevinv-chosen-brotherbrandon-mikenunziante-paigel-lindsaydavis-tickets-2005155888239",
    });
    gig("delancey", "2026-12-26", 16 * 60 + 30, 22 * 60 + 30, {
      place, url, title: "Catch Joseph Sevier opening at Georgie’s",
      minAge: 21, admission: "reservation", selfPaced: true, lateEntry: false,
      tip: "Doors at 4, music at 4:30. The Gilad Bloom Band follows at 5:30. RSVP, check the door price and bring ID to 168 Delancey St.",
      evidence: "Dec 20 check. Venue lists the bill and 21+ ID rule. For The Love Of Music lists set times and payment at the door. " +
        "https://www.eventbrite.com/e/charmiec-jaeedarapper-brownbuddha-setfire2thestage-giladb-josephs-tickets-2004773803413",
    });
  }

  if (area === undefined || area === "les") {
    // NYC 311 address pin at 327 Bowery, service request 311-13652031.
    gig("wild-horses-two-step", "2026-12-30", 20 * 60, null, {
      place: { name: "Wild Horses", lat: 40.7257007168, lon: -73.9916803143 },
      title: "Try country two-step at Wild Horses",
      kinds: ["nightlife"], minAge: 21, price: { free: true },
      url: "https://wildhorsesnyc.com/tm-event/2-step-wednesday-5/",
      tip: "Two-step at 327 Bowery. Free entry, no ticket. Bring ID (21+). Check space and when the dancing ends.",
      evidence: "Dec 24 check. The venue lists its Dec 30 8 pm event as free, no tickets required and ages 21+. " +
        "The calendar gives the address: https://wildhorsesnyc.com/calendar/. The dated listing does not give an end or guarantee entry.",
    });
  }

  if (area === undefined || area === "yonkers") {
    // Same room and pin as the December open mic, 445 W 238th St.
    const place = { name: "An Beal Bocht Cafe", lat: 40.887373, lon: -73.904950 };
    const calendar = "https://www.anbealbochtcafe.com/events-programs";
    gig("micic", "2026-12-16", 1200, 1350, {
      place, title: "Hear Alma Micic sing with the Riverdale Jazz Series",
      admission: "ticket", url: calendar + "/riverdale-jazz-series-wrale-micic",
      tip: "Rale Micic, Tom Beckham and Alex Claffy join her. Use the café’s ticket link for the price and check age rules.",
      evidence: "The venue lists this Wednesday show from 8 to 10:30 pm and links to Riverdale Music Studio ticketing.",
    });

    for (const [date, start] of [
      ["2026-12-17", 1200], ["2026-12-19", 840], ["2026-12-19", 1200], ["2026-12-20", 840],
    ] as const) {
      gig("poor-mouth", date, start, start + 75, {
        place, title: "Catch Poor Mouth Theatre’s Sleeping Beauty pantomime",
        kinds: ["theatre"], forKids: true, minAge: 0, admission: "ticket", price: { min: 20, currency: "USD" },
        url: "https://www.zeffy.com/en-US/ticketing/sleeping-beauty-panto",
        tip: "Choose the right 75-minute show. Ages 13+ pay $20, kids 12 and under $15. One adult and one child cost $35.",
        evidence: "Poor Mouth Theatre Company lists both ticket tiers. Performance dates and times at " + calendar,
      });
    }

    for (const [date, slug, start, end, title] of [
      ["2026-12-20", "6swg4t9nsdntdk7hsxbktznkeshlgm", 930, 1110, "Hear Irish tunes with Lindsey Ceitinn and Michelle Bergin"],
      ["2026-12-20", "fm-collective", 1200, 1320, "Catch FM Collective’s Sunday night set"],
      // Artist background at https://ewharrismusic.com/about
      ["2026-12-23", "ew-harris-5", 1200, 1320, "Hear synth and guitar songwriter E.W. Harris in Riverdale"],
      ["2026-12-24", "john-shannon-walsh-christmas-eve-spectacular", 1200, 1350, "Spend Christmas Eve with John and Shannon Walsh"],
      ["2026-12-26", "quebecois-session-1-4pm", 780, 960, "Listen in on a Québécois music session"],
      ["2026-12-26", "the-mangles-4", 1200, 1320, "See The Mangles at a Riverdale pub"],
      ["2026-12-27", "b4lf68dp2p2wps52p4r9amnmetbsey", 930, 1110, "Hear Irish tunes with Lindsey Ceitinn and Michelle Bergin"],
      ["2027-01-02", "rob-armas-trio", 1200, 1320, "Catch the Rob Armas Trio up close in Riverdale"],
      ["2027-01-04", "yk5ewyda99p6wx4xz3y7gnn9djbbfy", 1200, 1439, "Hear Cover Collective play a Monday night set"],
      ["2027-01-09", "robert-mitchell", 1200, 1320, "Catch the Robert Mitchell Trio at an Irish café"],
      ["2027-01-22", "jamesons-revenge", 1200, 1380, "Spend a Friday night with Jameson’s Revenge"],
    ] as const) {
      gig("riverdale", date, start, end, {
        place, title, url: calendar + "/" + slug,
        tip: "Call 718-884-7127 about the cover, age rules and seats. Look for the café at 445 W 238th Street.",
        evidence: "An Beal Bocht lists a dated performance and finish but does not state a cover or age limit.",
      });
    }

    for (const [day, slug] of [
      ["05", "3nwf5tn4762enpgrzmkjjdscxd27s7"], ["12", "wa35hmm5zmwme8rhdrry8xepay5677"],
      ["19", "ysb6jkjpmawfm582wjsagj4xxwh68c"], ["26", "3w5dcrzwmhhwhzsphx6y5a6r56kwpd"],
    ] as const) {
      gig("open-mic", "2027-01-" + day, 1260, 1439, {
        place, title: "Catch Eric Sullivan’s open mic in Riverdale", kinds: ["live_music", "nightlife"],
        url: calendar + "/" + slug,
        tip: "Call 718-884-7127 for the cover and age rules. If you want to play, ask when the sign-up list opens.",
        evidence: "The café lists the Tuesday mic from 9 to 11:59 pm. Performer slots are unconfirmed.",
      });
    }
    gig("bennett", "2027-01-06", 1200, 1320, {
      place, title: "Play pub trivia with Rob Bennett", kinds: ["games", "nightlife"],
      url: calendar + "/b3ccak37b7ytblzeaxee6rbz2x352s",
      tip: "Call 718-884-7127 to check team sizes, entry fees and age rules before the first round.",
      evidence: "The café lists a two-hour trivia night on Wednesday, January 6.",
    });
  }

  if (area === undefined || area === "white_plains") {
    // Dec 22 check. 181 Mamaroneck Ave, map link at https://untappd.com/v/ron-blacks/27130
    const place = { name: "Ron Blacks Beer Hall", lat: 41.0284004, lon: -73.7647018 };
    const calendar = "https://ronblacks.com/white-plains-downtown-white-plains-ron-blacks-happy-hours-specials";
    for (const day of [22, 29]) {
      gig("ron-blacks-trivia", `2026-12-${day}`, 20 * 60, 21 * 60 + 30, {
        place, title: "Play team trivia with Paddy Tubz", kinds: ["games", "nightlife"], lateEntry: false,
        url: calendar,
        tip: "Go for the creative team name prize. Call 914-358-5811 to check fees, age rules and space.",
        evidence: `Ron Blacks lists Dec ${day} trivia from 8 to 9:30 pm with a creative team name prize. No entry price or age policy posted.`,
      });
    }
    gig("ron-blacks-open-mic", "2026-12-23", 20 * 60 + 30, 24 * 60, {
      place, url: calendar,
      title: "Hear the house band at Ron Blacks’ Wednesday open mic",
      tip: "Listen to the house band and musicians jam. Call 914-358-5811 for cover, age rules and space; ask how sign-up works.",
      evidence: "Dec 22 check. Ron Blacks lists its Wednesday open mic with the house band on Dec 23 from 8:30 pm to midnight. The page does not state a cover, age policy or performer availability. https://ronblacks.com/",
    });
  }

  if (area === undefined || area === "bronxville") {
    // OSM node 9349639203, 580 Gramatan Avenue, Fleetwood.
    const place = { name: "The Bayou", lat: 40.9261812, lon: -73.8357969 };
    const base = "https://www.bayourestaurantny.com/event/";
    for (const [day, slug, title] of [
      ["19", "post-road-band-the-bayou-2", "See Post Road Band play in a Cajun roadhouse"],
      ["26", "achievers-the-bayou", "Dance to Achievers’ Grateful Dead tribute in Fleetwood"],
    ] as const) {
      gig("bayou", "2026-12-" + day, 1260, null, {
        place, title, price: { min: 10, currency: "USD" }, url: base + slug + "/",
        tip: "The cover is $10. Call 914-668-2634 about seating, age rules and the last set.",
        evidence: "The Bayou advertises a 9 pm Saturday start and $10 admission. No finish or booking requirement listed.",
      });
    }
    gig("popa-chubby", "2026-12-31", 1230, null, {
      place, title: "Ring in the new year with Popa Chubby’s six-piece blues band",
      admission: "ticket", price: { min: 25, currency: "USD" },
      url: base + "new-years-eve-bash-featuring-popa-chubby-the-bayou/",
      tip: "Check fees and age rules on the $25 ticket. Call 914-668-2634 separately to reserve a table for dinner.",
      evidence: "The Bayou lists tickets, a special dinner menu and limited seating for its 8:30 pm New Year’s Eve party.",
    });
    gig("bayou-karaoke", "2027-01-01", 21 * 60, null, {
      place, title: "Sing karaoke or cheer on friends in Fleetwood", kinds: ["nightlife"],
      url: base + "karaoke-night-at-the-bayo/",
      tip: "Pick a song together. Call 914-668-2634 about sign-up, age rules and any cover at 580 Gramatan Ave.",
      evidence: "Dec 20 check. The Bayou lists karaoke at 9 pm on January 1. No finish, age limit or cover stated.",
    });

    // 28 Garth Road, Scarsdale. ArcGIS PointAddress match.
    gig("jackie-bs-parris", "2027-01-02", 21 * 60, 24 * 60, {
      place: { name: "Jackie B’s", lat: 40.9882643, lon: -73.8096804 },
      title: "Hear Gil Parris on guitar with singer Curtis Winchester",
      url: "https://curtiswinchester.com/calendar/",
      price: { free: true },
      tip: "No cover at 28 Garth Rd. Call 914-874-5328 about space, age rules and any food or drink minimum.",
      evidence: "Dec 25 check. Winchester’s calendar lists the Jan 2 set from 9 pm to midnight. The venue’s Events flyer confirms no cover: https://www.jackiebs.com/",
    });
  }

  if (area === undefined || area === "white_plains") {
    // Dec 20 check. Restaurant pin at 1128 North Street, Google Place ChIJIWRm_baWwokRmSiK-FBc-Cg.
    // https://www.restaurantji.com/ny/white-plains/north-street-tavern-and-wood-fired-pizza-/map/
    const tavern = { name: "North Street Tavern", lat: 41.0018391, lon: -73.7278158 };
    for (const [date, slug, title] of [
      ["2026-12-26", "srd4akaax5mdcnnfwdsbrxwezglmng", "Hear The Bookends play at North Street Tavern"],
      ["2026-12-31", "nye-with-dirty-water-dogs", "Count down to midnight with Dirty Water Dogs"],
      ["2027-01-08", "deep-cover-band", "Catch Deep Cover Band at North Street Tavern"],
      ["2027-01-09", "dj-lady-tita-disco-classics-party-3", "Dance to disco classics with Lady Tita"],
      ["2027-01-15", "dom-and-nick", "Hear the Dom and Nick Trio at North Street Tavern"],
      ["2027-01-16", "streets-of-the-bronx-2", "Catch Streets of the Bronx in White Plains"],
    ] as const) {
      const nye = date === "2026-12-31";
      const disco = date === "2027-01-09";
      gig("north-street", date, nye ? 1260 : 1140, nye ? 1440 : 1320, {
        place: tavern, title, url: "https://www.northstreettavern.com/live-music/" + slug,
        kinds: [disco ? "nightlife" : "live_music"],
        tip: disco
          ? "DJ Lady Tita spins disco and classics after dinner. Call 914-437-7111 for age rules, seating and any cover or minimum."
          : "Ask for a table near the music at 1128 North St. Call 914-437-7111 about seating, age rules and any cover or minimum.",
        evidence: "The venue lists this three-hour set and recommends reservations. No published cover or age rule. https://www.northstreettavern.com/visit",
      });
    }

    // The room adjoining the Capitol Theatre, OSM relation 12045867, Port Chester.
    const place = { name: "Garcia’s at the Capitol Theatre", lat: 41.001681, lon: -73.6652268 };
    const tickets = "https://www.ticketmaster.com/";
    for (const [date, act, id, title] of [
      // Band biography at https://www.stellabluesband.net/about
      ["2026-12-23", "stella-blues-band", "1D006564CEEA366D", "Catch Stella Blue’s Band playing the Grateful Dead"],
      ["2026-12-26", "sweet-n-meaty", "1D00655ED08A484C", "Catch Sweet n’ Meaty on the Saturday after Christmas"],
      ["2027-01-07", "the-dave-matthews-tribute-band", "1D006557016A667F", "Sing along with The Dave Matthews Tribute Band"],
      ["2027-01-09", "the-moonrise-cartel", "1D00655EC38A3FB4", "Hear The Moonrise Cartel and Unruly Mane in one night"],
      ["2027-01-14", "kovac-brothers", "1D006571F33A4653", "See the Kovac Brothers play a Thursday club show"],
      ["2027-01-21", "sugar-house", "1D006583EFE86521", "Catch Sugar House’s Thursday set in Port Chester"],
      // Venue biography at https://www.thecapitoltheatre.com/garcias-at-the-capitol-theatre/events/detail/the-ledbetters
      ["2027-01-29", "the-ledbetters", "1D00657097811C16", "Hear The Ledbetters take on Pearl Jam at Garcia’s"],
      ["2027-01-30", "liquorcake-kaintuck", "1D006588AD6C47FC", "Catch Liquorcake and Kaintuck on one bill"],
    ] as const) {
      const stamp = date.slice(5) + "-" + date.slice(0, 4);
      gig(id, date, 1200, null, {
        place, title, minAge: 21, admission: "ticket",
        url: `${tickets}${act}-port-chester-new-york-${stamp}/event/${id}`,
        tip: "Use the Garcia’s entrance beside the main theatre. Doors at 7 for an 8 pm show. Bring valid ID, 21+. Check ticket fees.",
        evidence: "Garcia’s ticket page lists doors, show time and the ID requirement. No verified finish or price.",
      });
    }

    // Dec 22 check. 181 Mamaroneck Ave, map link at https://untappd.com/v/ron-blacks/27130
    gig("ron-blacks-radio-bingo", "2026-12-24", 20 * 60, 22 * 60, {
      place: { name: "Ron Blacks Beer Hall", lat: 41.0284004, lon: -73.7647018 },
      title: "Sing along and play Radio Bingo on Christmas Eve", kinds: ["games", "nightlife"],
      price: { free: true }, lateEntry: false,
      url: "https://ronblacks.com/white-plains-downtown-white-plains-ron-blacks-happy-hours-specials",
      tip: "Play for free at 181 Mamaroneck Ave. Call 914-358-5811 to confirm Christmas Eve hours, age rules and space.",
      evidence: "The venue lists free-to-play Radio Bingo on Dec 24 from 8 to 10 pm. Phone at https://ronblacks.com/",
    });

    for (const [day, artist, slug, id] of [
      ["09", "Bob Marley", "bob-marley", "1D006572A943393B"],
      ["30", "Grateful Dead", "grateful-dead", "1D006572A948393E"],
    ] as const) {
      gig(id, "2027-01-" + day, 720, 780, {
        place, title: `Dance to ${artist} songs at a live show for kids`,
        forKids: true, minAge: 0, admission: "ticket", requiresAdultCompanion: true,
        url: `${tickets}the-music-of-${slug}-for-port-chester-new-york-01-${day}-2027/event/${id}`,
        tip: "Doors at 11:30. Kids need a parent or adult caregiver for the show. Ages 1 and under free. Check other tickets.",
        evidence: "Ticket page lists 11:30 doors and noon show. Organizer confirms a one-hour show, free through age one, and a parent or adult caregiver required for children. https://therockandrollplayhouse.com/faq",
      });
    }
  }
  if (area === undefined || area === "les") {
    // Checked Dec 21. 57 Grove Street, https://www.whereorg.com/arthurs-tavern-12032998
    const place = { name: "Arthur’s Tavern", lat: 40.733218, lon: -74.003471 };
    for (const [date, start, end, title, listing] of [
      // Dec 22 check. Each set has its own dated listing, including both Monday starts.
      ["2026-12-26", 1140, 1290, "Hear Axel Tosca mix Latin jazz and timba on piano",
        "axel-tosca/?begin=19%3A00%3A00&date=2026-12-26&endtime=21%3A30%3A00&id=7077"],
      ["2026-12-27", 930, 1080, "Catch guitarist Charlie Apicella & Iron City on Sunday afternoon",
        "charlie-apicella-trio/?begin=15%3A30%3A00&date=2026-12-27&endtime=18%3A00%3A00&id=6935"],
      ["2026-12-28", 1020, 1110, "Start the evening with the Anthony Bolden Trio on Grove Street",
        "anthony-bolden-trio/?begin=17%3A00%3A00&date=2026-12-28&endtime=18%3A30%3A00&id=11448"],
      ["2026-12-28", 1140, 1290, "Hear the Grove Street Stompers play traditional jazz",
        "the-grove-street-stompers/?begin=19%3A00%3A00&date=2026-12-28&endtime=21%3A30%3A00&id=6924"],
      ["2026-12-29", 1020, 1110, "Catch drummer Tomohiro Mori’s early set",
        "tomohiro-mori/?begin=17%3A00%3A00&date=2026-12-29&endtime=18%3A30%3A00&id=9311"],
      ["2026-12-30", 1140, 1290, "Hear Cuban singer Xiomara Laugart on Grove Street",
        "xioamara-laugart/?begin=19%3A00%3A00&date=2026-12-30&endtime=21%3A30%3A00&id=7286"],
    ] as const) {
      gig("arthurs", date, start, end, {
        place, title, url: "https://arthurstavern.nyc/events/" + listing,
        price: { min: 15, max: null, currency: "USD" }, lateEntry: false,
        tip: "No cover. $15 minimum per person per set. Cash only. Reserve on Resy or call 212-414-4314 to check seats and age rules.",
        evidence: "Dated calendar lists start and end. Walk-ins welcome, seats unconfirmed. Per-set minimum at https://arthurstavern.nyc/ and cash-only policy at https://resy.com/cities/new-york-ny/venues/arthurs-tavern",
      });
    }
    for (const [date, close, title, listing] of [
      ["2026-12-30", 24 * 60 + 30, "Hear Rich Townsend’s NighTrain play horn-driven blues",
        "rich-townsend-the-magnificent-nightrain/?begin=22%3A00%3A00&date=2026-12-30&endtime=00%3A30%3A00&id=9348"],
      ["2027-01-07", 24 * 60 + 30, "Hear Linda EPO blend jazz, funk and Caribbean soul",
        "linda-epo/?begin=22%3A00%3A00&date=2027-01-07&endtime=00%3A30%3A00&id=9360"],
      ["2027-01-08", 26 * 60, "Hear Bobby Harden and Off Da Hook play live soul",
        "bobby-harden-with-off-da-hook/?begin=22%3A00%3A00&date=2027-01-08&endtime=02%3A00%3A00&id=6929"],
    ] as const) {
      gig("arthurs", date, 22 * 60, close, {
        place, title, url: "https://arthurstavern.nyc/events/" + listing,
        price: { min: 15, max: null, currency: "USD" }, selfPaced: true, lateEntry: false,
        tip: "No cover. $15 minimum per person per set. Cash only. Call 212-414-4314 to check space, total and age rules.",
        evidence: "Dec 29 check. The venue gives each set's start and overnight end. The venue and its booking page confirm walk-ins, " +
          "a $15 minimum per person per set and cash only. Seats, age rules and admission after the start are unconfirmed. " +
          "https://arthurstavern.nyc/ https://resy.com/cities/new-york-ny/venues/arthurs-tavern",
      });
    }
  }
  return events.sort((a, b) => a.start.localeCompare(b.start));
}
