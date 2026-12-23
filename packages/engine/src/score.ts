import { cuisineFromName, isFreshConfirmation, localClock, minutesBetween, type Interest } from "@outrn/core";
import { destinationOf, recreationKind, isStreetArt, type DestinationView } from "./destination.js";
import type { Candidate, CategoryPolicy, Evaluation, ReasonCode, RequestContext, ResultClass, Scores, Timing } from "./types.js";
import { waitFloorMinutes } from "./conditions.js";
import { isOutdoor, readWeather, WEATHER_LIMITS } from "./forecast.js";
import { dayPart, subtypeOf, type DayPart } from "./daypart.js";
import { ageLimitOf, deadlineOf, minorInParty, partyYoungest, type FeasibilityOutcome } from "./feasibility.js";
import { AMENITIES, KID_FACILITY_REASON, kidFacilitiesFor, restroomOf, youngestUnder } from "./amenities.js";
import { happyHourAt, OFFERS, outdoorSeatingWeather } from "./offers.js";
import { TASTE, tasteMatch, tasteWeights } from "./taste.js";
import { cuisinesOf } from "./cuisine.js";
import { hasOutingTipAt, timeBeforeEvent } from "./visit.js";
import { LIKELY_OPEN } from "./likely.js";

/**
 * Four separately inspectable scores. Feasibility is a gate, not a score; nothing here can
 * rescue a candidate that failed it, and Evidence is never traded against Appeal.
 */

/** Late dining and nightlife, alongside recreation that fits after arrival. */
const LATE_NIGHT = new Set(["bar", "nightclub", "restaurant"]);
export const isLateNightHour = (hour: number) => hour >= 21 || hour < 4;

/**
 * An event is pushed: it happens now and not tomorrow, and it is what someone out tonight is looking
 * for. It competes with places on one list (a strong boost, not a lane); one starting soon a little more.
 */
export const APPEAL_WEIGHTS = { chainPenalty: 0.15, lateNight: 0.1, hoursConfirmed: 0.1, primeTime: 0.05, offHours: 0.25, event: 0.25, eventStartsSoon: 0.05, popularNow: 0.1, destination: 0.1, destinationLongWindow: 0.1, destinationNamed: 0.05, familyNatureCenter: 0.08, familyActivity: 0.08, outingIdea: 0.1, socialVenue: 0.05, kidsEventForAdults: 0.35, notForTheCompany: 0.15 } as const;
/**
 * An event is popular right now from this score up, as its source measures demand (0 to 1): a film
 * among TMDB's ten most popular, a SeatGeek event in its top band. Ranking only, never a gate.
 */
export const POPULAR_FROM = 0.7;
/** How much of the travel score is "worth the trip" (see scoreCandidate), by window length. */
export const WORTH_THE_TRIP = { fromMinutes: 90, fullMinutes: 240, share: 0.5 } as const;
/**
 * Weather, as the seeded context rules rain_indoor and cold_indoor (0002) describe it: rain likely
 * (50%+) sinks outdoor places and lifts indoor ones a little; cold (38°F or below) sinks outdoor ones.
 * In appeal, where it outweighs a short walk: a park 3 minutes away in a downpour is not the pick.
 */
export const WEATHER_APPEAL = { rainOutdoor: -0.25, rainIndoor: 0.05, coldOutdoor: -0.15, rainChance: WEATHER_LIMITS.rainChance, coldF: WEATHER_LIMITS.coldF } as const;
const COMPANY_CATEGORY_BONUS: Record<NonNullable<RequestContext["company"]>, string[]> = {
  alone: ["cafe", "bookshop", "library", "gallery", "museum", "park", "cinema"],
  date: ["restaurant", "bar", "viewpoint", "waterfront", "cinema", "live_music", "gallery", "bowling", "activity"],
  friends: ["bar", "restaurant", "live_music", "market", "park", "theatre", "bowling", "arcade", "nightclub", "activity"],
  family: ["park", "garden", "museum", "market", "dessert", "attraction", "library", "bowling", "arcade", "activity"],
};

