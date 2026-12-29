import type { BookingRates } from "@outrn/core";
import { matchesMood } from "./mood.js";
import { dayPart, subtypeOf } from "./daypart.js";
import { addMinutes, CUISINE_CATEGORIES, cuisineMatches, isDrinkTitle, servesDiet, DEFAULT_MAX_TRAVEL_MINUTES, DEFAULT_PARKING_BUFFER_MINUTES, estimateTravel, fromLocal, localClock, minutesBetween, ownValue, PROGRAMME_CATEGORIES, websiteUrl, type Attribute, type Category, type GameRates, type LaneRates, type OpenInterval, type ReducedAdmission, type Restroom, type RoomHourPeak, type RoomHourSchedule } from "@outrn/core";
import { evaluateHours, isHoursValue } from "@outrn/facts";
import SunCalc from "suncalc";
import { destinationOf, isStreetArt, maxTravelFor, openDawnToDusk } from "./destination.js";
import type { Candidate, CategoryPolicy, Evaluation, ExclusionCode, NearbyParking, ReasonCode, RequestContext, Timing, TimingBase } from "./types.js";
import { conditionsFor, waitMayNotFit } from "./conditions.js";
import { cuisinesOf } from "./cuisine.js";
import { dietLevelsOf, dietsFromNameOnly, hasFeature } from "./offers.js";
import type { YouthRate } from "@outrn/core";
import { parkingMinutesFor, parkingOpenFor } from "./parking.js";
import { FOOD_CATEGORIES, hasDropInWindow, hasOutingTipAt, isCounterService, isTakeout, TAKEOUT_MINUTES, takeoutOf, visitFor } from "./visit.js";
import type { AdultCompanionRule, AgeOrHeight } from "@outrn/core";

/**
 * Feasibility: can this person arrive, get in, and have enough useful time before the earlier
 * of closing and their own deadline? Published facts are hard; estimates never exclude on their
 * own — they downgrade to "check first".
 *
 *   arrival        = depart + travel + admission buffer
 *   latest_arrival = published admission cutoff (hard) | category default (estimate → check first)
 *                    | a restaurant's published last orders (kitchen close − time to order, hard)
 *   latest_finish  = min(effective close, deadline)
 *   useful         = latest_finish − arrival     must clear min useful duration
 */

/** Minutes a table needs to get its order in before the kitchen closes. */
export const ORDER_MINUTES = 15;

/**
 * A public park with no listed hours is usually open dawn to dusk (roadmap decision 8). How sure that
 * is: an estimate from the kind of place, not its own record.
 */
export const DAWN_TO_DUSK_CONFIDENCE = 0.4;

/** Sunrise and sunset where the place is, on the local day of `at`. */
export function daylightOn(c: Candidate, at: Date): { rise: Date; set: Date } | null {
  const t = SunCalc.getTimes(fromLocal(localClock(at, c.timezone).date, 12 * 60, c.timezone), c.point.lat, c.point.lon);
  return Number.isNaN(t.sunrise.getTime()) || Number.isNaN(t.sunset.getTime()) ? null : { rise: t.sunrise, set: t.sunset };
}

/**
 * A daylight visit to a park with no hours of its own: from arrival (or sunrise, if that still fits)
 * to sunset or the user's deadline. Null when the visit does not fit in daylight.
 */
function daylightVisit(c: Candidate, arrival: Date, deadline: Date, minimumAt: (at: Date) => number): { opensAt: Date | null; dusk: Date } | null {
  const sun = daylightOn(c, arrival);
  if (!sun || arrival >= sun.set) return null;
  const opensAt = arrival < sun.rise ? sun.rise : null;
  const end = sun.set < deadline ? sun.set : deadline;
  return +(opensAt ?? arrival) <= +addMinutes(end, -minimumAt(opensAt ?? arrival)) ? { opensAt, dusk: sun.set } : null;
}

/**
 * Youngest person in the party: a number when known, "minor" when company is family and no age was
 * given (a child of unknown age), undefined when there is no reason to assume a minor.
 */
export function partyYoungest(ctx: Pick<RequestContext, "youngestAge" | "company">): number | "minor" | undefined {
  if (typeof ctx.youngestAge === "number") return ctx.youngestAge;
  return ctx.company === "family" ? "minor" : undefined;
}

/** Whether anyone under 18 is going: a family of unknown ages, or a youngest age under 18, whatever the company. */
/** "Open late" is the evening's: a close at 9pm or after (past midnight too), not a library's 5pm. */
const OPEN_LATE_FROM_HOUR = 21;
const MIN_HOURS_CONFIDENCE = 0.4;
function closesLate(closesAt: Date, arrival: Date, timeZone: string): boolean {
  const c = localClock(closesAt, timeZone);
  return c.date !== localClock(arrival, timeZone).date || c.hour >= OPEN_LATE_FROM_HOUR;
}

export function minorInParty(ctx: Pick<RequestContext, "youngestAge" | "company">): boolean {
  const youngest = partyYoungest(ctx);
  return youngest === "minor" || (typeof youngest === "number" && youngest < 18);
}

/**
 * How long a cinema, theatre or music venue with nothing listed needs, when all we know is its own
 * site lists what's on: a feature and its trailers, a play, a set. Their category policies have no
 * minimum (a listed occurrence brings its own duration), and a bare venue must not borrow that zero.
 */
export const UNLISTED_PROGRAMME_MINUTES: Readonly<Partial<Record<Category, number>>> = { cinema: 120, theatre: 120, live_music: 90 };

/** Places that close by the evening: a gallery, a library, a bookshop. */
const DAYTIME: ReadonlySet<Category> = new Set(["museum", "gallery", "library", "bookshop", "garden"]);

/**
 * Whether the close of one interval of a place's hours looks mistyped for its kind: past 11pm, or
 * into the next morning, at a place that closes by the evening ("10:00-06:00" for 18:00, "10:00-10:00"
 * for 22:00, a library to midnight). Only that interval is doubted: the schedule's other days, its
 * closed days and other seasons, and this interval's opening are read as listed. One open from
 * midnight (round the clock, a 24/7 study hall) is not doubted.
 */
export function doubtfulClose(category: Category, interval: OpenInterval, timeZone: string): boolean {
  if (!DAYTIME.has(category)) return false;
  // By the wall clock on both ends, not elapsed time: a day the clocks change is 23 or 25 hours long.
  const opens = localClock(interval.open, timeZone);
  const closes = localClock(interval.close, timeZone);
  return opens.minutes > 0 && (closes.date !== opens.date || closes.minutes > 23 * 60);
}

/** A venue's minimum admission age, if any fact states or estimates one (0 = no limit). */
export function ageLimitOf(c: Candidate): { minAge: number; isEstimate: boolean } | null {
  const f = c.facts.age_limit;
  const minAge = (f?.value as { minAge?: unknown } | undefined)?.minAge;
  if (f && typeof minAge === "number") return { minAge, isEstimate: f.evidenceClass === "estimate" };
  // A drink event with no age stated, by it or its venue, is probably 21+ wherever it is held: an
  // estimate, so Check first for a party with a minor and never an exclusion, as HAPPY_HOUR is never
  // offered to one.
  return isDrinkEvent(c) ? { minAge: 21, isEstimate: true } : null;
}

// A walk-in group can leave its meeting point. Do not infer a late start
// from the absence of registration, or from broad interests like "outdoors".
function leavesMeetingPoint(title: string): boolean {
  const words = title.replace(/[-\s\u2010-\u2014]+/g, " ");
  if (/\bself ?(?:guided|paced)\b/i.test(words)) return false;
  return /\b(?:hiking club|(?:guided|group|ranger led) (?:nature )?(?:hike|walk|tour)|(?:bird(?:ing)?|nature) walk|walking tour)s?\b/i.test(words);
}

/** Drink is the event (a wine tasting, a beer garden, a bar crawl) by its kinds or its title, or it is a night out (a club night) by its kinds. */
function isDrinkEvent(c: Candidate): boolean {
  if (c.kind !== "occurrence") return false;
  const kinds = (c.facts.event_kind?.value as { interests?: unknown } | undefined)?.interests;
  if (Array.isArray(kinds) && (kinds.includes("drinks") || kinds.includes("nightlife"))) return true;
  return isDrinkTitle(c.occurrence?.title ?? c.name);
}

/** A filter can match a venue's activity or an event's program.
 * Age, admission and ranking still use the host category. */
function matchesCategory(c: Candidate, wanted: Category[]): boolean {
  if (wanted.includes(c.category)) return true;
  if (c.kind !== "occurrence") {
    return wanted.includes("bowling") && c.category === "bar" && subtypeOf(c) === "bowling_bar";
  }
  const kind = c.facts.event_kind?.value as { interests?: unknown; programCategory?: unknown } | undefined;
  const tags = kind?.interests;
  if (!Array.isArray(tags)) return false;
  if (wanted.includes("gallery") && kind?.programCategory === "gallery" && tags.includes("art")) return true;
  if (wanted.includes("live_music") && tags.includes("live_music")) return true;
  if (wanted.includes("theatre") && tags.includes("theatre")) return true;
  if (wanted.includes("cinema") && tags.includes("film")) return true;
  // Only participatory sessions, not sports tickets or exhibitions with the same broad interest.
  if (!wanted.includes("activity")) return false;
  const title = c.occurrence?.title ?? c.name;
  if (/\b(?:watch|screening|spectator|vs\.?|exhibition|performance)\b/i.test(title)) return false;
  if (tags.includes("sports") && /\b(?:skate|skating session|open gym|clinic|class|lessons?|pickup|drop-in)\b/i.test(title)) return true;
  if ((tags.includes("games") || tags.includes("art")) &&
    /\b(?:workshop|make|mix paint|decorate|class|board game night|open studio|paint your own)\b/i.test(title)) return true;
  // Games can describe a spectator event or an incidental part of a party.
  // Require a named game and evidence that the attendee can take part.
  return tags.includes("games") &&
    !/\b(?:watching|audience|spectat(?:e|ing|ors)|screenings|versus|exhibitions|performances|film|movie|documentary|lectures?)\b/i.test(title) &&
    /\b(?:play|join|pick|solve|build|team up)\b/i.test(title) &&
    /\b(?:trivia|bingo|puzzles?|lego|chess|tabletop|mah[- ]?jongg?|board[- ]games?)\b/i.test(title);
}

