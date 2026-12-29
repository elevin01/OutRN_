import { bronxPrograms } from "./bronx-programs.js";
import { yonkersBreak } from "./yonkers-break.js";
import { smithtownPrograms } from "./smithtown-programs.js";
import { localShows } from "./local-shows.js";
import { fromLocal, localClock } from "@outrn/core";
import type { EventInput } from "./events.js";

const ZONE = "America/New_York";

/** Public calendars checked December 15, 2026. Each visit has its own end, even during a long exhibition. */
export function seasonalEvents(now: Date, area = "white_plains"): EventInput[] {
  if (area === "bronx") return bronxPrograms(now);
  if (area === "bronxville") return yonkersBreak(now, area);
  if (area === "smithtown") return smithtownPrograms(now);
  if (area === "yonkers") {
    const start = fromLocal("2027-01-01", 630, ZONE);
    const end = fromLocal("2027-01-01", 780, ZONE);
    const hike: EventInput[] = now >= end ? [] : [{
      id: "saw-mill-first-day:2027-01-01", title: "Follow the buried Saw Mill River on a New Year’s Day hike",
      place: { name: "Philipse Manor Hall, 29 Warburton Ave", lat: 40.93556, lon: -73.89972 },
      start: start.toISOString(), end: end.toISOString(), kinds: ["outdoors"], outdoors: true,
      price: { free: true }, url: "https://www.philipsemanorhall.com/programs-and-events/2027-yonkers-first-day-hike-saw-mill-river-history",
      tip: "Follow the river’s old course on a hilly 2.5-mile loop. Call 914-965-4027 to preregister and check the weather.",
      evidence: "First Day Hike. Free, preregistration strongly recommended. Departs at 10:30 am sharp. Storms can cancel it.",
    }];
    const christmasEve = "2026-12-24";
    const santaEnd = fromLocal(christmasEve, 15 * 60, ZONE);
    const santa: EventInput[] = now >= santaEnd ? [] : [{
      id: `stew-leonards-santa:${christmasEve}`,
      title: "Take a free Santa photo at Stew Leonard’s",
      place: { name: "Stew Leonard’s, 1 Stew Leonard Drive", lat: 40.9737483, lon: -73.8645107 },
      start: fromLocal(christmasEve, 10 * 60, ZONE).toISOString(), end: santaEnd.toISOString(),
      kinds: ["festivals"], forKids: true, childProgram: {}, selfPaced: true,
      price: { free: true }, url: "https://stewleonards.com/press-releases/visual-composer-39733/",
      tip: "Look for the light-up brick castle. Call 914-375-4700 to confirm the session and when the line closes.",
      evidence: "Dec 24 check. The Yonkers store lists free Santa photos from 10 am to 3 pm on Dec 24, 2026. Store holiday hours and map pin at https://stewleonards.com/stew-leonards-locations/yonkers-store/",
    }];
    return [...hike, ...santa, ...crossCounty(now), ...foodTrucks(now), ...yonkersBreak(now, area),
      ...crestwoodWinterStation(now), ...untermyerFamilyCrafts(now)];
  }
  if (area !== "white_plains") return [];
  const events: EventInput[] = [];
  const today = localClock(now, ZONE).date;
  // UTC here is just a calendar counter. Resolve each opening and closing separately in New York.
  for (let day = Date.UTC(2026, 9, 17); day <= Date.UTC(2027, 0, 18); day += 86_400_000) {
    const calendar = new Date(day);
    const date = calendar.toISOString().slice(0, 10);
    if (date < today) continue;
    const weekday = calendar.getUTCDay();
    function visit(key: string, open: number, close: number, listing: Omit<EventInput, "id" | "start" | "end">) {
      const end = fromLocal(date, close, ZONE);
      if (end <= now) return;
      const start = fromLocal(date, open, ZONE);
      events.push({ ...listing, id: `${key}:${date}`, start: start.toISOString(), end: end.toISOString() });
    }

    // World Builders runs Oct 17 through Jan 17. Include only the public gallery hours.
    // The gallery notice rechecked Dec 29 confirms reopening Jan 2.
    const galleryClosed = date === "2026-11-26" || (date >= "2026-12-24" && date < "2027-01-02");
    if (date <= "2027-01-17" && (weekday === 0 || weekday >= 3) && !galleryClosed) {
      visit("world-builders", 12 * 60, 17 * 60, {
        title: "Explore art about AI at World Builders",
        place: { name: "ArtsWestchester, Peckham Gallery", lat: 41.031625, lon: -73.76606 },
        url: "https://artswestchester.org/gallery-exhibit/world-builders/",
        kinds: ["art"],
        programCategory: "gallery",
        selfPaced: true,
        lateEntry: true,
        tip: "See art about AI surveillance in a former bank. Free entry. City Center Garage at 237 Martine has $1.25/hr meters.",
        admission: "walk_in",
        price: { free: true },
        evidence: "Exhibition calendar and gallery hours. Closed Dec 24 through Jan 1. Admission is free with an optional donation. https://artswestchester.org/gallery/ https://artswestchester.org/contact-us/ https://www.cityofwhiteplains.com/332/Metered-Parking",
      });
    }

    // Dec 11 had a separate ceremony. Keep confirmed weather closures under
    // the original event IDs so a cached calendar cannot revive either night.
    if (date >= "2026-12-12" && date <= "2027-01-03") {
      const cancelled = date === "2026-12-24" || date === "2026-12-25";
      visit("untermyer-lights", 16 * 60 + 30, 20 * 60, {
        title: "Take a Walled Garden walk under 150,000 holiday lights",
        selfPaced: true,
        lateEntry: true,
        entryCutoff: fromLocal(date, 19 * 60 + 30, ZONE).toISOString(),
        ...(cancelled && { status: "cancelled" }),
        place: { name: "Untermyer Gardens", lat: 40.9670071, lon: -73.8861064 }, // Walled Garden, OSM way 405011846
        url: "https://www.untermyergardens.org/grand-holiday-illumination.html",
        kinds: ["festivals", "outdoors"],
        outdoors: true, weatherDependent: true,
        tip: "Follow the lit paths beside the waterways and retrace your steps. Last entry 7:30pm. Check for weather closures.",
        admission: "walk_in",
        price: { free: true },
        evidence: (cancelled ? `The Conservancy's weather notice cancels ${date}. https://www.untermyergardens.org/ ` : "") +
          "Only the Walled Garden is open, free and weather permitting. Last admission is 30 minutes before closing. https://www.untermyergardens.org/hours-and-directions.html",
      });
    }

    // The city asks skaters to call for holiday hours. Schools reopen January 4.
    const murrayJanuary = date >= "2027-01-05" && date <= "2027-01-10";
    if (murrayJanuary || (date >= "2026-12-15" && date <= "2026-12-23")) {
      const skate = (session: string, open: number) => visit(`murray-${session}`, open, open + 120, {
        title: "Join a public ice skating session at Murray’s",
        place: { name: "Murray's Skating Center", lat: 40.9521942, lon: -73.8572165 }, // OSM node 6628677370
        url: "https://www.yonkersny.gov/463/Public-Skating",
        kinds: ["sports"],
        selfPaced: true,
        tip: "Bring your own skates for $14 entry or pay $21 with rentals. Confirm the session and skate sizes before leaving.",
        price: { min: 14, max: 21, currency: "USD" },
        evidence: murrayJanuary
          ? "Dec 27 check. City of Yonkers publishes regular public sessions, $14 entry and $7 rentals. The city brochure flags Saturdays and holiday hours as subject to change. Confirm the session and rental sizes. https://www.yonkersny.gov/DocumentCenter/View/16980/FALL-GUIDE-2026"
          : "Dec 22 check. City of Yonkers lists $14 general admission and $7 skate rental. No rental inventory confirmed.",
      });
      if (weekday >= 2 && weekday <= 5) skate("morning", 10 * 60);
      if (weekday === 6 && !murrayJanuary) skate("afternoon", 12 * 60);
      if (weekday === 0) skate("afternoon", 13 * 60);
      if (weekday === 5 || (weekday === 6 && !murrayJanuary)) skate("evening", 20 * 60 + 30);
    }

    // The New Year's Day window introduces the new day-pass rates.
    if (date === "2027-01-01") {
      visit("wttc-new-year-open-play", 12 * 60, 22 * 60, {
        place: { name: "Westchester Table Tennis Center", lat: 41.130906, lon: -73.788428 },
        title: "Play a table tennis best-of-five at the New Year’s Day drop-in",
        kinds: ["sports"], admission: "walk_in", selfPaced: true, lateEntry: true,
        price: { min: 20, currency: "USD", youthRate: { under: 20, amount: 15 } },
        url: "https://www.westchestertabletennis.com/club-news.asp",
        tip: "Pay at the desk: $20 adults, $15 under 20. Paddles and balls included. Call 914-741-0738 about table space.",
        evidence: "Checked Dec 25. Club posts Jan 1 noon–10 pm and new day-pass rates. Pay at the front desk; table availability unconfirmed. https://www.westchestertabletennis.com/membership.asp",
      });
    }

    // The location advertises a separate two-day promotion, subject to lane space and rate changes.
    if (date === "2027-01-02" || date === "2027-01-03") {
      visit("bowlero-family-unlimited", 11 * 60, 15 * 60, {
        title: "Drop in for family bowling at Bowlero",
        place: { name: "Bowlero White Plains", lat: 41.038, lon: -73.7838 },
        kinds: ["sports", "games"], selfPaced: true, lateEntry: true,
        price: { min: 22.99, max: null, currency: "USD" },
        url: "https://www.bowlero.com/location/bowlero-white-plains/specials",
        tip: "Listed $22.99 each with shoes. Walk-in only. Call 914-948-2677 to confirm the price and lane wait.",
        evidence: "Dec 26 check. The location lists Family Unlimited Bowling Jan 2–3, 11 am–3 pm, with shoes. Walk-in only; rates, hours and lane availability are subject to change.",
      });
    }

    // Dec 26 recheck. The rink's regular public hours match the city's winter
    // brochure. Jan 1 is closed, and Jan 18 has a separate 1–3 pm session.
    const holidaySkate = (date >= "2026-12-28" && date <= "2026-12-31") ||
      (date >= "2026-12-26" && date <= "2027-01-03" && (weekday === 0 || weekday === 6));
    const regularSkate = (date >= "2026-12-15" && date <= "2026-12-23") ||
      (date >= "2027-01-08" && date <= "2027-01-17");
    const mlkSkate = date === "2027-01-18";
    if (holidaySkate || regularSkate || mlkSkate) {
      const ebersole = (session: "half-price" | "late" | "afternoon", open: number) => {
        const discount = session === "half-price";
        visit(`ebersole-${session}`, open, open + (discount ? 60 : 120), {
          title: discount ? "Skate for half price at Ebersole" : "Ice skate under the roof at Delfino Park",
          place: { name: "Ebersole Ice Rink", lat: 41.038501, lon: -73.755776 },
          url: mlkSkate ? "https://fliphtml5.com/ghehn/obnv/#p=26"
            : "https://www.cityofwhiteplains.com/facilities/facility/details/Ebersole-Ice-Rink-40",
          kinds: ["sports"], selfPaced: true, outdoors: true,
          tip: discount
            ? "$6 adult entry, $12 with rentals. Covered outdoor rink. Call 914-422-1390 for ice conditions and rentals."
            : "Covered outdoor rink. $12 adult, $10 youth, $7 senior. Rentals +$6 ($18/adult, $36/two). Call 914-422-1390 for ice/rentals.",
          price: { min: discount ? 6 : 12, max: discount ? 12 : 18, currency: "USD" },
          evidence: mlkSkate ? "City of White Plains 2026–27 Recreation & Parks winter brochure, page 26: Jan 18 public skate 1–3 pm. https://fliphtml5.com/ghehn/obnv/"
            : "City of White Plains rink page and public session flyer confirm hours, adult admission and $6 rentals. https://www.cityofwhiteplains.com/ImageRepository/Document?documentId=12904",
        });
      };
      // Leave out residents-only, adults-only and pickup hockey sessions.
      if (regularSkate && weekday === 5) {
        ebersole("half-price", 17 * 60 + 50);
        ebersole("late", 20 * 60 + 15);
      }
      if (holidaySkate || mlkSkate || weekday === 0 || weekday === 6) ebersole("afternoon", 13 * 60);
    }
  }
  return events.sort((a, b) => a.start.localeCompare(b.start));
}