/** Food a quick, casual meal is made of: good for friends or family, not what a date is built around. */
const CASUAL_CUISINES: ReadonlySet<string> = new Set(["pizza", "burger", "fast_food", "chicken", "fried_chicken", "wings", "sandwich", "hot_dog", "bagel", "donut", "deli", "kebab", "fish_and_chips", "diner", "bubble_tea"]);
/** Bars an evening for two is not built around: the big screens, the pub crowd. */
const NOT_A_DATE_BAR: ReadonlySet<string> = new Set(["sports_bar", "pub"]);
/** Activities that are no date: a casino floor. */
const NOT_A_DATE_ACTIVITY: ReadonlySet<string> = new Set(["casino"]);

/**
 * Whether a place suits who is going: its category is one for that company, and, for a date, it is a
 * place an evening for two is built around. A restaurant whose every cuisine is casual (a pizza
 * counter, a burger joint), a pub or sports bar, and a casino are for friends, not a date. What a
 * place is not known to be stays as its category says.
 */
export function suitsCompany(c: Candidate, company: NonNullable<RequestContext["company"]>): boolean {
  if (!COMPANY_CATEGORY_BONUS[company].includes(c.category)) return false;
  if (company !== "date") return true;
  const subtype = subtypeOf(c);
  if (c.category === "bar") return !(subtype !== null && NOT_A_DATE_BAR.has(subtype));
  if (c.category === "activity") return !(subtype !== null && NOT_A_DATE_ACTIVITY.has(subtype));
  // Broad cuisine tags ("Italian") can hide a counter-service speciality.
  // This is a ranking hint only, never a cuisine claim or a filter.
  if (c.kind === "venue" && c.category === "restaurant" && cuisineFromName(c.name).some((x) => CASUAL_CUISINES.has(x))) return false;
  const cuisines = cuisinesOf(c);
  return !(cuisines.length > 0 && cuisines.every((x) => CASUAL_CUISINES.has(x)));
}

/** How far into a long window this search is: 0 up to 90 minutes, 1 from four hours (see WORTH_THE_TRIP). */
export function longWindowOf(ctx: RequestContext): number {
  const windowMinutes = Math.max(1, minutesBetween(ctx.now, deadlineOf(ctx)));
  return Math.max(0, Math.min(1, (windowMinutes - WORTH_THE_TRIP.fromMinutes) / (WORTH_THE_TRIP.fullMinutes - WORTH_THE_TRIP.fromMinutes)));
}

/** What being a destination adds to a place's appeal in this search (see scoreCandidate, and detour.ts). */
export function destinationAppeal(dest: DestinationView, ctx: RequestContext): number {
  return APPEAL_WEIGHTS.destination + longWindowOf(ctx) * APPEAL_WEIGHTS.destinationLongWindow + (dest.note ? APPEAL_WEIGHTS.destinationNamed : 0);
}

/** When choosing a whole outing, a counter order can still win on its own
 * merits without the bonus for nightlife or an automatic slot for variety. */
export function quickMeal(c: Candidate, t: Timing, ctx: RequestContext): boolean {
  if (c.category !== "restaurant" || t.visit.style !== "counter" || t.visit.typicalMinutes > 30 ||
      ctx.mood || ctx.categories?.length || ctx.cuisines?.length || ctx.diets?.length) return false;
  const until = Math.min(+deadlineOf(ctx), ctx.backBy?.getTime() ?? Infinity);
  return until - +ctx.now >= 120 * 60_000;
}

export function fullRecreation(c: Candidate, t: Timing, reasons: ReasonCode[]): string | null {
  if (!reasons.includes("OUTING_IDEA") || t.visit.typicalMinutes < 45 ||
      t.usefulMinutes - waitFloorMinutes(t.conditions) < t.visit.typicalMinutes) return null;
  return recreationKind(c);
}