export function deadlineOf(ctx: RequestContext): Date {
  if (ctx.endAt) return ctx.endAt;
  return addMinutes(ctx.now, ctx.windowMinutes ?? 180);
}

function fact<T = unknown>(c: Candidate, a: Attribute): { value: T; confidence: number; isEstimate: boolean } | null {
  const f = c.facts[a];
  if (!f) return null;
  return { value: f.value as T, confidence: f.confidence, isEstimate: f.evidenceClass === "estimate" };
}

export interface FeasibilityOutcome {
  class: Evaluation["class"];
  excludedBy: ExclusionCode | null;
  reasons: ReasonCode[];
  unresolved: ReasonCode[];
  timing: Timing | null;
  cta: Evaluation["cta"];
  price: Evaluation["price"];
  /** The applicable price when the headline minimum requires a larger group. */
  visitPrice?: Candidate["facts"]["price"];
  expiredGuideAt?: Date;
  evidenceConfidence: number;
}

/**
 * A restaurant's published kitchen hours at `at`: when food is served and the last moment to order.
 * "closed" when the kitchen is shut then and does not reopen; null when no published, parseable
 * kitchen schedule applies (the category's kitchen offset stands in).
 */
export function kitchenAt(c: Candidate, at: Date): { opensAt: Date | null; openUnconfirmed?: boolean; lastOrder: Date } | "closed" | null {
  if (c.category !== "restaurant") return null;
  const k = fact(c, "kitchen_hours");
  if (!k || k.isEstimate || !isHoursValue(k.value)) return null;
  const ev = evaluateHours(k.value, at, c.timezone, c.point);
  if (ev.parseError || ev.always) return null;
  if (!ev.interval || (!ev.openNow && ev.interval.open <= at)) return "closed";
  const lastOrder = addMinutes(ev.interval.close, -ORDER_MINUTES);
  const opensAt = ev.openNow ? null : ev.interval.open;
  if (lastOrder < (opensAt ?? at)) return "closed";
  return { opensAt, openUnconfirmed: !!ev.openUnconfirmed, lastOrder };
}

/** Exclusions a visit at another time or of another length could avoid. */
const TIME_EXCLUSIONS: ReadonlySet<ExclusionCode> = new Set(["NOT_ENOUGH_TIME", "CLOSED_ON_ARRIVAL", "KITCHEN_CLOSED", "EVENT_ENDS_AFTER_DEADLINE"]);

export function evaluateFeasibility(c: Candidate, ctx: RequestContext, policy: CategoryPolicy): FeasibilityOutcome {
  // Only change category estimates. A published service duration, last order or lead time still wins.
  if (isCounterService(c)) {
    policy = { ...policy, minUsefulMinutes: 20, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: 20 };
  }
  // Allow for a short stop to see one work from the sidewalk.
  if (isStreetArt(c)) policy = { ...policy, minUsefulMinutes: 15 };
  const r = evaluateWithParking(c, ctx, policy);
  // When a scheduled closure is what leaves no worthwhile visit, the place is closing for good, not
  // short of time: more time would not admit it. Decided exactly, by the same visit without it.
  if (r.excludedBy && TIME_EXCLUSIONS.has(r.excludedBy) && c.facts.scheduled_closure) {
    const { scheduled_closure: _closure, ...facts } = c.facts;
    if (evaluateWithParking({ ...c, facts }, ctx, policy).class !== "ineligible") return { ...r, excludedBy: "CLOSED_PERMANENTLY" };
  }
  return r;
}

/**
 * A drive parks at the nearest public parking that works for the visit and is open from parking
 * until the car is collected. With none, the plan names no lot and allows the area's usual time to
 * find a space.
 */
function evaluateWithParking(c: Candidate, ctx: RequestContext, policy: CategoryPolicy): FeasibilityOutcome {
  for (const lot of ctx.mode === "drive" ? (c.parkingOptions ?? []) : []) {
    const r = evaluateVisit(c, ctx, policy, lot);
    if (r.class !== "ineligible" && r.timing && parkingOpenFor(lot, r.timing, c.timezone)) return r;
  }
  return evaluateVisit(c, ctx, policy, null);
}