/** A single complete snapshot per area so importing shows cannot retire seasonal visits. */
export function guideEvents(now: Date, area = "white_plains"): EventInput[] {
  return [...seasonalEvents(now, area), ...localShows(now, area)]
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id));
}

function untermyerFamilyCrafts(now: Date): EventInput[] {
  return ["2026-12-27", "2027-01-03"].flatMap(date => {
    const end = fromLocal(date, 18 * 60, ZONE);
    if (now >= end) return [];
    return [{
      id: `untermyer-family-shakers:${date}`,
      start: fromLocal(date, 16 * 60, ZONE).toISOString(), end: end.toISOString(),
      place: { name: "Charles Cola Community Center", lat: 40.9660028, lon: -73.8859319 },
      title: "Make a glow-in-the-dark musical shaker at Untermyer",
      kinds: ["art"], forKids: true, childProgram: {}, selfPaced: true, lateEntry: true,
      admission: "walk_in", price: { free: true }, url: "https://www.untermyergardens.org/for-kids.html",
      tip: "Make and decorate a shaker indoors at the Cola Community Center, 945 North Broadway. Free, no reservation.",
      evidence: "Dec 27 check. The conservancy lists the family craft 4–6 pm on Dec 27 and Jan 3. Facility pin and address: https://www.yonkersny.gov/Facilities/Facility/Details/Charles-Cola-Community-Center-23",
    }];
  });
}