export function scoreCandidate(
  c: Candidate,
  ctx: RequestContext,
  f: FeasibilityOutcome,
  policy: CategoryPolicy,
  maxTravel: number,
  weights: ReturnType<typeof tasteWeights> = tasteWeights(ctx),
): { scores: Scores; extraReasons: ReasonCode[]; dayPart: DayPart | null; tasteLead: Interest | null } {
  const extra: ReasonCode[] = [];
  const t = f.timing!;

  // Fit: travel slack, time slack, who is going, weather. (A mood is taste: see below.)
  // Travel counts against the time the user has: a 15-minute walk is nothing in an evening, a lot in an hour.
  const windowMinutes = Math.max(1, minutesBetween(ctx.now, deadlineOf(ctx)));
  const reach = Math.min(maxTravel, Math.max(10, windowMinutes * 0.25));
  // And, with time to spare, against what it buys (worth the trip): the share of the outing spent
  // getting there and back. A long trip is for a place that takes a while (a museum, a market, a
  // long meal), not a 25-minute ice cream. It counts from 90 minutes and fully from four hours.
  const worth = 1 - (2 * t.travel.minutes) / (2 * t.travel.minutes + t.visit.typicalMinutes);
  const longWindow = longWindowOf(ctx);
  const travelScore = (1 - longWindow * WORTH_THE_TRIP.share) * Math.max(0, 1 - t.travel.minutes / reach) + longWindow * WORTH_THE_TRIP.share * worth;
  // Time spent waiting (for a table, in line) is not time there.
  const timeSlack = Math.max(0, Math.min(1, (t.usefulMinutes - waitFloorMinutes(t.conditions) - t.minUsefulMinutes) / Math.max(15, t.minUsefulMinutes)));
  let chips = 0.5;
  // Suitability before preference: a venue with an adult age limit (a casino inside "activity") never
  // gets the family bonus its category would otherwise earn when a minor is in the party, nor a lift
  // from their taste (below). Feasibility has already excluded published limits; this sinks estimated
  // ones. A bar with no known limit is still a bar: no family bonus, and it sinks like one with a limit.
  const unsuitableForAge = ageDoubtIn(f.unresolved) ||
    (minorInParty(ctx) && ((ageLimitOf(c)?.minAge ?? 0) >= 18 || c.category === "bar" || c.category === "nightclub"));
  // An event made for children (its source says so) is a family's: the family bonus with a minor
  // along, and it sinks in appeal (below) for grown-ups out on their own.
  // Never for one that is probably for adults (a wine tasting tagged for kids): what the source says
  // of its audience does not lift an age doubt.
  const forKids = c.kind === "occurrence" && (c.facts.audience?.value as { kids?: unknown } | undefined)?.kids === true && !unsuitableForAge;
  const suitable = ctx.company && suitsCompany(c, ctx.company);
  if (ctx.company) {
    if (unsuitableForAge) chips -= 0.25;
    else if (suitable) chips += 0.25;
  }
  if (forKids && minorInParty(ctx)) chips += 0.25;
  chips = Math.max(0, Math.min(1, chips));
  let weather = 0.5;
  const outdoor = isOutdoor(c);
  // A forecast hour with no chance of rain given says nothing about rain: neither wet nor dry.
  const { rainy, dry, cold, hot } = readWeather(ctx.weather);
  if (ctx.weather) {
    if (outdoor) {
      // Heat is not a reason against going, but it is no longer good weather for it.
      weather = rainy || cold ? 0.1 : hot ? 0.5 : dry ? 0.9 : 0.5;
      if (dry && !cold && !hot) extra.push("WEATHER_SUITABLE");
    } else weather = rainy || cold ? 0.7 : 0.5;
  }
  let fit = 0.4 * travelScore + 0.3 * timeSlack + 0.15 * chips + 0.15 * weather;
  if (f.reasons.includes("CLOSES_SOON")) fit -= 0.1;
  fit = Math.max(0, Math.min(1, fit));

  // Appeal: modest prior + permitted signals + distinct occurrences + overrides + context rules
  let appeal = 0.5;
  // Prefer an actionable outing over a bare venue in close calls. Avoid attaching
  // general venue suggestions to a specific performance.
  // Pool-hall tips include how to check the door and table wait. Keep those instructions
  // for young adults without rewarding the venue for having them.
  const poolCheck = f.unresolved.includes("BAR_AGE_UNCONFIRMED") && subtypeOf(c) === "billiards";
  if ((!unsuitableForAge || poolCheck) && hasOutingTipAt(c, t.arrival) && (c.kind === "venue" || c.category === "event_site")) {
    extra.push("OUTING_IDEA");
    // A concrete order helps on a short break. When friends have the evening
    // free, a snack should not outrank a full outing just because it has a menu tip.
    const quickStop = t.visit.style === "counter" && t.visit.typicalMinutes <= 30;
    const broad = !ctx.categories?.length && !ctx.cuisines?.length && !ctx.diets?.length && !ctx.mood;
    const minutes = ctx.backBy ? Math.min(windowMinutes, minutesBetween(ctx.now, ctx.backBy)) : windowMinutes;
    const weight = quickStop && broad ? Math.max(0, Math.min(1, (150 - minutes) / 60)) : 1;
    if (c.kind === "venue" && !unsuitableForAge) appeal += APPEAL_WEIGHTS.outingIdea * weight;
  }
  if (c.hasLandmarkId) {
    appeal += 0.1;
    extra.push("LANDMARK");
  }
  const completeness = ["website", "phone", "opening_hours"].filter((a) => c.facts[a as keyof typeof c.facts]).length / 3;
  appeal += 0.1 * completeness;
  if (c.kind === "occurrence") appeal += APPEAL_WEIGHTS.event + (f.reasons.includes("EVENT_STARTS_SOON") ? APPEAL_WEIGHTS.eventStartsSoon : 0);
  // What people are going to now: a popular film's screening, a show in demand. Like taste, never a
  // lift or a claim for an adult place or an adult-limited event with a minor along.
  const popularity = c.kind === "occurrence" ? (c.facts.popularity?.value as { score?: unknown } | undefined)?.score : undefined;
  if (typeof popularity === "number" && popularity >= POPULAR_FROM && !unsuitableForAge) {
    appeal += APPEAL_WEIGHTS.popularNow;
    extra.push("POPULAR_NOW");
  }
  // A place worth going out of the way for (a preserve, gardens, a lookout): more so with the time to
  // go out of the way, where it outweighs the longer trip that fit holds against it, and a little more
  // when it is one anyone local would name (the curated list, which says why).
  const dest = c.kind === "venue" ? destinationOf(c) : null;
  if (dest) {
    appeal += destinationAppeal(dest, ctx);
    // For a family, prefer an outing at a nature center over an otherwise
    // comparable trail. This says nothing about hours of buildings on site.
    if (minorInParty(ctx) && dest.kind === "nature" && /\bnature cent(?:er|re)\b/i.test(c.name)) appeal += APPEAL_WEIGHTS.familyNatureCenter;
    extra.push("DESTINATION");
  }
  if (forKids && !minorInParty(ctx)) appeal -= APPEAL_WEIGHTS.kidsEventForAdults;
  // A place of the company's kind that is no place for it (a pub, a casino floor, a pizza counter on a
  // date) sinks, so the wine bar and the dinner come first.
  if (ctx.company && COMPANY_CATEGORY_BONUS[ctx.company].includes(c.category) && !suitable) appeal -= APPEAL_WEIGHTS.notForTheCompany;
  // Break close ties using the style the venue actually lists. This never
  // overrides an age doubt or turns a bare listing into a scheduled event.
  if (c.kind === "venue" && c.category === "bar" && !unsuitableForAge) {
    const style = subtypeOf(c);
    const forTwo = ctx.company === "date" && (style === "wine_bar" || style === "cocktail_bar");
    const forFriends = ctx.company === "friends" && (style === "arcade_bar" || style === "bowling_bar" || style === "sports_bar" || style === "pub");
    if (forTwo || forFriends) appeal += APPEAL_WEIGHTS.socialVenue;
  }
  // A franchise is the same everywhere; prefer the local place unless the user asked for that kind of place.
  if (c.brand && !ctx.categories?.includes(c.category)) appeal -= APPEAL_WEIGHTS.chainPenalty;
  const arrivalHour = localClock(t.arrival, ctx.timezone).hour;
  if (isLateNightHour(arrivalHour) && (fullRecreation(c, t, extra) ||
      (LATE_NIGHT.has(c.category) && !quickMeal(c, t, ctx)))) appeal += APPEAL_WEIGHTS.lateNight;
  // Open isn't the same as a good idea: a park after dark or a bar at 10am sinks, a café at 8am rises.
  // An event is its own time, so the kind of place it is held in doesn't judge it.
  const part = c.kind === "occurrence" ? null : dayPart(c.category, t.arrival, ctx.timezone, ctx.sunset, subtypeOf(c));
  if (part === "prime") appeal += APPEAL_WEIGHTS.primeTime;
  else if (part === "off") appeal -= APPEAL_WEIGHTS.offHours;
  // "Confirmed" needs a recent verification (a founder check or an observation) and no dispute;
  // which source published the hours is not enough, and a fetch date is not a verification.
  const hours = c.kind === "venue" ? c.facts.opening_hours : undefined;
  if (hours && isFreshConfirmation(hours.verifiedAt, hours.conflict, ctx.now)) {
    appeal += APPEAL_WEIGHTS.hoursConfirmed;
    extra.push("HOURS_CONFIRMED");
  }
  // Not once the place is dark for the day ("off": a park or waterfront after sunset), which the window would contradict.
  if (ctx.sunset && outdoor && !isStreetArt(c) && part !== "off" && (c.category === "viewpoint" || c.category === "waterfront" || c.category === "park")) {
    const m = minutesBetween(t.arrival, ctx.sunset);
    // No forecast keeps the window as before; a forecast must say it is dry, not merely not say rain.
    const clear = !ctx.weather || dry;
    if (m >= -20 && m <= 60 && clear) {
      appeal += 0.15;
      extra.push("SUNSET_WINDOW");
    }
  }
  // Skip happy-hour promotions when anyone in the party is known to be under 21.
  const youngest = partyYoungest(ctx);
  if ((youngest === undefined || (youngest !== "minor" && youngest >= 21)) && happyHourAt(c, t.arrival, t.latestFinish)) {
    appeal += OFFERS.appeal;
    extra.push("HAPPY_HOUR");
  }
  if (outdoorSeatingWeather(c, ctx)) {
    appeal += OFFERS.appeal;
    extra.push("OUTDOOR_SEATING");
  }
  // What it has for who is going: an accessible restroom for a wheelchair user, high chairs for a
  // toddler (one lift, however many); no restroom counts against it with young children.
  const restroom = restroomOf(c);
  if (ctx.requireWheelchair && restroom.wheelchair === "yes") {
    appeal += AMENITIES.appeal;
    extra.push("ACCESSIBLE_RESTROOM");
  }
  const kids = kidFacilitiesFor(c, ctx);
  if (kids.length) {
    appeal += AMENITIES.appeal;
    extra.push(...kids.map((k) => KID_FACILITY_REASON[k.facility]));
  }
  if (restroom.available === "no" && youngestUnder(ctx, AMENITIES.restroomNeededUnder)) appeal -= AMENITIES.appeal;
  if (outdoor) appeal += (rainy ? WEATHER_APPEAL.rainOutdoor : 0) + (cold ? WEATHER_APPEAL.coldOutdoor : 0);
  else if (rainy) appeal += WEATHER_APPEAL.rainIndoor;
  appeal += c.boost;

  // Novelty: recently shown on this device. Dismissals have already been excluded.
  let novelty = 1;
  if (ctx.seenIds?.includes(c.id)) novelty -= 0.6;
  if (ctx.seenIds?.includes(c.venueId) && c.kind === "occurrence") novelty -= 0.3;
  novelty = Math.max(0, novelty);

  // Taste: what this person likes, and what this search is in the mood for (taste.ts). A love does
  // not lift a poor idea for the hour: a park after dark is no better for someone who loves parks.
  const taste = weights ? tasteMatch(c, weights) : null;
  if (taste && part === "off") taste.score = Math.min(taste.score, 0.5);
  // Avoid promoting a place as a personal match when the party may not get in.
  if (taste && unsuitableForAge) {
    taste.score = Math.min(taste.score, 0.5);
    taste.lead = null;
  }
  if (taste?.lead) extra.unshift("TASTE_MATCH");

  // Prefer a family activity only for a matching interest and enough time
  // to do the full activity. Short stops keep their normal ranking.
  const rules = c.facts.entry_rules;
  if (taste?.lead && c.category === "activity" && fullRecreation(c, t, extra) &&
      ctx.company === "family" && minorInParty(ctx) && rules?.evidenceClass === "published" &&
      !rules.conflict && (rules.value as { familyOnly?: boolean }).familyOnly) {
    appeal += APPEAL_WEIGHTS.familyActivity;
  }
  appeal = Math.max(0, Math.min(1, appeal));

  void policy;
  const scores: Scores = { evidence: +f.evidenceConfidence.toFixed(3), fit: +fit.toFixed(3), appeal: +appeal.toFixed(3), novelty: +novelty.toFixed(3) };
  if (taste) scores.taste = taste.score;
  return { scores, extraReasons: extra, dayPart: part, tasteLead: taste?.lead ?? null };
}