function evaluateVisit(c: Candidate, ctx: RequestContext, policy: CategoryPolicy, lot: NearbyParking | null): FeasibilityOutcome {
  const reasons: ReasonCode[] = [];
  const unresolved: ReasonCode[] = [];
  const out = (excludedBy: ExclusionCode): FeasibilityOutcome => ({ class: "ineligible", excludedBy, reasons, unresolved, timing: null, cta: null, price: priceOf(c, ctx).price, evidenceConfidence: 0 });

  if (c.excluded) return out("EXCLUDED_BY_OVERRIDE");
  if (ctx.dismissedIds?.includes(c.id)) return out("DISMISSED");
  if (ctx.mood && !matchesMood(c, ctx.mood)) return out("OTHER_MOOD");
  if (ctx.categories?.length && !matchesCategory(c, ctx.categories)) return out("NOT_REQUESTED");
  if (ctx.cuisines?.length) {
    // A cuisine search is a search for food: nothing else was asked for, and a place whose cuisine
    // isn't known is not known to serve it.
    if (c.kind === "occurrence" || !CUISINE_CATEGORIES.has(c.category)) return out("NOT_REQUESTED");
    if (!cuisineMatches(ctx.cuisines, cuisinesOf(c))) return out("OTHER_CUISINE");
  }
  if (ctx.diets?.length) {
    // A diet is a need, so a search for one is a search for food known to serve it: all of the
    // diets asked for, since one party eats together. Unknown is not a yes.
    if (c.kind === "occurrence" || !CUISINE_CATEGORIES.has(c.category)) return out("NOT_REQUESTED");
    const levels = dietLevelsOf(c);
    if (!ctx.diets.every((d) => servesDiet(levels, d))) return out("DIET_NOT_KNOWN");
    // A diet is a need (celiac, kosher, halal), and a name is not a record ("kosher-style" delis are
    // not kosher): a place known only by its name is Check first, with the reason named.
    if (dietsFromNameOnly(c)) unresolved.push("DIET_FROM_NAME");
  }
  // Must-haves the place's record has to state: tables outside, wifi.
  if (ctx.features?.length && !ctx.features.every((f) => hasFeature(c, f))) return out("FEATURE_NOT_KNOWN");

  const status = fact<{ status: string }>(c, "business_status");
  if (status && status.value.status.startsWith("closed") && (!status.isEstimate || status.confidence >= 0.6)) return out(status.value.status === "closed_temporarily" ? "CLOSED_TEMPORARILY" : "CLOSED_PERMANENTLY");
  // A closing date published ahead is in force from its instant, even before an ingest records the
  // closed status, and it is a hard end to any visit before it (see the deadline below). A status
  // that merely lapsed is uncertainty, not a closure: it excludes nothing.
  const closureFact = fact<{ at: string }>(c, "scheduled_closure");
  const closureAt = closureFact && !closureFact.isEstimate ? new Date(closureFact.value.at) : null;
  if (closureAt && closureAt.getTime() <= ctx.now.getTime()) return out("CLOSED_PERMANENTLY");
  // Not open to the public (a private club, a university's own library): not a place anyone can go.
  if (fact<{ requirement: string }>(c, "admission")?.value.requirement === "members_only") return out("MEMBERS_ONLY");

  // Age limits are admission rules, not preferences. A published limit the party cannot meet excludes;
  // an estimated one (a casino assumed 21+) only downgrades to Check first, with the limit named.
  const rules = fact<{ reviewAfter?: string; ageFloor?: number; familyOnly?: true; requiresGroup?: true; requires21PlusGuest?: true; requiresAdultBooker?: true; adultsFromHour?: number; leadMinutes?: number }>(c, "entry_rules");
  const entry = rules && !rules.isEstimate ? rules.value : undefined;
  if (entry?.familyOnly && (!minorInParty(ctx) || ctx.company === "alone")) return out("AGE_RESTRICTED");
  // A youngest age can rule out a solo visit, but cannot establish who is accompanying a child.
  const companion = c.facts.entry_rules;
  const rule = (companion?.value as { requiresAdultCompanion?: AdultCompanionRule } | undefined)?.requiresAdultCompanion;
  const supervisionUnder = rule === true ? 18 : rule?.underAge;
  if (supervisionUnder !== undefined && (ctx.youngestAge === undefined || ctx.youngestAge < supervisionUnder)) {
    if (ctx.company === "alone" && ctx.youngestAge !== undefined && companion?.evidenceClass === "published" && !companion.conflict) {
      return out("AGE_RESTRICTED");
    }
    unresolved.push("ADMISSION_UNCONFIRMED");
  }
  // A child's age alone doesn't imply a family party. For a restricted event require both
  // signals, and leave the adult accompaniment and ticket check with the visitor.
  if (entry?.familyOnly && c.kind === "occurrence" && (ctx.company !== "family" || ctx.youngestAge === undefined)) return out("AGE_RESTRICTED");
  if (entry?.requiresGroup && ctx.company === "alone") return out("GROUP_REQUIRED");
  const limit = ageLimitOf(c);
  const youngest = partyYoungest(ctx);
  // MPA's PG-13 is advisory; R and NC-17 also carry admission restrictions.
  // A youngest age cannot establish an accompanying parent or adult guardian.
  const ratingFact = c.facts.content_rating;
  const rating = ratingFact?.evidenceClass === "published" && !ratingFact.conflict &&
      (ratingFact.value as { system?: unknown }).system === "MPA"
    ? (ratingFact.value as { rating?: unknown }).rating : undefined;
  if (youngest !== undefined) {
    if (rating === "NC-17" && (youngest === "minor" || youngest < 18)) return out("AGE_RESTRICTED");
    if (rating === "R" && (youngest === "minor" || youngest < 17)) {
      if (ctx.company === "alone") return out("AGE_RESTRICTED");
      unresolved.push("FILM_GUARDIAN_REQUIRED");
    }
    if (rating === "PG-13" && (youngest === "minor" || youngest < 13)) unresolved.push("FILM_RATING_ADVISORY");
  }
  // A younger child can still qualify by height. Never turn this into a hard minimum age.
  const alternative = (entry as { ageOrHeight?: AgeOrHeight } | undefined)?.ageOrHeight;
  if (alternative && (youngest === "minor" || (youngest !== undefined && youngest < alternative.years))) {
    unresolved.push("ADMISSION_UNCONFIRMED");
  }
  // Knowing the youngest age rules out a solo visit, but cannot establish who else is coming.
  if (entry?.requiresAdultBooker && minorInParty(ctx)) {
    if (ctx.company === "alone") return out("AGE_RESTRICTED");
    unresolved.push("ADULT_BOOKER_REQUIRED");
  }
  if (entry?.requires21PlusGuest && youngest !== undefined && (youngest === "minor" || youngest < 21)) {
    if (ctx.company === "alone") return out("AGE_RESTRICTED");
    unresolved.push("ADMISSION_UNCONFIRMED");
  }
  const pending = !!entry?.reviewAfter && Date.parse(entry.reviewAfter) <= +ctx.now;
  if (pending && entry?.ageFloor && youngest !== undefined && (!limit || limit.isEstimate)) {
    if (youngest === "minor" ? entry.ageFloor >= 18 : youngest < entry.ageFloor) return out("AGE_RESTRICTED");
    // The rule outlives its timetable. With children whose ages we don't know, name it.
    if (youngest === "minor" && (!limit || limit.minAge <= 0)) unresolved.push("AGE_LIMIT_UNCERTAIN");
  }
  if (limit && limit.minAge > 0 && youngest !== undefined) {
    const tooYoung = youngest === "minor" ? limit.minAge >= 18 : youngest < limit.minAge;
    if (tooYoung) {
      if (!limit.isEstimate) return out("AGE_RESTRICTED");
      unresolved.push("AGE_LIMIT_LIKELY");
    } else if (youngest === "minor") {
      unresolved.push("AGE_LIMIT_UNCERTAIN"); // e.g. 16+ with children whose ages we do not know
    }
  } else if (!limit && !entry?.requires21PlusGuest && (c.category === "bar" || c.category === "nightclub")) {
    // A walk-in policy says nothing about age. A published evening cutoff is handled at arrival below.
    if (minorInParty(ctx)) unresolved.push("KIDS_UNCERTAIN");
    else if (typeof youngest === "number" && youngest < 21 && !entry?.adultsFromHour) unresolved.push("BAR_AGE_UNCONFIRMED");
  }

  // How the food is had: a place that does not do takeout cannot serve a takeout request, and a
  // takeout-only counter has no seats for a sit-down meal (both published; offered as relaxations).
  const takeout = takeoutOf(c);
  if (ctx.visitStyle === "takeout" && FOOD_CATEGORIES.has(c.category) && takeout === "no") return out("NO_TAKEOUT");
  if (ctx.visitStyle !== "takeout" && c.category === "restaurant" && takeout === "only") return out("TAKEOUT_ONLY");

  // A cinema, theatre or music venue qualifies through an occurrence in the window. The loader emits
  // the venue row itself only when none was loaded, so this reads "nothing listed here". Its own site
  // still lists what's on: arriving at its time of day (an evening, not a morning; judged in finish,
  // at the arrival) it's worth a look, Check first. Only a site a user can open counts (the same rule
  // the API applies before it shows the link). Not with anyone under 18: with nothing listed there is
  // no show to judge, and many of these rooms are 21+ without a min_age tag (a burlesque theatre, a
  // music hall with a bar). A listed occurrence brings its own age facts.
  const unlistedProgramme = c.kind === "venue" && PROGRAMME_CATEGORIES.has(c.category);
  if (unlistedProgramme) {
    const site = (c.facts.website?.value as { value?: unknown } | undefined)?.value;
    // A pop-up's site has no programme to look up: without an event in the window it is nothing.
    if (c.category === "event_site" || typeof site !== "string" || !websiteUrl(site) || minorInParty(ctx)) return out("NO_PROGRAMME");
    unresolved.push("PROGRAMME_UNLISTED");
  }

  // Travel and arrival
  const hour = localClock(ctx.now, ctx.timezone).hour;
  // A drive that parks in a known lot counts the walk from it.
  const parkingMinutes = ctx.mode === "drive" ? parkingMinutesFor(lot, ctx.parkingBufferMinutes ?? DEFAULT_PARKING_BUFFER_MINUTES) : null;
  const parking = parkingMinutes === null ? {} : { parkingBufferMinutes: parkingMinutes };
  const departAt = ctx.now;
  const lead = pending ? 0 : entry?.leadMinutes ?? 0;
  const buffer = Math.max(policy.admissionBufferMinutes, lead);
  let travel = estimateTravel(ctx.origin, c.point, ctx.mode, { hourLocal: hour, ...parking });
  const session = c.kind === "occurrence" ? c.occurrence : undefined;
  const dropIn = session && hasDropInWindow(c);
  // For scheduled shows, allow half an hour before the start or an earlier
  // entry cutoff, on top of travel and admission. Keep short waits and
  // walk-in openings as before. This is a planning buffer, not a door time.
  const entryBy = session?.entryCutoff && session.entryCutoff < session.start ? session.entryCutoff : session?.start;
  const walkIn = session && entryBy === session.start && fact<{ requirement: string }>(c, "admission")?.value.requirement === "walk_in";
  const target = entryBy && (dropIn || walkIn ? entryBy : addMinutes(entryBy, -30));
  // A documented drop-in can start as soon as it opens. Other walk-ins and
  // scheduled shows keep their existing 20- and 30-minute wait thresholds.
  const waitThreshold = dropIn ? 0 : walkIn ? 20 : 30;
  const delayed = target && +target - +departAt >= (travel.minutes + buffer + waitThreshold) * 60_000;
  if (delayed && ctx.mode === "drive") {
    // A deferred trip may enter rush hour. Avoid shortening the allowance
    // if moving departure earlier would cross back into a faster hour.
    const later = addMinutes(target, -(travel.minutes + buffer));
    const hourLocal = localClock(later, ctx.timezone).hour;
    const projected = estimateTravel(ctx.origin, c.point, ctx.mode, { hourLocal, ...parking });
    if (projected.minutes > travel.minutes) travel = projected;
  }
  // A destination may be farther when there is time for it (see maxTravelFor).
  if (travel.minutes > maxTravelFor(c, ctx)) return out("TOO_FAR");
  let arrival = addMinutes(departAt, travel.minutes + buffer);
  // Waiting outside for an opening (the venue's or its kitchen's) is not a plan: when the visit starts
  // later than the trip would arrive, leave later so the trip arrives then. The time before is the user's.
  const naturalArrival = arrival;
  const leaveFor = (arrivalAt: Date): Date => (arrivalAt > naturalArrival ? addMinutes(arrivalAt, -(travel.minutes + buffer)) : departAt);

  // Deadline, with return travel when the user must be back.
  let deadline = deadlineOf(ctx);
  let returnTravel = null;
  if (ctx.backBy) {
    const backHour = localClock(ctx.backBy, ctx.timezone).hour;
    returnTravel = estimateTravel(c.point, ctx.origin, ctx.mode, { hourLocal: backHour, ...parking });
    const returnBuffer = 5;
    // Getting home at 8pm can mean leaving during rush hour. Keep the slower
    // estimate so moving departure earlier never gives the visit time back.
    if (ctx.mode === "drive") {
      const leave = addMinutes(ctx.backBy, -(returnTravel.minutes + returnBuffer));
      const hourLocal = localClock(leave < deadline ? leave : deadline, ctx.timezone).hour;
      const projected = estimateTravel(c.point, ctx.origin, ctx.mode, { hourLocal, ...parking });
      if (projected.minutes > returnTravel.minutes) returnTravel = projected;
    }
    if (returnTravel.minutes > maxTravelFor(c, ctx)) return out("TOO_FAR");
    const mustLeaveBy = addMinutes(ctx.backBy, -(returnTravel.minutes + returnBuffer));
    if (mustLeaveBy < deadline) deadline = mustLeaveBy;
  }
  // Nothing counts after a scheduled closure: it bounds every visit like the user's own deadline
  // (arrivals, waits, useful time, events). Timing still reports the user's deadline.
  let ageCutoff: Date | undefined;
  if (entry?.adultsFromHour && youngest !== undefined && (youngest === "minor" || youngest < 21)) {
    // The stricter hours last through the overnight service. A daytime visit
    // can still fit if it wraps up before the change at the door.
    const at = localClock(arrival, c.timezone);
    if (at.hour < 6 || at.hour >= entry.adultsFromHour) return out("AGE_RESTRICTED");
    ageCutoff = fromLocal(at.date, entry.adultsFromHour * 60, c.timezone);
    if (ageCutoff < deadline) deadline = ageCutoff;
  }
  // Only a known solo child cannot meet the accompaniment rule. A family
  // label alone doesn't establish that a parent or legal guardian is present.
  const guardian = fact<{ guardianAfter?: { underAge: number; hour: number } }>(c, "entry_rules")?.value.guardianAfter;
  let guardianAfter: TimingBase["guardianAfter"];
  if (guardian && (typeof youngest !== "number" || youngest < guardian.underAge)) {
    const local = localClock(arrival, c.timezone);
    const at = fromLocal(local.date, guardian.hour * 60, c.timezone);
    guardianAfter = { underAge: guardian.underAge, at };
    if (ctx.company === "alone" && typeof youngest === "number" &&
        c.facts.entry_rules?.evidenceClass === "published" && !c.facts.entry_rules.conflict) {
      if (arrival >= at) return out("AGE_RESTRICTED");
      if (!ageCutoff || at < ageCutoff) ageCutoff = at;
      if (at < deadline) deadline = at;
    }
  }
  const userDeadline = deadline;
  if (closureAt && closureAt < deadline) deadline = closureAt;
  const closureBinds = closureAt !== null && deadline === closureAt;

  // Minimum useful duration: published for the venue, else category estimate.
  // Food to go needs only the time to order and collect it.
  const minPub = fact<{ minutes: number }>(c, "min_useful_minutes");
  const takingOut = isTakeout(c, ctx);
  const categoryMinutes = unlistedProgramme ? Math.max(policy.minUsefulMinutes, ownValue(UNLISTED_PROGRAMME_MINUTES, c.category) ?? 0) : policy.minUsefulMinutes;
  // Waiting for the building, kitchen or daylight may cross a local midnight.
  // The shortened visit is available only on the day the activity runs.
  const minimumAt = (at: Date) => {
    if (takingOut) return TAKEOUT_MINUTES;
    if (minPub && !minPub.isEstimate) return minPub.value.minutes;
    const tip = c.kind === "venue" && hasOutingTipAt(c, at) ? c.facts.outing_tip : undefined;
    return (tip?.value as { suggestedMinimum?: number })?.suggestedMinimum ?? categoryMinutes;
  };
  const minUsefulIsEstimate = takingOut || !(minPub && !minPub.isEstimate);

  let closesAt: Date | null = null;
  let latestArrival: Date | null = null;
  let latestArrivalIsEstimate = false;
  let latestArrivalKind: TimingBase["latestArrivalKind"] = null;
  let latestFinish = deadline;
  let hoursConfidence = 0;

  if (c.kind === "occurrence" && c.occurrence) {
    const o = c.occurrence;
    // Its listing's status, or what its own page says now (a re-check's admission_status).
    const checked = fact<{ status: string }>(c, "admission_status")?.value.status;
    if (o.status === "cancelled" || checked === "cancelled") return out("EVENT_CANCELLED");
    if (o.status === "sold_out" || checked === "sold_out") return out("EVENT_SOLD_OUT");
    if (o.status === "ended" || (o.end && o.end <= ctx.now)) return out("EVENT_STARTED");
    const cutoff = o.entryCutoff ?? o.start;
    // A street fair or other open pop-up can be visited for part of its hours.
    // A listed fixed-start session still needs the scheduled finish to fit.
    const walkInPopUp = c.category === "event_site" && o.lateEntry !== false &&
      (c.facts.admission?.value as { requirement?: unknown } | undefined)?.requirement === "walk_in";
    const selfPaced = !!o.end && (c.facts.event_kind?.value as { selfPaced?: boolean })?.selfPaced === true;
    // The posted start is not an entry deadline for a documented open window.
    latestArrival = dropIn ? o.entryCutoff : cutoff;
    const canJoinLate = o.lateEntry === true || (walkInPopUp && !o.entryCutoff
      && (selfPaced || !leavesMeetingPoint(o.title)));
    if (arrival > cutoff) {
      if (dropIn && o.entryCutoff) return out("LAST_ENTRY_PASSED");
      if (!canJoinLate) return out("EVENT_STARTED");
      if (!walkInPopUp && !dropIn) unresolved.push("LATE_ENTRY_UNCERTAIN");
    }
    const estimatedMinutes = (c.facts.outing_tip?.value as { typical?: number })?.typical;
    const end = o.end ?? addMinutes(o.start, estimatedMinutes ?? 120);
    if (!o.end || eventScheduleDependsOnWeather(c)) unresolved.push("HOURS_APPROXIMATE");
    // Only a flexible window has grace. A return deadline is firm. A walk-in pop-up is left when it is
    // time to go; none past a permanent closure.
    if ((end > addMinutes(userDeadline, ctx.backBy ? 0 : 15) && !walkInPopUp && !selfPaced) || (closureAt && end > closureAt)) return out("EVENT_ENDS_AFTER_DEADLINE");
    // Arriving early is waiting, not useful time: useful time starts at the event.
    const effectiveStart = arrival < o.start ? o.start : arrival;
    latestFinish = end < deadline ? end : deadline;
    const useful = minutesBetween(effectiveStart, latestFinish);
    // A long walk-in exhibition can be enjoyed for a half hour. Keep the full
    // allowance for a timed performance or an unknown end.
    const flexible = walkInPopUp && o.end && (dropIn || !o.entryCutoff) && minutesBetween(o.start, end) >= 120;
    const estimatedNeed = policy.minUsefulMinutes > 0 ? policy.minUsefulMinutes : Math.min(flexible ? 30 : 45, Math.max(20, Math.ceil(minutesBetween(o.start, end) / 2)));
    // A whole published session is worthwhile even when shorter than a normal
    // visit to its host (a 45-minute workshop in an 80-minute museum). Do not
    // shorten the requirement from a guessed end or admit invalid/tiny listings.
    const requiredMs = o.end ? Math.min(estimatedNeed * 60_000, +o.end - +o.start) : estimatedNeed * 60_000;
    const need = Math.floor(requiredMs / 60_000);
    if (!Number.isFinite(need) || need < 1) return out("NOT_ENOUGH_TIME");
    // Check the actual interval. The rounded card minutes can overstate a short visit.
    const lastUsefulArrival = new Date(+latestFinish - requiredMs);
    if (effectiveStart > lastUsefulArrival) return out("NOT_ENOUGH_TIME");
    // Crossing the door time changes an on-time performance to Check first. Refresh
    // before that transition, even if a new plan could still suggest joining late.
    const lateAlreadyCovered = canJoinLate && !(dropIn && o.entryCutoff) && (walkInPopUp || dropIn || arrival > cutoff);
    const lastArrival = lateAlreadyCovered || lastUsefulArrival < cutoff ? lastUsefulArrival : cutoff;
    // Equality is still reachable. Include every buffer in the original arrival estimate.
    const arrivalExpiresAt = new Date(+lastArrival + 1);
    let departureExpiresAt = new Date(+arrivalExpiresAt - (+arrival - +departAt));
    // A driver delaying until the very last minute may cross into rush hour.
    // Refresh at the slower hour's start if even its first departure is too late.
    if (ctx.mode === "drive") {
      const lastTrip = new Date(+departureExpiresAt - 1);
      const { hour: hourLocal, minutes } = localClock(lastTrip, ctx.timezone);
      if (hourLocal !== hour) {
        const lastDrive = estimateTravel(ctx.origin, c.point, ctx.mode, { hourLocal, ...parking });
        if (lastDrive.minutes > travel.minutes) {
          const hourStart = (Math.floor(+lastTrip / 60_000) - minutes % 60) * 60_000;
          const expires = +arrivalExpiresAt - (lastDrive.minutes + buffer) * 60_000;
          departureExpiresAt = new Date(lastDrive.minutes > maxTravelFor(c, ctx) ? hourStart : Math.max(hourStart, expires));
        }
      }
    }
    if (minutesBetween(ctx.now, o.start) <= 90 && o.start > ctx.now) reasons.push("EVENT_STARTS_SOON");
    hoursConfidence = 0.8; // dated occurrence from a source, status current
    closesAt = end;
    // Move only the planned trip. Expiry above uses the actual travel and entry allowance.
    if (delayed && arrival < target) arrival = target;
    const timing: TimingBase = { travel, departAt: leaveFor(arrival), departureExpiresAt, arrivalExpiresAt, arrival, latestArrival, latestArrivalIsEstimate: false, latestArrivalKind: o.entryCutoff ? "event_entry" : null, latestFinish, usefulMinutes: useful, minUsefulMinutes: need, minUsefulIsEstimate: true, closesAt, closesAtIsEstimate: !o.end, deadline: userDeadline, returnTravel, parkingMinutes, parking: lot };
    return finish(c, ctx, reasons, unresolved, timing, hoursConfidence);
  }

  // Wait for confirmed hours even if service may have started earlier.
  let openUnconfirmed = false;
  const noteOpening = (uncertain = false) => {
    openUnconfirmed ||= uncertain;
    if (!reasons.includes("WAIT_FOR_OPENING")) reasons.push("WAIT_FOR_OPENING");
  };

  // Flexible visit: hours
  // Published kitchen hours decide when a meal can start: wait for the kitchen, order before it closes.
  const kitchenGate = (): { latestArrival: Date | null } | ExclusionCode => {
    const k = kitchenAt(c, arrival);
    if (k === null) return { latestArrival: null };
    if (k === "closed") return "KITCHEN_CLOSED";
    if (k.opensAt && k.opensAt > arrival) {
      if (k.opensAt > addMinutes(deadline, -minimumAt(k.opensAt))) return "KITCHEN_CLOSED";
      arrival = k.opensAt;
      noteOpening(k.openUnconfirmed);
    }
    return arrival > k.lastOrder ? "KITCHEN_CLOSED" : { latestArrival: k.lastOrder };
  };

  // Daylight limits viewing even if a second source supplies building hours.
  const art = isStreetArt(c);
  const viewing = art ? daylightVisit(c, arrival, deadline, minimumAt) : null;
  if (art && !viewing) return out("NOT_ENOUGH_TIME");
  const hoursFact = fact(c, "opening_hours");
  if (!hoursFact || !isHoursValue(hoursFact.value)) {
    // A park with no listed hours is usually open dawn to dusk, and so is a destination one walks (a
    // preserve, a beach: see openDawnToDusk): in daylight those are its hours, an estimate the card
    // names, and the visit ends by dusk. After dark, or with too little daylight left,
    // its hours stay unknown: a city park open till 1am is still an option to check. A garden is not
    // assumed open: a community garden opens on the days it posts.
    const daylight = viewing ?? (openDawnToDusk(c) ? daylightVisit(c, arrival, deadline, minimumAt) : null);
    if (daylight) {
      if (daylight.opensAt) reasons.push("WAIT_FOR_OPENING");
      reasons.push("DAWN_TO_DUSK");
      const at = daylight.opensAt ?? arrival;
      const minUsefulMinutes = minimumAt(at);
      const finishAt = daylight.dusk < deadline ? daylight.dusk : deadline;
      const useful = minutesBetween(at, finishAt);
      if (useful < minUsefulMinutes + 20 && finishAt < userDeadline) reasons.push("CLOSES_SOON");
      // A published closure before dusk is the closing time, as it is for any place; else dusk, an estimate.
      const closedFirst = closureBinds && closureAt! < daylight.dusk;
      const timing: TimingBase = { travel, departAt: leaveFor(at), arrival: at, latestArrival: null, latestArrivalIsEstimate: false, latestArrivalKind: null, latestFinish: finishAt, usefulMinutes: useful, minUsefulMinutes, minUsefulIsEstimate, closesAt: closedFirst ? closureAt : daylight.dusk, closesAtIsEstimate: !closedFirst, deadline: userDeadline, returnTravel, parkingMinutes, parking: lot };
      return finish(c, ctx, reasons, unresolved, timing, DAWN_TO_DUSK_CONFIDENCE);
    }
    unresolved.push("HOURS_UNKNOWN");
    const kitchen = kitchenGate();
    if (typeof kitchen === "string") return out(kitchen);
    // No closing constraint known: useful time is bounded by the deadline only.
    const minUsefulMinutes = minimumAt(arrival);
    const useful = minutesBetween(arrival, deadline);
    if (arrival > addMinutes(deadline, -minUsefulMinutes)) return out("NOT_ENOUGH_TIME");
    const timing: TimingBase = { travel, openUnconfirmed, departAt: leaveFor(arrival), arrival, latestArrival: kitchen.latestArrival, latestArrivalIsEstimate: false, latestArrivalKind: kitchen.latestArrival ? "last_order" : null, latestFinish: deadline, usefulMinutes: useful, minUsefulMinutes, minUsefulIsEstimate, closesAt: null, closesAtIsEstimate: false, deadline: userDeadline, returnTravel, parkingMinutes, parking: lot };
    return finish(c, ctx, reasons, unresolved, timing, 0);
  }
  if (viewing) {
    if (viewing.opensAt) {
      arrival = viewing.opensAt;
      reasons.push("WAIT_FOR_OPENING");
    }
    reasons.push("DAWN_TO_DUSK");
    if (viewing.dusk < deadline) deadline = viewing.dusk;
    latestFinish = deadline;
  }
  hoursConfidence = hoursFact.confidence;
  const ev = evaluateHours(hoursFact.value, arrival, c.timezone, c.point);
  if (ev.parseError) {
    if (viewing) return out("NOT_ENOUGH_TIME");
    unresolved.push("HOURS_UNKNOWN");
    const kitchen = kitchenGate();
    if (typeof kitchen === "string") return out(kitchen);
    const minUsefulMinutes = minimumAt(arrival);
    const useful = minutesBetween(arrival, deadline);
    if (arrival > addMinutes(deadline, -minUsefulMinutes)) return out("NOT_ENOUGH_TIME");
    return finish(c, ctx, reasons, unresolved, { travel, openUnconfirmed, departAt: leaveFor(arrival), arrival, latestArrival: kitchen.latestArrival, latestArrivalIsEstimate: false, latestArrivalKind: kitchen.latestArrival ? "last_order" : null, latestFinish: deadline, usefulMinutes: useful, minUsefulMinutes, minUsefulIsEstimate, closesAt: null, closesAtIsEstimate: false, deadline: userDeadline, returnTravel, parkingMinutes, parking: lot }, 0);
  }
  if (ev.approximate) unresolved.push("HOURS_APPROXIMATE");
  // An all-day map tag alone is weak evidence of overnight access. Keep a
  // specific closing time, a corroborated schedule or a dated event intact.
  const hours = c.facts.opening_hours;
  if (ev.always && (c.category === "park" || c.category === "garden") &&
      hours?.sources?.length === 1 && hours.sources[0] === "osm" &&
      hours.independentSources < 2 && !hours.verifiedAt) {
    const sun = daylightOn(c, arrival);
    if (sun && (arrival < sun.rise || arrival >= sun.set)) unresolved.push("NIGHT_ACCESS_UNCONFIRMED");
  }
  if (!ev.always) {
    if (!ev.interval) return out("CLOSED_ON_ARRIVAL");
    if (!ev.openNow && ev.interval.open <= arrival) return out("CLOSED_ON_ARRIVAL");
    // A published check-in must take place inside opening hours, even if the trip
    // would put the session just after opening. Travel can happen before opening.
    const earliestStart = lead ? addMinutes(ev.interval.open, lead) : ev.interval.open;
    if (earliestStart > arrival) {
      // The dining room can open before midnight and the kitchen after it.
      // Only reject early when the final start couldn't unlock a shorter visit.
      if (ev.interval.open > addMinutes(deadline, -minimumAt(earliestStart))) {
        const service = kitchenAt(c, earliestStart);
        if (!service || service === "closed" || !service.opensAt ||
            service.opensAt > addMinutes(deadline, -minimumAt(service.opensAt))) return out("CLOSED_ON_ARRIVAL");
      }
      arrival = earliestStart;
      noteOpening(ev.openUnconfirmed);
    }
    // A close that looks mistyped (a gallery to 6am) is no close: the visit is bounded by the window
    // alone, Check first with the doubt named. The opening, and every other day, stand as listed.
    const doubtful = doubtfulClose(c.category, ev.interval, c.timezone);
    if (doubtful) unresolved.push("HOURS_DOUBTFUL");
    // Even a doubtful schedule cannot support a visit into an explicitly unknown period.
    if (!doubtful || ev.closeUnconfirmed) closesAt = ev.interval.close;
  }
  // Published kitchen hours decide when a meal can start, whether or not the venue ever closes.
  const kitchen = kitchenGate();
  if (typeof kitchen === "string") return out(kitchen);
  latestArrival = kitchen.latestArrival;
  if (latestArrival) latestArrivalKind = "last_order";
  if (closesAt) {
    let effectiveClose = closesAt;
    // Without them, the category's guess at when the kitchen stops stands in.
    if (!kitchen.latestArrival && policy.kitchenCloseOffsetMinutes && c.category === "restaurant") effectiveClose = addMinutes(closesAt, -policy.kitchenCloseOffsetMinutes);
    // Last entry limits ARRIVAL, not the end of the visit.
    const lastEntryPub = fact<{ minutes: number }>(c, "last_entry_offset");
    if (lastEntryPub && !lastEntryPub.isEstimate) {
      const lastEntry = addMinutes(closesAt, -lastEntryPub.value.minutes);
      if (!latestArrival || lastEntry < latestArrival) {
        latestArrival = lastEntry;
        latestArrivalIsEstimate = !!ev.closeUnconfirmed;
        latestArrivalKind = "last_entry";
      }
      if (arrival > lastEntry) return out("LAST_ENTRY_PASSED");
    } else if (policy.lastEntryDefaultMinutes && !latestArrival) {
      latestArrival = addMinutes(closesAt, -policy.lastEntryDefaultMinutes);
      latestArrivalKind = "last_entry";
      latestArrivalIsEstimate = true;
      if (arrival > latestArrival) unresolved.push("LATE_ENTRY_UNCERTAIN");
    }
    latestFinish = effectiveClose < deadline ? effectiveClose : deadline;
  }
  const minUsefulMinutes = minimumAt(arrival);
  const useful = minutesBetween(arrival, latestFinish);
  if (arrival > addMinutes(latestFinish, -minUsefulMinutes)) return out("NOT_ENOUGH_TIME");
  // A binding closure is this visit's closing time, shown and reasoned about like one.
  const closureFirst = closureBinds && (!closesAt || closureAt! <= closesAt);
  if (closureFirst) closesAt = closureAt;
  const duskBinds = !!viewing && (!closesAt || viewing.dusk < closesAt);
  if (duskBinds) closesAt = viewing!.dusk;
  // A long confirmed opening can support "open late" without an exact closing time.
  // Neither a doubtful schedule nor a window extending past its evidence can establish that.
  if (!ageCutoff && !viewing && closesAt && hoursConfidence >= MIN_HOURS_CONFIDENCE && !ev.approximate && !unresolved.includes("HOURS_DOUBTFUL") &&
      (!hours?.validUntil || hours.validUntil >= closesAt) && (!closureAt || closureAt >= closesAt) &&
      closesAt >= addMinutes(userDeadline, 60) && closesLate(closesAt, arrival, ctx.timezone)) reasons.push("OPEN_LATE");
  // Keep the planning deadline and confidence check without claiming a posted close.
  const hadClosingTime = closesAt !== null;
  if (ev.closeUnconfirmed && !closureFirst && !duskBinds) closesAt = null;
  // Keep the actual close for feasibility, but do not advertise later adults-only hours to this party.
  if (ageCutoff && closesAt && closesAt > ageCutoff) closesAt = null;
  if (closesAt && minutesBetween(arrival, latestFinish) < minUsefulMinutes + 20 && latestFinish < userDeadline) reasons.push("CLOSES_SOON");
  const timing: TimingBase = { travel, openUnconfirmed, departAt: leaveFor(arrival), arrival, latestArrival, latestArrivalIsEstimate, latestArrivalKind, latestFinish, usefulMinutes: useful, minUsefulMinutes, minUsefulIsEstimate, closesAt, closesAtIsEstimate: duskBinds, deadline: userDeadline, returnTravel, parkingMinutes, parking: lot };
  // Travel ends at the door. Admission time can span an opening, but cannot
  // establish access during an undocumented first hour.
  const door = addMinutes(timing.departAt, travel.minutes);
  if (timing.departAt <= ctx.now && ev.interval && door < ev.interval.open && ev.interval.open <= arrival) {
    const atDoor = evaluateHours(hoursFact.value, door, c.timezone, c.point);
    if (atDoor.openNow === null || atDoor.openUnconfirmed || atDoor.approximate) {
      if (!unresolved.includes("HOURS_APPROXIMATE")) unresolved.push("HOURS_APPROXIMATE");
    } else if (!atDoor.openNow && !ev.approximate && hours?.evidenceClass === "published" &&
               !hours.conflict && (!hours.validUntil || ev.interval.open < hours.validUntil)) {
      timing.opensDuringEntry = ev.interval.open;
    }
  }
  if (ageCutoff) timing.ageCutoff = ageCutoff;
  if (guardianAfter && (latestFinish > guardianAfter.at || ageCutoff === guardianAfter.at)) {
    timing.guardianAfter = guardianAfter;
    if (latestFinish > guardianAfter.at && !unresolved.includes("ADMISSION_UNCONFIRMED")) {
      unresolved.push("ADMISSION_UNCONFIRMED");
    }
  }
  return finish(c, ctx, reasons, unresolved, timing, hoursConfidence, hadClosingTime);
}