/** YPL lists the all-day craft station. Use the branch's full hours on the retained dates. */
function crestwoodWinterStation(now: Date): EventInput[] {
  const events: EventInput[] = [];
  for (const [day, open, close] of [
    ["2026-12-28", 600, 1020], ["2026-12-29", 720, 1200],
  ] as const) {
    const end = fromLocal(day, close, ZONE);
    if (now >= end) continue;
    events.push({
      id: "crestwood-winter-station:" + day, start: fromLocal(day, open, ZONE).toISOString(), end: end.toISOString(),
      place: { name: "Crestwood Library", lat: 40.9618194, lon: -73.8232742 }, // 16 Thompson St, city parcel 4.-4562-40
      title: "Make a winter card with the kids at Crestwood Library",
      kinds: ["art"], forKids: true, childProgram: { supervisionUnder: 9 },
      selfPaced: true, lateEntry: true, admission: "walk_in", price: { free: true },
      url: "https://www.ypl.org/event/winter-wonderland-holiday-activity-station-122743",
      tip: "Cards in the Children’s Room during library hours. Under 9s need a caregiver aged 13+. Call 914-779-3774 for supplies.",
      evidence: "Dec 26 check. All-day station through Dec 31. Hours: https://www.ypl.org/crestwood-library. " +
        "Free public drop-in per https://www.ypl.org/policies/use-library-facilities. " +
        "Supervision: https://www.ypl.org/policies/policy-use-childrens-departments",
    });
  }
  return events;
}