/**
 * One number for how good an option is within its class: appeal, then fit, novelty least. With a
 * taste or a mood, how well it matches leads: what someone loves comes before what is merely near.
 */
export function merit(e: Evaluation): number {
  const s = e.scores;
  // A destination past the everyday reach with one like it nearer pays back its bonus (detour.ts).
  const appeal = s.appeal - (e.detour?.appeal ?? 0);
  const m = s.taste !== undefined ? s.taste * TASTE.merit.taste + appeal * TASTE.merit.appeal + s.fit * TASTE.merit.fit + s.novelty * TASTE.merit.novelty : appeal * 0.5 + s.fit * 0.35 + s.novelty * 0.15;
  // Likely open, not known to be: less the cost of checking, and of the times places like it are shut then.
  return e.likelyOpen ? m - LIKELY_OPEN.checkCost - (1 - e.likelyOpen.open / e.likelyOpen.listed) * LIKELY_OPEN.missCost : m;
}

/**
 * Where an option ranks: Ready, and Check first on its hours alone where places like it are likely
 * open then (LIKELY_OPEN), lead; the rest of Check first follows. A place outdoors in the dark that
 * would lead (a park open all night at 10:30pm, or likely open: dayPart "off") ranks with Check
 * first, by merit, which its hour already costs: being open is not enough to come before every bar
 * worth checking. A café at 9pm keeps its standing: it is a poor idea for the hour, not a dark lawn.
 * Its class (the card's label) is its own.
 */