export function eventScheduleDependsOnWeather(c: Candidate): boolean {
  const kind = fact<{ weatherDependent?: true }>(c, "event_kind");
  return c.kind === "occurrence" && kind?.value.weatherDependent === true && !kind.isEstimate;
}

// Only a solo age establishes that everyone qualifies for a youth day pass.
function soloYouthPrice(c: Candidate, ctx: RequestContext, t: TimingBase) {
  if (ctx.company !== "alone" || typeof ctx.youngestAge !== "number") return;
  const p = c.facts.price;
  if (p?.evidenceClass !== "published" || p.conflict || (p.validUntil && t.latestFinish > p.validUntil)) return;
  const rate = (p.value as { youthRate?: YouthRate }).youthRate;
  if (!rate || ctx.youngestAge >= rate.under) return;
  return { ...p, value: { currency: "USD", basis: "per_person", min: rate.amount, max: rate.amount } };
}

/** Evaluate the range of *start times*, not the clock when the search ran.
 * A higher price that begins during the visit does not change that booking. */
function priceForParty(c: Candidate, ctx: RequestContext, t: TimingBase) {
  const p = c.facts.price;
  if (c.kind !== "venue" || p?.evidenceClass !== "published" || p.conflict) return;
  const v = p.value as {
    reducedAdmission?: ReducedAdmission; lane?: LaneRates; gameRates?: GameRates; gameRatesMayVary?: true;
    roomHour?: number; roomCapacity?: number; roomHourIsMinimum?: true; roomHourPeak?: RoomHourPeak; roomHourSchedule?: RoomHourSchedule;
    forTwo?: { standard: number; peak: number; peakAfterHour: { weekday: number; hour: number }[] };
  };
  const rates = ctx.company === "date" ? v.forTwo : undefined;
  const players = ctx.company === "alone" ? 1 : ctx.company === "date" ? 2 : null;
  const roomPlayers = players ?? v.roomCapacity;
  if (v.roomHour && roomPlayers) {
    if (t.minUsefulMinutes !== 60 || (p.validUntil && t.latestFinish > p.validUntil)) return;
    let floor = v.roomHour;
    if (v.roomHourPeak) {
      // Every feasible start must be in peak time to exclude the cheaper rate.
      const first = localClock(t.arrival, c.timezone);
      const last = localClock(addMinutes(t.latestFinish, -60), c.timezone);
      if (first.date === last.date && first.hour >= v.roomHourPeak.fromHourByDay[first.weekday]!) {
        floor = v.roomHourPeak.amount;
      }
    }
    if (v.roomHourSchedule) {
      // Use the cheapest band any feasible visit could touch, solely to exclude.
      // A booking that crosses a rate change may cost more than this floor.
      const first = localClock(t.arrival, c.timezone);
      const last = localClock(new Date(+t.latestFinish - 1), c.timezone);
      if (first.date === last.date) {
        const day = v.roomHourSchedule[first.weekday]!;
        const overlapping = day.filter(({ fromHour }, index) =>
          fromHour <= last.hour && (day[index + 1]?.fromHour ?? 24) > first.hour);
        floor = Math.min(...overlapping.map(({ amount }) => amount));
      }
    }
    const amount = players ? floor / players : Math.ceil(Math.round(floor * 100) / roomPlayers) / 100;
    // A starting rate or full-room split can rule out an unaffordable hour.
    // Keep the price unknown otherwise, since the actual split or rate may be higher.
    if ((v.roomHourIsMinimum || !players) && (typeof ctx.budget !== "number" || amount <= ctx.budget)) return;
    return { ...p, value: { currency: "USD", basis: "per_person", min: amount, max: amount } };
  }
  const group = p.value as { forTwo?: BookingRates; min?: number };
  const floor = group.forTwo?.groupPeakMinimum;
  const schedule = rates ?? (floor !== undefined ? group.forTwo : undefined);
  const lanePlayers = players ?? v.lane?.maxPlayers;
  if (!schedule && !(v.lane && lanePlayers) && !v.reducedAdmission && !v.gameRates) return;
  const byDuration = addMinutes(t.latestFinish, -t.minUsefulMinutes);
  const last = t.latestArrival && t.latestArrival < byDuration ? t.latestArrival : byDuration;
  const firstClock = localClock(t.arrival, c.timezone);
  const lastClock = localClock(last, c.timezone);
  if (v.gameRates) {
    if (p.validUntil && last >= p.validUntil) return;
    const day = v.gameRates[firstClock.weekday]!;
    // After midnight the posted day may mean the prior business day. A uniform schedule has the same rate either way.
    const overnight = firstClock.date !== lastClock.date || firstClock.hour < 6;
    if (overnight && !v.gameRates.every(({ cents, change }) =>
      cents === day.cents && (!change || change.cents === day.cents))) return;
    const rate = (hour: number) => (day.change && hour >= day.change.hour ? day.change.cents : day.cents) / 100;
    const firstRate = rate(firstClock.hour);
    const lastRate = rate(lastClock.hour);
    return { ...p, ...(v.gameRatesMayVary && { evidenceClass: "estimate" as const }),
      value: { currency: "USD", basis: "per_person", min: Math.min(firstRate, lastRate), max: Math.max(firstRate, lastRate) } };
  }
  if (v.reducedAdmission) {
    // Only quote the discount when every feasible entry time qualifies.
    // Don't promise a cheaper visit that requires waiting for a later slot.
    const { amount, window } = v.reducedAdmission;
    if (firstClock.date !== lastClock.date || firstClock.weekday !== window.weekday ||
        firstClock.minutes < window.startMin || lastClock.minutes >= window.endMin ||
        (p.validUntil && last >= p.validUntil)) return;
    return { ...p, value: { currency: "USD", basis: "per_person", min: amount, max: amount } };
  }
  if (v.lane && lanePlayers) {
    if (t.minUsefulMinutes !== 30 || (p.validUntil && t.latestFinish > p.validUntil)) return;
    // An overnight lane may be priced by opening day or calendar day. Keep
    // both rates when they differ instead of promising the cheaper one.
    const { halfHourByDay, shoes } = v.lane;
    const prices = [firstClock.weekday, lastClock.weekday];
    if (firstClock.hour < 6) prices.push((firstClock.weekday + 6) % 7);
    const laneTotals = prices.map((day) => halfHourByDay[day]!);
    // A full lane is the cheapest possible share. Use it only to exclude an
    // impossible cap: we do not know the actual group size or who needs shoes.
    if (!players) {
      const leastCents = Math.round(Math.min(...laneTotals) * 100);
      const share = Math.ceil(leastCents / lanePlayers) / 100;
      if (typeof ctx.budget !== "number" || share <= ctx.budget) return;
      return { ...p, value: { currency: "USD", basis: "per_person", min: share, max: share } };
    }
    const amounts = laneTotals.map(total => total / players + shoes);
    return { ...p, value: { currency: "USD", basis: "per_person", min: Math.min(...amounts), max: Math.max(...amounts) } };
  }
  if (!schedule) return;
  const isPeak = (at: Date) => {
    const when = localClock(at, c.timezone);
    return schedule.peakAfterHour.some(({ weekday, hour }) =>
      weekday === when.weekday && at > fromLocal(when.date, hour * 60, c.timezone));
  };
  const sameDay = firstClock.date === lastClock.date;
  const peakOnly = sameDay && isPeak(t.arrival);
  const max = !sameDay || isPeak(last) ? schedule.peak : schedule.standard;
  // Only dates have a known party size. For other groups the lowest
  // advertised tier may require more players than they have.
  const min = rates ? (peakOnly ? rates.peak : rates.standard) : (peakOnly ? floor : group.min);
  if (min === undefined) return;
  return { ...p, value: { currency: "USD", basis: "per_person", min, max } };
}