/** The market and center hours overlap for these full sessions. The dated Jan 1
 * listing confirms New Year's Day. Keep dates with conflicting closing times out. */
function foodTrucks(now: Date): EventInput[] {
  const rows: EventInput[] = [];
  for (const day of ["2026-12-23", "2026-12-26", "2026-12-30", "2027-01-01", "2027-01-02"]) {
    const end = fromLocal(day, 20 * 60, ZONE);
    if (now >= end) continue;
    rows.push({
      id: "cross-food-trucks:" + day, start: fromLocal(day, 12 * 60, ZONE).toISOString(), end: end.toISOString(),
      title: "Try Cross County’s holiday food trucks on The Green",
      place: { name: "Cross County Center, The Green", lat: 40.92689, lon: -73.85303 },
      url: "https://www.crosscountycenter.com/event/44317-holiday-food-truck-market",
      kinds: ["food", "markets"], outdoors: true, weatherDependent: true, selfPaced: true, lateEntry: true, admission: "walk_in",
      tip: "Look for El Patio’s Dominican food or Matrix on the Go’s Jamaican menu. Check trucks, prices and weather before leaving.",
      evidence: "Dec 29 check. The center lists noon–8 pm, weather permitting. Center hours at https://www.crosscountycenter.com/hours. " +
        "Dated New Year's Day listing: https://riverjournalonline.com/event/cross-county-center-holiday-food-truck-market/2027-01-01/",
    });
  }
  return rows;
}

/** Published hours are a sequence of 50-minute starts, not a continuous late-entry window. */
function crossCounty(now: Date): EventInput[] {
  const rows: EventInput[] = [];
  for (const [days, first, close] of [
    [["2026-12-19", "2026-12-26", "2027-01-02"], 13, 19],
    [["2026-12-20", "2026-12-27", "2027-01-03"], 13, 18],
    [["2026-12-21"], 14, 18],
    [["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"], 12, 16],
    [["2027-01-01"], 15, 19],
  ] as const) for (const day of days) for (let hour = first; hour < close; hour++) {
    const start = fromLocal(day, hour * 60, ZONE);
    const end = new Date(+start + 50 * 60_000);
    if (now >= end) continue;
    // Keep the original session IDs so older listings cannot revive the cancelled date.
    const cancelled = day === "2026-12-24" || day === "2026-12-28";
    rows.push({
      id: "cross-rink:" + day + ":" + hour, start: start.toISOString(), end: end.toISOString(),
      ...(cancelled && { status: "cancelled" }),
      title: "Skate on Cross County’s pop-up synthetic rink",
      place: { name: "Cross County Center, Center Court", lat: 40.92689, lon: -73.85303 },
      url: "https://www.crosscountycenter.com/event/32117-pop-up-ice-skating-rink",
      kinds: ["sports"], price: { min: 12, currency: "USD" }, outdoors: true, weatherDependent: true, admission: "walk_in", lateEntry: false,
      ageOrHeight: { years: 5, inches: 42 },
      tip: "Skates included. Card only. Ages 5+ or 42 inches tall. Check weather closures and arrive before the hour.",
      evidence: (cancelled ? `Dec 29 check. The center marks ${day} noon–4 pm cancelled. `
        : "Ages 5+ or 42 inches tall. Hourly 50-minute walk-ins, weather permitting. ") +
        "https://www.crosscountycenter.com/event/32117-pop-up-ice-skating-rink",
    });
  }
  return rows;
}