export function standing(e: Evaluation): ResultClass {
  const s = e.class === "check_first" && e.likelyOpen ? "ready" : e.class;
  // Likely open or known to be, a dark lawn is no better for it.
  return s === "ready" && e.dayPart === "off" && isOutdoor(e.candidate) ? "check_first" : s;
}

/**
 * A doubt the party may go in at all: a bar with a child along, a place likely 21+. These come only
 * with an age in the request (feasibility), and such a place ranks after every other option: nothing
 * that moves the rest (a dark lawn's demotion, a taste, an appeal) lifts it onto a family's first page.
 */
const AGE_DOUBTS: ReadonlySet<string> = new Set(["AGE_LIMIT_LIKELY", "AGE_LIMIT_UNCERTAIN", "KIDS_UNCERTAIN", "BAR_AGE_UNCONFIRMED", "FILM_GUARDIAN_REQUIRED"]);
export function ageDoubtIn(unresolved: readonly string[]): boolean {
  return unresolved.some((c) => AGE_DOUBTS.has(c));
}
export function hasAgeDoubt(e: Evaluation): boolean {
  return ageDoubtIn(e.unresolved);
}

/** Ordering within the eligible set: standing, then merit; a film advisory sinks without becoming
 * an admission doubt, while a doubt the party can get in stays last. */