function priceOf(c: Candidate, ctx: RequestContext, arrival = ctx.now): { price: Evaluation["price"]; ok: "yes" | "no" | "unknown"; free: boolean } {
  const p = fact<{ min?: number; max?: number; free?: boolean; unknown?: boolean; soloMinimum?: number; extraPurchaseRequired?: true; currency: string; basis?: string }>(c, "price");
  if (!p) return { price: { text: "price unknown", isEstimate: false, unknown: true }, ok: ctx.budget === undefined ? "yes" : "unknown", free: false };
  const v = p.value;
  if (v.free) return { price: { text: "free", isEstimate: p.isEstimate, unknown: false }, ok: "yes", free: true };
  if (v.unknown || (v.min === undefined && v.max === undefined)) {
    // The visitor might not qualify for the lowest rate. Only use it to rule out an unaffordable visit.
    const validUntil = c.facts.price?.validUntil;
    const floor = v.basis === "per_person" && v.currency === "USD" && (!validUntil || validUntil > arrival) ? v.min : undefined;
    const minimum = ctx.company === "alone" ? v.soloMinimum ?? floor : floor;
    const tooMuch = typeof ctx.budget === "number" && minimum !== undefined &&
      ctx.budget < minimum && c.facts.price?.evidenceClass === "published" && !c.facts.price.conflict;
    return { price: { text: "paid, amount unknown", isEstimate: p.isEstimate, unknown: true },
      ok: tooMuch ? "no" : ctx.budget === undefined ? "yes" : "unknown", free: false };
  }
  const min = v.min ?? v.max!;
  const max = v.max ?? v.min!;
  const usd = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
  // A starting price can rule out a ticket, but cannot guarantee a seat under the cap.
  const startingPrice = (c.kind === "occurrence" || !!v.extraPurchaseRequired) && v.max === undefined;
  // The ticket alone consumes the cap. A required purchase makes the
  // outing unaffordable even when the venue does not post its menu.
  if (startingPrice && ctx.budget === min && v.extraPurchaseRequired) {
    return { price: { text: `from ${usd(min)}`, isEstimate: p.isEstimate, unknown: false }, ok: "no", free: false };
  }
  const text = startingPrice ? `from ${usd(min)}` : min === max ? usd(min) : `${usd(min)}–${usd(max)}`;
  if (ctx.budget === "free") return { price: { text, isEstimate: p.isEstimate, unknown: false }, ok: "no", free: false };
  if (typeof ctx.budget === "number") {
    // A cheaper tier can sell out. Only promise a budget match if every listed event price fits.
    const checkPrice = startingPrice || (c.kind === "occurrence" && max > ctx.budget);
    return { price: { text, isEstimate: p.isEstimate, unknown: false }, ok: min > ctx.budget ? "no" : checkPrice ? "unknown" : "yes", free: false };
  }
  return { price: { text, isEstimate: p.isEstimate, unknown: false }, ok: "yes", free: false };
}

