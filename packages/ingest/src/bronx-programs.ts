import { fromLocal } from "@outrn/core";
import type { EventInput } from "./events.js";

const zone = "America/New_York";
const waveHill = { name: "Wave Hill", lat: 40.897858, lon: -73.911449 };
const cafe = { name: "An Beal Bocht Cafe", lat: 40.887373, lon: -73.904950 };

/** Organizer calendars checked Dec 26. List only posted dates, with separate entry and closing times. */
export function bronxPrograms(now: Date): EventInput[] {
  const events: EventInput[] = [];
  function add(key: string, date: string, open: number, close: number, listing: Omit<EventInput, "id" | "start" | "end">) {
    const end = fromLocal(date, close, zone);
    if (end <= now) return;
    events.push({ ...listing, id: "bronx:" + key + ":" + date,
      start: fromLocal(date, open, zone).toISOString(), end: end.toISOString() });
  }

  // A separate ticket and equipment rules apply after the regular jumping hours.
  for (const date of ["2026-12-26", "2027-01-02", "2027-01-08", "2027-01-09"]) {
    add("glow", date, 20 * 60, 22 * 60, {
      title: "Jump under blacklights at Sky Zone’s GLOW trampoline session",
      place: { name: "Sky Zone Bronx", lat: 40.85972, lon: -73.89072 },
      url: "https://www.skyzone.com/bronx-ny/programs/glow/",
      kinds: ["sports"], admission: "ticket", lateEntry: false,
      requiresAdultCompanion: { underAge: 13 },
      price: { min: 42.99, max: null, currency: "USD" }, extraPurchaseRequired: true,
      tip: "GLOW includes a shirt. Bring or buy SkySocks. A parent or guardian signs the waiver for under-18s and stays for under-13s.",
      evidence: "Bronx lists the 8–10 pm Friday and Saturday program at $42.99. SkySocks required and sold separately. Skip New Year’s Day. Waiver and supervision rules at https://www.skyzone.com/faqs/ and schedule at https://www.skyzone.com/bronx-ny/ways-to-play/",
    });
  }

  // A Lights ticket works from 1 pm, but the lantern trails open at 4:30.
  for (const date of ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31",
    "2027-01-02", "2027-01-03"]) {
    add("lanterns", date, 16 * 60 + 30, 21 * 60, {
      title: "Take a lantern trail walk at the Bronx Zoo",
      place: { name: "Bronx Zoo, Bronx River Gate", lat: 40.853317, lon: -73.873344 },
      url: "https://bronxzoo.com/holiday-lights/tickets",
      kinds: ["festivals", "outdoors"], outdoors: true, weatherDependent: true,
      admission: "ticket", price: { min: 37.95, currency: "USD" },
      selfPaced: true, lateEntry: true, entryCutoff: fromLocal(date, 20 * 60, zone).toISOString(),
      tip: "Buy Holiday Lights tickets online first. Enter at Bronx River or Southern Blvd by 8 pm. Kids 3–12 $22.95, parking $22.",
      evidence: "Holiday Lights FAQ lists public dates, Signature prices, gate restrictions, weather closures and $22 parking. The reptile house stays open at night. https://bronxzoo.com/holiday-lights/faqs",
    });
  }

  // One exhibition visit per evening. The garden gate closes before last Conservatory admission.
  for (const [trio, dates] of [
    ["Skyler Floe Trio", ["2026-12-26", "2027-01-02"]],
    ["Samantha Louise Trio", ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"]],
  ] as const) for (const date of dates) {
    add("train-show", date, 17 * 60, 20 * 60, {
      title: "See model trains after dark at NYBG’s Holiday Train Show",
      place: { name: "New York Botanical Garden", lat: 40.862284, lon: -73.877399 },
      url: "https://www.nybg.org/event/holiday-train-show-2026/",
      kinds: ["museums", "festivals"], admission: "ticket",
      selfPaced: true, lateEntry: true, entryCutoff: fromLocal(date, 19 * 60, zone).toISOString(),
      tip: `Book a timed ticket. For the ${trio}, check that your visit fits a 5:15, 6:15 or 7:15 pm jazz set.`,
      evidence: "NYBG lists the extended 5–8 pm exhibit and the three jazz set starts without set durations. Last Garden entry 7 pm, Conservatory 7:15 pm. https://www.nybg.org/content/uploads/2026/11/Holiday-Train-Show-2026-Final-Press-Release.pdf",
    });
  }

  // Dots and Loops hangs in Wave Hill House. The midday closure at Glyndor Gallery does not apply.
  for (const date of ["2026-12-26", "2026-12-27", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-02", "2027-01-03"]) {
    const nye = date === "2026-12-31";
    add("dots-and-loops", date, 10 * 60, nye ? 14 * 60 + 30 : 16 * 60, {
      title: "Explore Dots and Loops at Wave Hill House",
      place: waveHill, url: "https://www.wavehill.org/calendar/dots-and-loops-jen-chen-su-huang-rita-maas-and-audra-wolowiec",
      kinds: ["art"], selfPaced: true, lateEntry: true,
      admission: "walk_in", price: nye ? { free: true } : { min: 10, currency: "USD" },
      tip: nye
        ? "See three artists turn musical scores into art. Free Thursday entry. House closes at 2:30 pm. Nonmember parking $13."
        : "See three artists turn musical scores into art, then step outside for Hudson views. Nonmember parking $13.",
      evidence: "Exhibition through Jan 3. House hours and Thursday admission at https://www.wavehill.org/visit and holiday exceptions at https://www.wavehill.org/calendar/new-years-eve-early-closing-2026",
    });
  }

  for (const date of ["2026-12-27", "2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31",
    "2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28"]) {
    add("garden-walk", date, 13 * 60, 13 * 60 + 45, {
      title: "Take a guided walk through Wave Hill’s winter garden and conservatory",
      place: waveHill, url: "https://www.wavehill.org/calendar/garden-conservatory-highlights-walk",
      kinds: ["outdoors"], outdoors: true, weatherDependent: true, forAdults: true,
      admission: "walk_in", price: { min: 10, currency: "USD" }, lateEntry: false,
      tip: "Meet at Perkins Visitor Center at 1 pm. Allow 30–45 minutes. Severe weather cancels the walk. Nonmember parking $13.",
      evidence: "Calendar shows 1–1:30 pm but the guide says up to 45 minutes, so budget the longer walk. Included in grounds admission. https://www.wavehill.org/visit",
    });
  }

  for (const date of ["2027-01-02", "2027-01-03"]) {
    add("calendar-art", date, 10 * 60, 13 * 60, {
      title: "Make a 2027 calendar with the kids at Wave Hill House",
      place: waveHill, url: "https://www.wavehill.org/calendar/family-art-project-create-your-year-3?date=" + date,
      kinds: ["art"], forKids: true, childProgram: {}, selfPaced: true, lateEntry: true,
      admission: "walk_in", price: { min: 10, currency: "USD" },
      tip: "Draw your favorite seasons. Storytime at 11:30 in the Gund Theater. Kids 6+ pay $4. Nonmember parking $13.",
      evidence: "Create Your Year, 10 am–1 pm both days. Drop-in policy at https://www.wavehill.org/education/children-and-families/the-family-art-project and grounds fees at https://www.wavehill.org/visit",
    });
  }

  add("birding", "2027-01-10", 9 * 60 + 30, 11 * 60 + 30, {
    title: "Spot winter birds on a guided walk with Ryan Mandelbaum",
    place: waveHill, url: "https://www.wavehill.org/calendar/winter-birding-and-nature-journaling",
    kinds: ["outdoors", "art"], outdoors: true, lateEntry: false,
    admission: "reservation", price: { min: 25, currency: "USD" },
    tip: "Beginners welcome. Write or sketch after the walk with materials provided. Register ahead as same-day space is limited.",
    evidence: "Wave Hill lists a two-hour bird walk and guided journaling on Jan 10 at $25, with advance registration encouraged.",
  });

  add("still-we-rise", "2027-01-08", 18 * 60, 22 * 60, {
    title: "Dance to live music at Still We Rise with soft(spaces)",
    place: { name: "The Bronx Museum of the Arts", lat: 40.831012, lon: -73.919861 },
    url: "https://bronxmuseum.org/event/first-friday-january27/",
    kinds: ["live_music", "art"], minAge: 21, selfPaced: true, lateEntry: false, admission: "reservation", price: { free: true },
    tip: "RSVP first. Write a letter to your future self or try the interactive mirror between songs. Ages 21+.",
    evidence: "First Friday is Jan 8, 6–10 pm. Independent activities and music allow a shorter visit. No late entry policy posted. Free with RSVP, optional donation. Registration through https://luma.com/bxfirstfriday2701",
  });

  for (const [date, slug] of [
    ["2027-01-09", "9hxr8n4fzw25egwft2lkb6ttlyznz9"],
    ["2027-01-23", "8j4e4w4s9zembmx6bnxrwmgrdf4559"],
  ] as const) {
    add("bluegrass", date, 11 * 60, 14 * 60, {
      title: "Catch Ron Zwerdling’s bluegrass jam in Riverdale",
      place: cafe, url: "https://www.anbealbochtcafe.com/events-programs/" + slug,
      kinds: ["live_music"], atBar: true, lateEntry: false,
      tip: "Call 718-884-7127 about sitting in, cover and age rules before bringing an instrument to 445 W 238th St.",
      evidence: "Café calendar lists a Saturday bluegrass jam from 11 am to 2 pm. No cover or participation terms posted.",
    });
  }
  add("craft-club", "2027-01-11", 19 * 60, 21 * 60, {
    title: "Join Caity Banga’s Craft Club in Riverdale",
    place: cafe, url: "https://www.anbealbochtcafe.com/events-programs/craft-club-wcaity-banga",
    kinds: ["art"], atBar: true, lateEntry: false,
    tip: "Call 718-884-7127 to check supplies, cost and age rules before heading to the café at 445 W 238th St.",
    evidence: "Café calendar confirms Craft Club on Jan 11 from 7 to 9 pm. Materials and cost unspecified.",
  });
  return events;
}