export function compareEvaluations(a: Evaluation, b: Evaluation): number {
  const rank = (e: Evaluation) => {
    const s = standing(e);
    const r = s === "ready" ? 0 : s === "check_first" ? 1 : 2;
    if (r <= 1 && hasAgeDoubt(e)) return 1.5;
    if (r <= 1 && e.unresolved.includes("FILM_RATING_ADVISORY")) return 1.25;
    return r;
  };
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  const wa = merit(a);
  const wb = merit(b);
  if (wb !== wa) return wb - wa;
  // Equal on merit: better evidence, shorter travel, less waiting, then name. The same search always gives
  // the same order, whatever order the places were loaded in (ids are random).
  if (b.scores.evidence !== a.scores.evidence) return b.scores.evidence - a.scores.evidence;
  const ta = a.timing?.travel.minutes ?? Number.POSITIVE_INFINITY;
  const tb = b.timing?.travel.minutes ?? Number.POSITIVE_INFINITY;
  if (ta !== tb) return ta - tb;
  // Count waiting at home as well as at the venue. Delaying the trip to
  // a later session should not make it beat an equally good earlier one.
  const wait = ((a.timing?.departAt.getTime() ?? 0) - (b.timing?.departAt.getTime() ?? 0)) +
    (timeBeforeEvent(a) - timeBeforeEvent(b)) * 60_000;
  if (wait) return wait;
  return a.candidate.name.localeCompare(b.candidate.name, "en") || (a.candidate.id < b.candidate.id ? -1 : a.candidate.id > b.candidate.id ? 1 : 0);
}