function venueDriveAt(c: Candidate, ctx: RequestContext, timing: TimingBase, at: Date) {
  return estimateTravel(ctx.origin, c.point, "drive", {
    hourLocal: localClock(at, ctx.timezone).hour,
    parkingBufferMinutes: timing.parkingMinutes ?? DEFAULT_PARKING_BUFFER_MINUTES,
  });
}

// A cached card must stay feasible continuously until expiry. Check each hour
// in the remaining window, even when the final hour is back to normal traffic.
function limitVenueDeparture(c: Candidate, ctx: RequestContext, timing: Timing) {
  if (!timing.departureExpiresAt) return;
  const { departAt, travel } = timing;
  const { minutes } = localClock(departAt, ctx.timezone);
  const nextHour = (Math.floor(+departAt / 60_000) + 60 - minutes % 60) * 60_000;
  const limit = maxTravelFor(c, ctx);
  for (let start = nextHour; start < +timing.departureExpiresAt; start += 3_600_000) {
    const projected = venueDriveAt(c, ctx, timing, new Date(start));
    const extra = projected.minutes - travel.minutes;
    if (extra <= 0) continue;
    // Crossing into a long drive requires a fresh check of the full session.
    const longDrive = ctx.maxTravelMinutes === undefined && !destinationOf(c) &&
      travel.minutes <= DEFAULT_MAX_TRAVEL_MINUTES.drive && projected.minutes > DEFAULT_MAX_TRAVEL_MINUTES.drive;
    const expiry = projected.minutes > limit || longDrive ? start : +timing.departureExpiresAt - extra * 60_000;
    if (expiry <= start + 3_600_000) {
      timing.departureExpiresAt = new Date(Math.max(start, expiry));
      return;
    }
  }
}

function finish(c: Candidate, ctx: RequestContext, reasons: ReasonCode[], unresolved: ReasonCode[], base: TimingBase, hoursConfidence: number, hadClosingTime = base.closesAt !== null): FeasibilityOutcome {
  // Clipping a visit to the guide's coverage must not make a previously
  // uncertain lane or admission quote appear valid for the original window.
  const visitPrice = soloYouthPrice(c, ctx, base) ?? priceForParty(c, ctx, base);
  if (c.kind === "venue") {
    // Recurring hours can run past the last date we checked. The guide's
    // expiry bounds the plan but says nothing about when the doors close.
    let until: Date | undefined;
    for (const f of Object.values(c.facts)) {
      if (f?.validUntil && f.sources?.includes("local_guide") && (!until || f.validUntil < until)) until = f.validUntil;
    }
    if (until) {
      if (base.arrival >= until || addMinutes(base.arrival, base.minUsefulMinutes) > until) {
        return { class: "ineligible", excludedBy: "GUIDE_EXPIRED", expiredGuideAt: until,
          reasons: [], unresolved: [], timing: null, cta: null, price: priceOf(c, ctx).price, evidenceConfidence: 0 };
      }
      if (base.latestFinish > until) {
        base = { ...base, latestFinish: until, usefulMinutes: minutesBetween(base.arrival, until) };
      }
      if (base.closesAt && base.closesAt > until && c.facts.opening_hours?.sources?.includes("local_guide")) {
        base = { ...base, closesAt: null, closesAtIsEstimate: false };
        reasons = reasons.filter((r) => r !== "OPEN_LATE" && r !== "CLOSES_SOON");
      }
      if (base.latestArrival && base.latestArrival >= until) {
        base = { ...base, latestArrival: null, latestArrivalKind: null, latestArrivalIsEstimate: false };
      }
    }
    // Waiting at home for opening or a kitchen can shift the planned drive
    // into a slower hour. Leave earlier without moving the opening or check-in.
    if (ctx.mode === "drive" && base.departAt > ctx.now) {
      const travel = venueDriveAt(c, ctx, base, base.departAt);
      const extra = travel.minutes - base.travel.minutes;
      if (extra > 0) {
        const departAt = addMinutes(base.departAt, -extra);
        if (departAt >= ctx.now) base = { ...base, departAt, travel };
        else base = { ...base, departAt: ctx.now };
      }
    }
    // A cached venue plan can stop fitting before the search expires. Reuse the
    // same closing, useful-time, return and entry constraints as this evaluation.
    let lastArrival = addMinutes(base.latestFinish, -base.minUsefulMinutes);
    // An estimated cutoff already passed is covered by Check first. Before it,
    // refresh at that transition rather than keeping an earlier Ready claim.
    if (base.latestArrival && (!base.latestArrivalIsEstimate || base.arrival <= base.latestArrival) && base.latestArrival < lastArrival) {
      lastArrival = base.latestArrival;
    }
    const arrivalExpiresAt = new Date(+lastArrival + 1);
    base = { ...base, arrivalExpiresAt,
      departureExpiresAt: new Date(+arrivalExpiresAt - (+base.arrival - +base.departAt)) };
  }
  const visit = visitFor(c, ctx, base);
  const timing: Timing = { ...base, visit, conditions: conditionsFor(c, ctx, base, visit) };
  const bail = (excludedBy: ExclusionCode): FeasibilityOutcome => ({ class: "ineligible", excludedBy, reasons, unresolved, timing, cta: null, price: priceOf(c, ctx).price, evidenceConfidence: 0 });
  // The extra drive is only worthwhile for a real session, not a brief stop
  // or the last minutes of a drop-in. Respect the actual day of the activity.
  if (ctx.maxTravelMinutes === undefined && ctx.mode === "drive" && !destinationOf(c) &&
      Math.max(base.travel.minutes, base.returnTravel?.minutes ?? 0) > DEFAULT_MAX_TRAVEL_MINUTES.drive) {
    if (c.kind === "venue" && (!hasOutingTipAt(c, base.arrival) || base.openUnconfirmed ||
        visit.typicalMinutes < 45)) return bail("TOO_FAR");
    const required = c.kind === "occurrence" ? 45 : visit.typicalMinutes;
    if (base.usefulMinutes < required) return bail("NOT_ENOUGH_TIME");
    // Refresh the card as soon as delaying departure would leave too little
    // of this session, even when the usual minimum visit would still fit.
    const expires = +base.latestFinish - required * 60_000 + 1;
    if (timing.arrivalExpiresAt && expires < +timing.arrivalExpiresAt) {
      timing.arrivalExpiresAt = new Date(expires);
      const departure = expires - (+base.arrival - +base.departAt);
      if (!timing.departureExpiresAt || departure < +timing.departureExpiresAt) timing.departureExpiresAt = new Date(departure);
    }
  }
  // A programme venue with nothing listed is worth a look only arriving in its prime time: the same
  // instant the score reads the time of day at.
  if (c.kind === "venue" && PROGRAMME_CATEGORIES.has(c.category) && dayPart(c.category, base.arrival, c.timezone, null, subtypeOf(c)) !== "prime") return bail("NO_PROGRAMME");

  // For a studio outing each painter needs a project. The least expensive
  // one can rule this plan out, but says nothing about stock or the final bill.
  const projectPrice = c.facts.price;
  if (c.kind === "venue" && c.category === "activity" && typeof ctx.budget === "number" &&
      projectPrice?.evidenceClass === "published" && !projectPrice.conflict &&
      (!projectPrice.validUntil || base.latestFinish <= projectPrice.validUntil) && hasOutingTipAt(c, base.arrival)) {
    const minimum = (projectPrice.value as { projectMinimum?: number }).projectMinimum;
    if (minimum !== undefined && ctx.budget < minimum) return bail("OVER_BUDGET");
  }

  // Budget
  const pr = priceOf(visitPrice ? { ...c, facts: { ...c.facts, price: visitPrice } } : c, ctx, base.arrival);
  // Admission and rental ranges may depend on what the party needs or qualifies for.
  // Keep a more specific slot or group quote when available.
  const adm = fact<{ requirement: string }>(c, "admission");
  const listedPrice = c.facts.price?.value as { max?: number; rangeIncludesRental?: true; forTwo?: BookingRates } | undefined;
  let rentalMayExceedBudget = false;
  if (typeof ctx.budget === "number" && pr.ok === "yes") {
    const missingPairRate = ctx.company === "date" && listedPrice?.forTwo;
    const rentalRangeApplies = !visitPrice && c.kind === "venue" && listedPrice?.rangeIncludesRental &&
      c.facts.price?.evidenceClass === "published" && !c.facts.price.conflict;
    const rangeMax = c.kind === "venue" && (adm?.value.requirement === "ticket" || rentalRangeApplies) ? listedPrice?.max : undefined;
    const maximum = visitPrice?.value.max ?? rangeMax;
    const overBudget = maximum !== undefined && maximum > ctx.budget;
    rentalMayExceedBudget = Boolean(rentalRangeApplies && overBudget);
    if (overBudget || (!visitPrice && missingPairRate)) pr.ok = "unknown";
  }
  if (pr.ok === "no") return bail(ctx.budget === "free" ? "NOT_FREE" : "OVER_BUDGET");
  // A published base rate can rule a booking out. It cannot confirm the
  // total with tax, or a group discount on an older, pair-only schedule.
  if (typeof ctx.budget === "number" && listedPrice?.forTwo && (listedPrice.forTwo.plusTax || !visitPrice)) pr.ok = "unknown";
  if (visitPrice?.evidenceClass === "estimate" && (c.facts.price?.value as { gameRatesMayVary?: true })?.gameRatesMayVary) {
    unresolved.push("GAME_RATE_UNCONFIRMED");
  } else if (pr.ok === "unknown") {
    if (ctx.budget === "free") return bail("NOT_FREE"); // strict: unknown cannot satisfy "free"
    unresolved.push(rentalMayExceedBudget ? "RENTAL_MAY_EXCEED_BUDGET" : "PRICE_UNKNOWN");
  } else if (pr.free) reasons.push("FREE");
  else if (typeof ctx.budget === "number") reasons.push("FITS_BUDGET");

  // Accessibility: unknown must not pass a required filter.
  if (ctx.requireWheelchair) {
    const w = fact<{ value: string }>(c, "wheelchair");
    if (!w) return bail("ACCESS_UNKNOWN");
    if (w.value.value === "no") return bail("NOT_ACCESSIBLE");
    if (w.value.value === "limited") unresolved.push("ACCESS_LIMITED");
    if (w.value.value === "unknown") return bail("ACCESS_UNKNOWN");
    // Step-free in, but its restroom may not be: worth knowing before going, never a reason to exclude.
    const restroom = fact<Restroom>(c, "restroom")?.value.wheelchair;
    if (restroom === "no") unresolved.push("RESTROOM_NOT_ACCESSIBLE");
    else if (restroom === "limited") unresolved.push("RESTROOM_ACCESS_LIMITED");
  }

  // Admission
  const admStatus = fact<{ status: string }>(c, "admission_status");
  const rules = fact<{ reviewAfter?: string; familyOnly?: true; schoolPermissionHours?: unknown }>(c, "entry_rules");
  const schoolHours = rules?.value.schoolPermissionHours;
  if (minorInParty(ctx) && isHoursValue(schoolHours) &&
      evaluateHours(schoolHours, timing.arrival, c.timezone, c.point).openNow !== false) {
    timing.schoolPermission = true;
    if (!unresolved.includes("ADMISSION_UNCONFIRMED")) unresolved.push("ADMISSION_UNCONFIRMED");
  }
  let cta: Evaluation["cta"] = "go";
  const req = adm?.value.requirement ?? "unknown";
  if (req === "ticket" || req === "reservation") {
    cta = "book";
    // Available tickets cannot confirm that an adult is accompanying the child.
    const checkParty = c.kind === "occurrence" && rules?.value.familyOnly && !rules.isEstimate;
    if ((admStatus?.value.status !== "confirmed" || checkParty) && !unresolved.includes("ADMISSION_UNCONFIRMED")) unresolved.push("ADMISSION_UNCONFIRMED");
  } else if (req === "tour_only") {
    cta = "check";
    unresolved.push("TOUR_ONLY");
  } else if (req === "unknown" || !adm) {
    cta = "check";
    unresolved.push("ADMISSION_UNKNOWN");
  }

  const reviewAfter = rules?.value.reviewAfter;
  if (reviewAfter && Date.parse(reviewAfter) <= +timing.arrival && !unresolved.includes("ADMISSION_UNKNOWN") && !unresolved.includes("ADMISSION_UNCONFIRMED")) {
    cta = "check";
    unresolved.push("ADMISSION_UNCONFIRMED");
  }

  // Evidence on hours
  if (hadClosingTime && hoursConfidence < MIN_HOURS_CONFIDENCE) unresolved.push("HOURS_UNVERIFIED");
  // An expected wait is an estimate: when it could eat the visit or run past last orders, check first.
  if (waitMayNotFit(timing, timing.conditions)) unresolved.push("WAIT_MAY_NOT_FIT");
  // Rain likely outdoors: a forecast, so it never excludes a place, but look at the sky before going.
  if (timing.conditions.some((x) => x.kind === "weather" && x.level === "rain")) unresolved.push("RAIN_LIKELY");
  // A report is a reason only while it still holds at the arrival, the rule the conditions use: a
  // crowd or queue report that became a condition, or an open/closed report valid past the arrival.
  const open = c.facts.open_state;
  const openHolds = open !== undefined && open.evidenceClass === "observation" && open.validUntil !== null && open.validUntil > timing.arrival;
  if (openHolds || timing.conditions.some((x) => x.basis === "report")) reasons.push("FRESH_REPORT");

  if (c.kind === "venue" && ctx.mode === "drive") {
    if (timing.travel.minutes > maxTravelFor(c, ctx)) return bail("TOO_FAR");
    limitVenueDeparture(c, ctx, timing);
  }

  // Positive timing reasons
  const shortTravel = ctx.mode === "walk" ? timing.travel.minutes <= 10 : timing.travel.minutes <= 15;
  if (shortTravel) reasons.push("SHORT_TRAVEL");
  if (timing.usefulMinutes >= timing.minUsefulMinutes * 1.5) reasons.push("ENOUGH_TIME");

  const admConf = adm ? adm.confidence : 0;
  const statusConf = c.facts["business_status"]?.confidence ?? 0;
  const evidenceConfidence = 0.5 * hoursConfidence + 0.3 * statusConf + 0.2 * admConf;

  const cls: Evaluation["class"] = unresolved.length ? "check_first" : "ready";
  if (cls === "check_first" && cta === "go") cta = "check";
  return { class: cls, excludedBy: null, reasons, unresolved, timing, cta, price: pr.price, ...(visitPrice && { visitPrice }), evidenceConfidence };
}
