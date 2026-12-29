import { ACTIVITY_OF_CATEGORY, type IdeaBudget, cuisineGroups, haversineMetres, localClock, matchKey, minutesBetween, ownValue, websiteUrl } from "@outrn/core";
import type { Candidate, Evaluation, Relaxation, RequestContext, ResultClass, Shortlist } from "./types.js";
import { compareEvaluations, fullRecreation, hasAgeDoubt, isLateNightHour, merit, quickMeal, standing } from "./score.js";
import { subtypeOf } from "./daypart.js";
import { isStreetArt, recreationKind } from "./destination.js";
import { isOutdoor } from "./forecast.js";
import { daylightOn, deadlineOf, minorInParty, partyYoungest } from "./feasibility.js";
import { candidateInterests, TASTE } from "./taste.js";
import { ENGINE_VERSION, WEIGHTS_VERSION } from "./types.js";
import { hasDropInWindow } from "./visit.js";

/**
 * Diversity and the fewer-than-three rule.
 *
 * Each standing prefers fresh options, then falls back to repeats. The first page can reserve
 * space for a distinct favorite, a show starting soon, or a social activity with a site to check.
 * Within a standing, a broad request prefers distinct activities, then fills gaps, where a repeat
 * of what was just shown (the same kind of place, the same cuisine) costs a little: a slightly
 * lower-scored Thai place comes before a third Italian one, but a much better Italian place still wins. Narrowed request (a category chip, or
 * a cuisine): respect it — three bars is a valid answer to "bars" — though cuisines still vary within it.
 * A child venue is not shown beside its parent. Never fill a third slot by silently relaxing a
 * constraint; name the relaxation instead.
 */

/**
 * What a repeat costs, in merit (see score.ts), against each of the last `window` places shown:
 * the same category, and the same kind within it (a cuisine group, or the subtype of an activity).
 * Merit gaps between neighbours are usually a few hundredths; a place that is better by more than
 * the penalty keeps its place.
 */
export const VARIETY = { window: 3, sameCategory: 0.03, sameKind: 0.05 } as const;

/** What makes two places of one category the same kind: their cuisine groups, or their subtype. */
function kindsOf(e: Evaluation): Set<string> {
  const f = e.candidate.facts;
  const cuisines = (f.cuisine?.value as { values?: unknown } | undefined)?.values;
  const kinds = Array.isArray(cuisines) ? cuisineGroups(cuisines.filter((x): x is string => typeof x === "string")) : new Set<string>();
  const subtype = (f.subtype?.value as { value?: unknown } | undefined)?.value;
  if (typeof subtype === "string") kinds.add(`${e.candidate.category}:${subtype}`);
  return kinds;
}

function repeatPenalty(e: Evaluation, kinds: Set<string>, recent: Evaluation[], kindCache: Map<Evaluation, Set<string>>): number {
  let p = 0;
  for (const r of recent) {
    if (r.candidate.category === e.candidate.category) p += VARIETY.sameCategory;
    const rk = kindCache.get(r)!;
    for (const k of kinds) {
      if (rk.has(k)) {
        p += VARIETY.sameKind;
        break;
      }
    }
  }
  return p;
}

interface Pass {
  cls: Exclude<ResultClass, "ineligible"> | "any";
  diverse: boolean;
  freshOnly?: boolean;
  /** Release children held back while their parent was eligible (the parent still must not be shown). */
  releaseChildren: boolean;
}

// A refresh tries unseen, suitable options within each standing before it
// repeats. Exhaust the Ready pool before moving on to Check first.
function selectionPasses(refresh: boolean): Pass[] {
  const passes: Pass[] = [];
  for (const cls of ["ready", "check_first"] as const) {
    for (const freshOnly of refresh ? [true, false] : [false]) {
      passes.push({ cls, diverse: true, freshOnly, releaseChildren: false }, { cls, diverse: false, freshOnly, releaseChildren: false });
    }
  }
  return [...passes, { cls: "any", diverse: false, releaseChildren: true }];
}

const likes = (e: Evaluation) => (e.scores.taste ?? 0.5) > 0.5;
const loved = (e: Evaluation) => (e.scores.taste ?? 0) >= TASTE.loved;
const goodFit = (e: Evaluation) => e.dayPart !== "off" && (e.scores.taste ?? 0.5) >= 0.5;
/** A preference or variety rule must not promote something the party should check for age fit. */
const filmRatingDoubt = (e: Evaluation) => e.unresolved.includes("FILM_RATING_ADVISORY");
const partyFitDoubt = (e: Evaluation) => hasAgeDoubt(e) || filmRatingDoubt(e);
// Seeing a venue slightly lowers its other sessions' merit. It does not mean
// the user has seen a different performance at the same address.
const viewed = (e: Evaluation, ctx: RequestContext) => ctx.seenIds?.includes(e.candidate.id) === true;
const kidsOnly = (e: Evaluation, ctx: RequestContext) =>
  e.candidate.kind === "occurrence" && (e.candidate.facts.audience?.value as { kids?: boolean })?.kids === true && !minorInParty(ctx);

// A bar with arcade games can sit alongside a wine bar. Distinguish a
// full meal from a quick stop, without giving chains a guaranteed slot.
function activity(e: Evaluation): string {
  const c = e.candidate;
  if (c.category === "bar" && (subtypeOf(c) === "arcade_bar" || subtypeOf(c) === "bowling_bar")) return "entertainment";
  if (c.category === "dessert") return "dessert";
  return ACTIVITY_OF_CATEGORY[c.category];
}

// A game of pool, a bowling lane and a VR session are different plans. Count
// the activity where we have a real idea and time to do it, so a second
// bowling alley does not win a slot just because it is also a bar.
function varietyKey(e: Evaluation): string {
  const kind = e.timing && fullRecreation(e.candidate, e.timing, e.reasons);
  return kind ? "play:" + kind : activity(e);
}

function shortStop(e: Evaluation, ctx: RequestContext): boolean {
  return e.candidate.kind === "venue" && e.reasons.includes("OUTING_IDEA") && !!e.timing && e.timing.visit.typicalMinutes <= 25 &&
    !!(e.candidate.facts.outing_tip?.value as { suggestedMinimum?: number })?.suggestedMinimum &&
    +deadlineOf(ctx) - +ctx.now >= 90 * 60_000;
}

/** Nearby short outdoor cards can describe one walk split across several pins. Keep one on a
 * broad first page; direct category searches still expose every independently sourced place. */
export const SHORT_OUTDOOR_CLUSTER_M = 400;
function shortOutdoorStop(e: Evaluation): boolean {
  return e.candidate.kind === "venue" && isOutdoor(e.candidate) && e.reasons.includes("OUTING_IDEA") &&
    !!e.timing && e.timing.visit.typicalMinutes <= 30;
}

function incidental(e: Evaluation, ctx: RequestContext): boolean {
  // A game that still needs confirmation can earn a place on merit. Don't
  // give it a variety slot if getting there and back takes longer than playing.
  if (e.class === "check_first" && e.timing && 2 * e.timing.travel.minutes > e.timing.visit.typicalMinutes &&
      e.reasons.includes("OUTING_IDEA") && recreationKind(e.candidate)) return true;
  const c = e.candidate;
  if (c.kind === "occurrence" || likes(e) || ctx.budget === "free" || ctx.features?.includes("wifi")) return false;
  if (e.timing && quickMeal(c, e.timing, ctx)) return true;
  if (ctx.company === "alone") return false;
  if (shortStop(e, ctx)) return true;
  // For variety alone, don't send someone on a longer round trip than the stop itself.
  if (c.category === "dessert") return !!c.brand || !!(e.timing && 2 * e.timing.travel.minutes > e.timing.visit.typicalMinutes);
  if (c.category === "library" || c.category === "community") {
    return !e.reasons.includes("OUTING_IDEA") || +deadlineOf(ctx) - +ctx.now >= 90 * 60_000;
  }
  return c.category === "bookshop" && !!c.brand;
}

/** Options on the first page. */
export const FIRST_PAGE = 3;

// With enough time for a real outing, don't reserve a leading slot for an
// unconfirmed micro-activity when the round trip takes longer than the visit.
// It remains available on later pages (or in a sparse search), and nearby
// short-break ideas retain their normal rank.
function longTripToUnconfirmedShortActivity(e: Evaluation, ctx: RequestContext): boolean {
  const { candidate, timing } = e;
  if (candidate.category !== "activity" || e.class !== "check_first" || !timing ||
      !shortStop(e, ctx) || !e.unresolved.includes("ADMISSION_UNKNOWN") ||
      !e.unresolved.includes("PRICE_UNKNOWN")) return false;
  const gettingThere = minutesBetween(timing.departAt, timing.arrival);
  const returning = timing.returnTravel?.minutes ?? timing.travel.minutes;
  return gettingThere + returning > timing.visit.typicalMinutes;
}

// A day-long children's station can fill an open slot. Give complete plans priority
// when the trip and check-in already take more time than the typical drop-in.
function longTripToUnpricedKidsDropIn(e: Evaluation): boolean {
  const { candidate, timing } = e;
  const event = candidate.occurrence;
  const kids = (candidate.facts.audience?.value as { kids?: boolean } | undefined)?.kids;
  if (!timing || !kids || !event?.end || !hasDropInWindow(candidate) ||
    !e.unresolved.includes("PRICE_UNKNOWN") || minutesBetween(event.start, event.end) < 5 * 60) return false;
  const gettingThere = minutesBetween(timing.departAt, timing.arrival);
  const returning = timing.returnTravel?.minutes ?? timing.travel.minutes;
  return gettingThere + returning > timing.visit.typicalMinutes;
}

// A dish with a known price is useful when the meal total still needs checking.
// At mealtimes it can also lead ahead of unpriced desserts or food pop-ups.
function preferPricedOrder(ordered: Evaluation[], ctx: RequestContext): void {
  const cap = ctx.budget;
  const lead = ordered[0];
  if (ctx.mood !== "food" || typeof cap !== "number" || !lead?.timing ||
      lead.class !== "check_first" || !lead.unresolved.includes("PRICE_UNKNOWN")) return;
  const { candidate } = lead;
  const restaurant = candidate.kind === "venue" && candidate.category === "restaurant";
  if (!restaurant) {
    const { hour, minutes } = localClock(ctx.now, ctx.timezone);
    const lunch = minutes >= 11 * 60 + 30 && minutes < 14 * 60 + 30;
    const dinner = hour >= 17 && hour < 22;
    const dessert = candidate.kind === "venue" && candidate.category === "dessert";
    const cafe = candidate.kind === "venue" && candidate.category === "cafe";
    const foodPopUp = candidate.kind === "occurrence" && candidateInterests(candidate, false).food === 1;
    const lunchLead = lunch && (dessert || foodPopUp);
    const dinnerLead = dinner && (cafe || dessert || foodPopUp);
    if (!lunchLead && !dinnerLead) return;
  }
  const priced = (e: Evaluation) => {
    const tip = e.candidate.facts.outing_tip;
    const cost = (tip?.value as { budget?: { perPerson: number } } | undefined)?.budget?.perPerson;
    return e.reasons.includes("OUTING_IDEA") && tip && !tip.conflict && cost !== undefined && cost <= cap;
  };
  if (priced(lead)) return;
  const nearby = lead.timing.travel.minutes + 5;
  const index = ordered.findIndex(e => e.candidate.kind === "venue" && e.candidate.category === "restaurant" &&
    e.class === lead.class && standing(e) === standing(lead) && !viewed(e, ctx) && goodFit(e) &&
    (e.scores.taste ?? 0.5) >= (lead.scores.taste ?? 0.5) && (!lead.tasteLead || e.tasteLead === lead.tasteLead) &&
    e.timing && +e.timing.departAt === +ctx.now && e.timing.travel.minutes <= nearby &&
    (restaurant || e.timing.usefulMinutes >= e.timing.visit.typicalMinutes) &&
    !e.reasons.includes("CLOSES_SOON") && e.unresolved.every(code => code === "PRICE_UNKNOWN") && priced(e));
  if (index > 0) [ordered[0], ordered[index]] = [ordered[index]!, lead];
}

/**
 * Keep the leader and cover distinct favorites with the remaining slots.
 * Preserve the original labels, caveats and the order of the rest of the deck.
 * On refresh, a favorite the person already saw can wait for its score.
 */
function keepLovedOnFirstPage(ordered: Evaluation[], ctx: RequestContext, broad: boolean): void {
  if (ordered.length <= FIRST_PAGE) return;
  const page = ordered.slice(0, FIRST_PAGE);
  // Protect the leader and the first example of each interest, not three copies of it.
  const shown = new Set<Evaluation["tasteLead"]>();
  page.forEach((e) => {
    if (loved(e) && !shown.has(e.tasteLead)) shown.add(e.tasteLead);
  });
  const eligibleLove = (e: Evaluation) => {
    // Nor one the party may not be let into (a 16+ arcade, children's ages unknown): a love does not lift that.
    if (!loved(e) || viewed(e, ctx) || !goodFit(e) || partyFitDoubt(e) || kidsOnly(e, ctx)) return false;
    if (e.candidate.category === "market" && e.unresolved.includes("HOURS_UNKNOWN")) {
      // A named weekly market isn't an everyday store. Don't pin it on another day.
      const days = e.candidate.name.toLowerCase().match(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g);
      const day = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][localClock(e.timing!.arrival, ctx.timezone).weekday]!;
      if (days && !days.includes(day)) return false;
    }
    return e.unresolved.length <= 1 || !!e.candidate.facts.website || !!e.candidate.facts.phone;
  };
  const rest = ordered.slice(FIRST_PAGE);
  const clusterPromoted = new Set<Evaluation>();
  const clusterDisplaced: Evaluation[] = [];
  // Resolve same-walk favorites first so a later normal promotion cannot reserve their slot.
  for (const e of broad ? rest : []) {
    if (!eligibleLove(e) || shown.has(e.tasteLead) || !shortOutdoorStop(e)) continue;
    // A favorite on the same short walk replaces that walk's generic card; it must not consume
    // a different slot and turn one cluster back into two apparent outing choices.
    const cluster = page.findIndex((p) => shortOutdoorStop(p) &&
      haversineMetres(p.candidate.point, e.candidate.point) <= SHORT_OUTDOOR_CLUSTER_M);
    if (cluster >= 0) {
      if (loved(page[cluster]!)) continue;
      clusterDisplaced.push(page[cluster]!);
      page[cluster] = e;
      clusterPromoted.add(e);
      shown.add(e.tasteLead);
    }
  }
  const open: number[] = [];
  shown.clear();
  page.forEach((e, i) => {
    if (loved(e) && !shown.has(e.tasteLead)) shown.add(e.tasteLead);
    else if (i > 0) open.push(i);
  });
  const promoted: Evaluation[] = [];
  for (const e of rest) {
    if (promoted.length >= open.length) break;
    if (clusterPromoted.has(e) || !eligibleLove(e) || shown.has(e.tasteLead)) continue;
    // A second loved card from the same short walk cannot use another page slot.
    if (broad && shortOutdoorStop(e) && page.some((p) => shortOutdoorStop(p) &&
      haversineMetres(p.candidate.point, e.candidate.point) <= SHORT_OUTDOOR_CLUSTER_M)) continue;
    shown.add(e.tasteLead);
    promoted.push(e);
  }
  if (!promoted.length && !clusterPromoted.size) return;
  // The lowest open slots, so a single love takes the last one as it always has.
  const slots = open.slice(open.length - promoted.length);
  const displaced = slots.map((i) => page[i]!);
  slots.forEach((i, k) => (page[i] = promoted[k]!));
  const moved = new Set([...promoted, ...clusterPromoted]);
  const remaining = rest.filter((e) => !moved.has(e));
  ordered.splice(0, ordered.length, ...page, ...clusterDisplaced, ...displaced, ...remaining);
}

/** Promotions run after initial selection. Recheck the composed page so none can make two nearby
 * short outdoor stops look like two different plans. The initial pass guarantees that a deck with
 * fewer than three distinct choices is already sparse; this pass only moves a deferred twin back. */
function keepOutdoorClustersOffFirstPage(ordered: Evaluation[]): void {
  const page: Evaluation[] = [];
  const deferred: Evaluation[] = [];
  for (const e of ordered) {
    const repeats = shortOutdoorStop(e) && page.some((shown) => shortOutdoorStop(shown) &&
      haversineMetres(shown.candidate.point, e.candidate.point) <= SHORT_OUTDOOR_CLUSTER_M);
    if (page.length < FIRST_PAGE && !repeats) page.push(e);
    else deferred.push(e);
  }
  ordered.splice(0, ordered.length, ...page, ...deferred);
}

/**
 * If the first three are only stops for food, drinks or browsing, make room for
 * something to do. A dated event starting soon can also earn the last slot if
 * a ticket is the only question and the user has a link to check. A bare show
 * venue with no programme never qualifies. No eligibility or card label changes.
 */
function keepActivityOnFirstPage(ordered: Evaluation[], ctx: RequestContext): void {
  if (ordered.length <= FIRST_PAGE) return;
  const page = ordered.slice(0, FIRST_PAGE);
  // A Food search already contains only dining options or food events.
  if (ctx.mood === "food" || page.some((e) => e.candidate.kind === "occurrence")) return;
  const hasActivity = page.some((e) => ["entertainment", "culture", "outdoors"].includes(activity(e)) && !incidental(e, ctx));
  // Keep explicit matches. With a mood, the new activity must match it too.
  let slot = FIRST_PAGE - 1;
  while (slot > 0 && (likes(page[slot]!) || page[slot]!.candidate.kind === "occurrence")) slot--;
  if (slot < 1) return;
  const alreadyChecking = page.some((p) => p.class === "check_first");
  const social = ctx.company === "friends" || ctx.company === "date" || ctx.company === "family";
  const index = ordered.findIndex((e, i) => {
    if (i < FIRST_PAGE || viewed(e, ctx) || !goodFit(e) || partyFitDoubt(e) || (ctx.mood && !likes(e))) return false;
    if (e.class === "check_first" && alreadyChecking) return false;
    const c = e.candidate;
    const site = (c.facts.website?.value as { value?: unknown })?.value;
    const canCheck = e.unresolved.length === 1 && typeof site === "string" && !!websiteUrl(site);
    if (c.kind === "occurrence") {
      if (kidsOnly(e, ctx)) return false;
      // A drop-in exhibit or light walk can be joined after it opens.
      const running = c.category === "event_site" && e.class === "ready" &&
        c.occurrence && c.occurrence.start <= ctx.now && (c.facts.admission?.value as { requirement?: string })?.requirement === "walk_in";
      if (running) return true;
      if (!e.reasons.includes("EVENT_STARTS_SOON")) return false;
      // A dated paid session with published price and a direct schedule may
      // still require a call. Never turn missing admission into a ticket claim.
      const checkAdmission = e.unresolved[0] === "ADMISSION_UNCONFIRMED" ||
        (e.unresolved[0] === "ADMISSION_UNKNOWN" && c.facts.price?.evidenceClass === "published" && !!c.occurrence?.end);
      return e.class === "ready" || (canCheck && checkAdmission);
    }
    if (hasActivity || activity(e) !== "entertainment" || subtypeOf(c) === "casino") return false;
    if (e.class === "ready") return true;
    // For a social outing, a nearby game with a site to check can be worth
    // one slot. No unlisted shows, uncertain admission, price or age issues.
    return (social || ctx.mood === "active") && e.dayPart === "prime" && e.timing !== null && e.timing.travel.minutes <= 20 &&
      (c.category === "activity" || c.category === "arcade" || c.category === "bowling") &&
      canCheck && e.unresolved[0] === "HOURS_UNKNOWN";
  });
  if (index < 0) return;
  const [pick] = ordered.splice(index, 1);
  const displaced = ordered[slot]!;
  ordered[slot] = pick!;
  ordered.splice(FIRST_PAGE, 0, displaced);
}

// On a short break keep a Ready lead, then show the person's favorite
// alongside it if the only uncertainty is a price they can check.
function featureCafeBreak(ordered: Evaluation[], ctx: RequestContext): void {
  if (ctx.mood !== "relaxed" || typeof ctx.budget !== "number" || +deadlineOf(ctx) - +ctx.now > 90 * 60_000) return;
  const [lead, second, pick] = ordered;
  if (!lead || !second || !pick || lead.class !== "ready" || second.class !== "ready" ||
      second.candidate.kind !== "venue" || lead.tasteLead || second.tasteLead) return;
  const { timing, candidate, unresolved, reasons } = pick;
  if (candidate.kind !== "venue" || pick.tasteLead !== "cafes" || !loved(pick) || !goodFit(pick) || viewed(pick, ctx) ||
      pick.class !== "check_first" || unresolved.length !== 1 || unresolved[0] !== "PRICE_UNKNOWN" ||
      !timing || +timing.departAt !== +ctx.now || 2 * timing.travel.minutes > timing.visit.typicalMinutes ||
      reasons.includes("CLOSES_SOON") || !reasons.includes("OUTING_IDEA")) return;
  const { outing_tip: tip, phone } = candidate.facts;
  if (!tip || tip.conflict) return;
  const cost = (tip.value as { budget?: IdeaBudget }).budget?.perPerson;
  // For caps below $10 require a listed order. A phone number alone
  // can help check the price, but cannot establish a budget match.
  if (cost !== undefined ? cost <= ctx.budget : ctx.budget >= 10 && phone && !phone.conflict) {
    [ordered[1], ordered[2]] = [pick, second];
  }
}

/**
 * A nearby, specific outing can fill a gap in a broad search. Do not displace
 * a personal match, reinsert something seen, or hide an admission question.
 * These are swaps within the already eligible, deduplicated list.
 */
function roundOutPage(ordered: Evaluation[], ctx: RequestContext): void {
  if (ctx.mood || ordered.length <= FIRST_PAGE) return;
  const category = (e: Evaluation) => e.candidate.category;
  const game = (e: Evaluation) => ["activity", "bowling", "arcade"].includes(category(e));
  const family = (e: Evaluation) => (e.candidate.facts.entry_rules?.value as { familyOnly?: boolean })?.familyOnly;
  const specific = (e: Evaluation) => e.reasons.includes("OUTING_IDEA");
  const snack = (e: Evaluation) => category(e) === "dessert" || category(e) === "cafe";
  const replace = (slot: number, fits: (e: Evaluation) => boolean) => {
    if (slot < 0 || likes(ordered[slot]!)) return;
    const i = ordered.findIndex((e, i) => i >= FIRST_PAGE && !viewed(e, ctx) && !partyFitDoubt(e) &&
      goodFit(e) && specific(e) && e.timing && e.timing.travel.minutes <= 25 && fits(e));
    if (i < 0) return;
    const [pick] = ordered.splice(i, 1);
    const [old] = ordered.splice(slot, 1, pick!);
    ordered.splice(FIRST_PAGE, 0, old!);
  };
  const first = () => ordered.slice(0, FIRST_PAGE);
  // Dinner for one should not be two snacks when a real meal is close by.
  if (ctx.company === "alone" && first().filter(snack).length > 1) {
    const slot = first().findIndex((e) => category(e) === "dessert");
    replace(slot, (e) => category(e) === "restaurant" && e.class === "ready" && e.dayPart === "prime" &&
      e.timing!.travel.minutes <= 10 && e.timing!.usefulMinutes >= 60);
  }
  // A second bar game should earn its place against a different local activity.
  // Keep both if nothing nearby has a real plan and room for the whole visit.
  const gameBar = (e: Evaluation) => category(e) === "bar" && e.candidate.kind === "venue" &&
    ["arcade_bar", "bowling_bar", "billiards", "sports_bar"].includes(subtypeOf(e.candidate) ?? "");
  if (first().filter(gameBar).length > 1) {
    const second = first().findIndex((e, i) => gameBar(e) && first().slice(0, i).some(gameBar));
    replace(second, (e) => e.candidate.kind === "venue" && e.class === "ready" &&
      (category(e) === "gallery" || (category(e) === "activity" && candidateInterests(e.candidate).art === 1)) &&
      e.timing!.travel.minutes <= 15 && e.timing!.usefulMinutes >= e.timing!.visit.typicalMinutes &&
      e.timing!.visit.typicalMinutes >= 30);
  }
  // After work, keep a nearby meal among two short stops and a far-away
  // attraction. A quick lunch or explicitly narrowed search is unaffected.
  const hour = localClock(ctx.now, ctx.timezone).hour;
  if (ctx.company === "alone" && hour >= 17 && hour < 21 && ctx.budget !== "free" &&
      first().some(snack) && first().every((e) => category(e) !== "restaurant") &&
      first().filter((e) => (e.timing?.visit.typicalMinutes ?? Infinity) <= 30).length >= 2) {
    const slot = first().findIndex((e) => e.candidate.kind === "venue" && (category(e) === "dessert" || category(e) === "cafe"));
    replace(slot, (e) => e.candidate.kind === "venue" && category(e) === "restaurant" && e.class === "ready" &&
      e.dayPart === "prime" && e.timing!.travel.minutes <= 10 && e.timing!.usefulMinutes >= e.timing!.visit.typicalMinutes);
  }
  if (first().some((e) => e.class === "check_first")) return;
  // One ticket or reservation is worth checking when it is the only
  // uncertainty and there is time for the full visit. Keep every caveat.
  const openAfternoon = !ctx.company && first().some((e) => category(e) === "park") &&
    first().some(game) && !first().some((e) => activity(e) === "culture");
  const slot = first().findIndex((e, i) => i > 0 && (minorInParty(ctx)
    ? e.candidate.kind === "occurrence" && !likes(e) && !(e.candidate.facts.audience?.value as { kids?: boolean })?.kids
    : (!specific(e) || openAfternoon) && e.candidate.kind === "venue" &&
      (category(e) === "restaurant" || snack(e) || (ctx.company === "date" && category(e) === "gallery"))));
  replace(slot, (e) => {
    if (e.class !== "check_first" || e.unresolved.length !== 1 || e.unresolved[0] !== "ADMISSION_UNCONFIRMED" ||
        e.timing!.usefulMinutes < e.timing!.visit.typicalMinutes || e.dayPart !== "prime") return false;
    const site = (e.candidate.facts.website?.value as { value?: unknown })?.value;
    if (typeof site !== "string" || !websiteUrl(site)) return false;
    if (minorInParty(ctx)) return !!family(e) && !!e.candidate.facts.price;
    if (category(e) === "bar") return ctx.company === "date" && subtypeOf(e.candidate) === "cocktail_bar" &&
      !first().some((p) => category(p) === "bar");
    return category(e) === "museum" && !!e.candidate.facts.price && e.timing!.visit.typicalMinutes >= 60;
  });
}

/** An activity and its host can share one venue id. Pick the actual performance
 * when it fits, even if an ordinary visit to the bar scored higher. Retain the
 * host when we can't make a credible plan from the listing. */
function featuredShow(e: Evaluation, ctx: RequestContext): boolean {
  const c = e.candidate;
  if (c.kind !== "occurrence" || !c.occurrence || !e.timing || !e.reasons.includes("EVENT_STARTS_SOON") ||
      !goodFit(e) || viewed(e, ctx) || partyFitDoubt(e) || kidsOnly(e, ctx)) return false;
  // A bar is nightlife, but a lecture in that bar is still a lecture.
  const interests = candidateInterests({ ...c, category: "event_site", facts: c.facts.event_kind ? { event_kind: c.facts.event_kind } : {} });
  if (!(interests.live_music || interests.theatre || interests.comedy || interests.festivals || interests.nightlife ||
        interests.art || interests.sports || interests.games || interests.markets)) return false;
  const url = (c.facts.website?.value as { value?: string })?.value;
  if (!url || !websiteUrl(url) || c.facts.website?.conflict) return false;
  if (e.class === "ready") return true;
  // Small rooms often list a bill without a cover. A linked guide entry
  // can still be worth a call nearby. Never assume admission or a price.
  const linkedGig = ctx.budget === undefined && (interests.live_music === 1 || interests.games === 1) && e.timing.travel.minutes <= 20 &&
    c.facts.website?.evidenceClass === "published" && c.facts.outing_tip?.sources?.includes("local_guide");
  const priced = c.facts.price?.evidenceClass === "published" && !c.facts.price.conflict;
  // With no published end, require slack and either a price or a ticket link.
  const uncertainEnd = !c.occurrence.end && e.unresolved.includes("HOURS_APPROXIMATE");
  if (uncertainEnd && (!e.timing.closesAt || +e.timing.deadline - +e.timing.closesAt < 30 * 60_000 ||
      (!priced && !(linkedGig && e.cta === "book")))) return false;
  return e.unresolved.every((u) => u === "ADMISSION_UNCONFIRMED" || (u === "HOURS_APPROXIMATE" && uncertainEnd) ||
    (u === "ADMISSION_UNKNOWN" && (priced || linkedGig) && !!c.occurrence?.end));
}

/** Give a concrete thing to do the lead over an interchangeable stop. If
 * there's room, pair a performance with something people can do themselves,
 * or two substantially different activities. No new eligibility or labels. */
function featureOutings(ordered: Evaluation[], eligible: Evaluation[], ctx: RequestContext, hostIndex: (show: Evaluation) => number): void {
  if (!ordered.length || ctx.mood === "food" || ctx.mood === "relaxed") return;
  const page = () => ordered.slice(0, FIRST_PAGE);
  const stop = (e: Evaluation) => e.candidate.kind === "venue" &&
    ["food", "dessert", "drink", "browse"].includes(activity(e));
  const hand = (e: Evaluation) => {
    const c = e.candidate;
    if (shortStop(e, ctx) || c.kind !== "venue" || !e.reasons.includes("OUTING_IDEA") || subtypeOf(c) === "casino") return null;
    if (!["activity", "arcade", "bowling"].includes(c.category) &&
        !(c.category === "bar" && ["bowling_bar", "arcade_bar", "billiards"].includes(subtypeOf(c) ?? ""))) return null;
    const interests = candidateInterests(c);
    return interests.art ? "make" : interests.sports === 1 ? "sport" : "play";
  };
  const available = (e: Evaluation) => !likes(e) && !hand(e) &&
    (stop(e) || shortStop(e, ctx) || (e.candidate.kind === "venue" && ["library", "community"].includes(e.candidate.category)));
  // Prefer displacing an anonymous stop over one with a specific local idea.
  const slot = () => {
    let fallback = -1;
    for (let i = Math.min(FIRST_PAGE, ordered.length) - 1; i >= 0; i--) {
      const e = ordered[i]!;
      if (!available(e)) continue;
      if (!e.reasons.includes("OUTING_IDEA")) return i;
      if (fallback < 0) fallback = i;
    }
    // A mood can match every park on the block. Keep the strongest one,
    // but let a different match replace a repeat with no outing of its own.
    if (fallback < 0 && (ctx.mood === "active" || ctx.mood === "culture")) {
      const first = page();
      for (let i = first.length - 1; i > 0; i--) {
        const e = first[i]!;
        if (e.candidate.kind !== "venue" || e.tasteLead || e.reasons.includes("OUTING_IDEA")) continue;
        if (first.slice(0, i).some((p) => p.candidate.category === e.candidate.category)) return i;
      }
    }
    return fallback;
  };
  const swapIn = (e: Evaluation, i: number) => {
    const index = ordered.indexOf(e);
    if (index >= FIRST_PAGE) {
      ordered.splice(index, 1);
      const displaced = ordered.splice(i, 1, e)[0]!;
      ordered.splice(FIRST_PAGE, 0, displaced);
    }
  };
  // A show blocked by its host is absent from ordered. Only substitute for
  // that same host, never bypass a blocked parent or sibling venue.
  if (!page().some((e) => featuredShow(e, ctx))) {
    for (const show of eligible) {
      if (!featuredShow(show, ctx) || (ctx.mood && !likes(show))) continue;
      const host = hostIndex(show);
      if (host < 0 || partyFitDoubt(ordered[host]!) || (ordered[host] !== show && !available(ordered[host]!))) continue;
      // Prefer a dated listing to an unconfirmed generic venue. Keep the
      // existing limit of one Check first card when promoting a show.
      const unverified = page().findIndex((p) => p.class === "check_first" && p.candidate.kind === "venue" &&
        !likes(p) && !p.reasons.includes("OUTING_IDEA") && p.unresolved.includes("HOURS_UNKNOWN"));
      const i = host < FIRST_PAGE ? host : unverified >= 0 ? unverified : slot();
      if (i < 0 || (show.class !== "ready" && page().some((p, j) => i !== j && p.class !== "ready"))) continue;
      ordered[host] = show;
      swapIn(show, i);
      break;
    }
  }
  const kinds = new Set(page().map(hand).filter(Boolean));
  const i = slot();
  if (i >= 0 && kinds.size < 2 && (!kinds.size || ctx.mood === "active" || page().filter(stop).length >= 2)) {
    const checkable = !page().some((p, j) => i !== j && p.class !== "ready");
    const next = ordered.slice(FIRST_PAGE).find((e) => {
      const kind = hand(e);
      if (!kind || kinds.has(kind) || (ctx.mood && !likes(e)) || !goodFit(e) || partyFitDoubt(e) || viewed(e, ctx) || !e.timing ||
          e.timing.usefulMinutes < e.timing.visit.typicalMinutes || e.timing.travel.minutes > 25) return false;
      if (e.class === "ready") return true;
      const url = (e.candidate.facts.website?.value as { value?: string })?.value;
      return checkable && e.timing.usefulMinutes >= e.timing.visit.typicalMinutes + 15 && e.unresolved.length === 1 && e.unresolved[0] === "ADMISSION_UNCONFIRMED" &&
        !!url && !!websiteUrl(url) && !e.candidate.facts.website?.conflict;
    });
    if (next) swapIn(next, i);
  }
  // A second long drive for the same game can yield to one nearby activity
  // with a number to call about entry. Keep the original Check first warning.
  const first = page();
  const last = first[FIRST_PAGE - 1];
  if (!ctx.mood && last && !likes(last) && last.timing && last.timing.travel.minutes > 30 &&
      first.every(p => p.class === "ready") && recreationKind(last.candidate) &&
      first.slice(0, -1).some(p => recreationKind(p.candidate) === recreationKind(last.candidate))) {
    const other = ordered.slice(FIRST_PAGE).find(e => {
      const kind = recreationKind(e.candidate);
      return kind && !first.some(p => recreationKind(p.candidate) === kind) &&
        e.class === "check_first" && e.unresolved.length === 1 && e.unresolved[0] === "ADMISSION_UNKNOWN" &&
        !viewed(e, ctx) && !partyFitDoubt(e) && goodFit(e) && e.timing && e.timing.travel.minutes <= 25 &&
        e.timing.usefulMinutes >= e.timing.visit.typicalMinutes + 15 && fullRecreation(e.candidate, e.timing, e.reasons) &&
        e.candidate.facts.phone && !e.candidate.facts.phone.conflict;
    });
    if (other) swapIn(other, FIRST_PAGE - 1);
  }
  // When all of the Ready cards have been seen, lead a refresh with a
  // fresh, time-sensitive show we already selected, preserving Check first.
  if (viewed(ordered[0]!, ctx) && !page().some((p) => p.class === "ready" && !viewed(p, ctx))) {
    const fresh = page().findIndex((p) => featuredShow(p, ctx) && (!ctx.mood || likes(p)));
    if (fresh > 0) {
      ordered.unshift(ordered.splice(fresh, 1)[0]!);
      return;
    }
  }
  const lead = ordered[0]!;
  // With a firm return, a walk-in with no room to queue is a risky lead.
  // Keep the card and its warning, but favor a full activity with a buffer.
  const tight = (e: Evaluation) => ctx.backBy && hand(e) && e.timing &&
    e.timing.usefulMinutes <= e.timing.visit.typicalMinutes;
  if (!likes(lead) && (available(lead) || lead.class !== "ready" || tight(lead))) {
    const options = page().filter((e) => e.class === "ready" && !viewed(e, ctx) && goodFit(e) &&
      !partyFitDoubt(e) && (!ctx.mood || likes(e)) && (hand(e) || featuredShow(e, ctx)));
    const best = options[0];
    const pick = best && tight(best) ? options.find((e) => e.timing &&
      e.timing.usefulMinutes >= e.timing.visit.typicalMinutes + 15) ?? best : best;
    if (pick && pick !== lead) ordered.unshift(ordered.splice(ordered.indexOf(pick), 1)[0]!);
    else if (lead.class !== "ready" && (featuredShow(lead, ctx) || hand(lead)) && page().some((p) => p.class === "ready")) {
      ordered.splice(page().length - 1, 0, ordered.shift()!);
    }
  }
}

/**
 * Two places of one name this near are one place to whoever reads the list: OSM's point for a park
 * and its outline, two points for one shop, Overture's copy of a place OSM has under another
 * category, two branches of a chain across the street. The list shows it once. Grounds spread
 * wider: a preserve's parts, or its entrance and the middle of its outline, are a few hundred
 * metres apart (Marshlands Conservancy, Rockefeller State Park Preserve).
 */
export const SAME_PLACE_M = 150;
export const SAME_GROUNDS_M = 1000;
const GROUNDS: ReadonlySet<string> = new Set(["park", "garden", "waterfront", "attraction"]);
const sameWithin = (e: Evaluation) => (GROUNDS.has(e.candidate.category) ? SAME_GROUNDS_M : SAME_PLACE_M);

// A park outline and a garden pin may have different names. Match only
// specific suffixes on nearby parks and gardens. Keep the normal name key
// for exact matches across categories and across a larger property.
function parkKey(c: Candidate, name = matchKey(c.name)): string {
  if (c.kind !== "venue" || (c.category !== "park" && c.category !== "garden")) return "";
  const key = name.replace(/ park and gardens$/, " gardens").replace(/ county park$/, " park").replace(/ community garden$/, " garden");
  return /\S (?:park|gardens?)$/.test(key) ? key : "";
}

/** Only match directly to a record in the request, never through a chain of nearby pins. */
export function includeParkAliases(candidates: Candidate[], ids: string[]): string[] {
  const result = new Set(ids);
  const parks = candidates.filter((c) => c.kind === "venue" && (c.category === "park" || c.category === "garden"));
  const selected = parks.filter((c) => result.has(c.id)).map((c) => ({ point: c.point, key: parkKey(c) }));
  if (!selected.length) return ids;
  for (const c of parks) {
    const key = parkKey(c);
    if (key && selected.some((p) => p.key === key && haversineMetres(p.point, c.point) <= SAME_PLACE_M)) result.add(c.id);
  }
  return [...result];
}

// Do not pad a broad search with an unverified library late at night or a
// lookout after sunset. A direct category search still shows the warning.
// Published hours and scheduled events stand on their own.
function unverifiedOffHours(e: Evaluation): boolean {
  if (e.candidate.kind !== "venue" || !e.timing) return false;
  const nightAccess = e.unresolved.includes("NIGHT_ACCESS_UNCONFIRMED");
  if (!nightAccess && !e.unresolved.includes("HOURS_UNKNOWN")) return false;
  // It can be worth checking an indoor stop around the corner on foot.
  // Avoid a speculative trip unless comparable nearby places support it.
  const aroundCorner = e.timing.travel.mode === "walk" && e.timing.travel.minutes <= 5;
  // For a 24/7 pin, a nearby walker can check the entrance. Do not send
  // someone across town on the strength of that tag alone.
  if (nightAccess) return !aroundCorner;
  if (e.dayPart === "off" && !e.likelyOpen && !aroundCorner) return true;
  const at = e.timing.arrival;
  const { website, phone } = e.candidate.facts;
  const longTrip = e.timing.travel.minutes >= 20;
  const link = (website?.value as { value?: unknown })?.value;
  const noContact = !phone && !(typeof link === "string" && websiteUrl(link));
  if (!isOutdoor(e.candidate) && !(longTrip && noContact && !e.likelyOpen)) return false;
  const sun = daylightOn(e.candidate, at);
  return !!sun && (at < sun.rise || at >= sun.set);
}

// Match the intended audience independently of admission. A younger sibling
// could still enjoy a kids’ program unless everyone is older than its range.
function outsideAudience(e: Evaluation, ctx: RequestContext): boolean {
  if (e.candidate.kind !== "occurrence") return false;
  const audience = e.candidate.facts.audience;
  if (audience?.evidenceClass !== "published" || audience.conflict) return false;
  const { adults, teensAndAdults, maxAge, childProgram } = audience.value as {
    adults?: boolean; teensAndAdults?: boolean; maxAge?: number; childProgram?: { supervisionUnder?: number };
  };
  if (adults === true) return minorInParty(ctx);
  if (teensAndAdults === true) {
    const youngest = partyYoungest(ctx);
    return youngest === "minor" || (youngest !== undefined && youngest < 13);
  }
  // A family-friendly label alone doesn't require a child participant.
  if (childProgram && !minorInParty(ctx)) return true;
  if (ctx.youngestAge === undefined) return false;
  if (ctx.company === "alone" && childProgram?.supervisionUnder !== undefined && ctx.youngestAge < childProgram.supervisionUnder) return true;
  return maxAge !== undefined && ctx.youngestAge > maxAge;
}

/** Display order for all pages. Pages ("More options") are slices of this. */
export function orderForDisplay(all: Evaluation[], ctx: RequestContext): Evaluation[] {
  const narrowed = Boolean(ctx.categories?.length || ctx.cuisines?.length || ctx.diets?.length);
  const broad = !narrowed && !ctx.eventsOnly && ctx.visitStyle !== "takeout" && !ctx.features?.length;
  const cultureMoodOnly = broad && ctx.mood === "culture" && !ctx.taste?.size;
  const cinemaOnly = !!ctx.categories?.length && ctx.categories.every((category) => category === "cinema");
  // Keep R-rated films out of general suggestions for young children. A cinema search
  // keeps the guardian warning so the family can decide on a specific screening.
  const filterRestrictedFilms = !cinemaOnly && ctx.youngestAge !== undefined && ctx.youngestAge < 13;
  // Age warnings wait for the last pass, when we know whether the other record is shown.
  const eligible = all.filter((e) => e.class !== "ineligible" &&
    (!filterRestrictedFilms || !e.unresolved.includes("FILM_GUARDIAN_REQUIRED")) &&
    (narrowed || hasAgeDoubt(e) || !unverifiedOffHours(e))).sort(compareEvaluations);
  const ordered: Evaluation[] = [];
  const taken = new Set<Evaluation>();
  const usedVenues = new Set<string>();
  const usedActivities = new Set<string>();
  // Where each name already shown is (places, not events: an event's title is not a place's name).
  const shownNames = new Map<string, { entry: Evaluation; within: number }[]>();
  const nameKeys = new Map<Evaluation, { key: string; within: number }[]>();
  const keysOf = (e: Evaluation) => {
    const known = nameKeys.get(e);
    if (known) return known;
    // Guide events have their own site id even when held at a listed venue.
    const c = e.candidate;
    const name = c.kind === "venue" ? c.name : c.category === "event_site" ? c.venueName : undefined;
    const key = name ? matchKey(name) : "";
    const keys = key ? [{ key, within: sameWithin(e) }] : [];
    const park = parkKey(e.candidate, key);
    if (park) keys.push({ key: "park:" + park, within: SAME_PLACE_M });
    nameKeys.set(e, keys);
    return keys;
  };
  // A record that warns the party of an age limit is never held back behind one of its name that does
  // not: the warning is what this party most needs to see (a brewpub OSM files as a bar and Overture as a restaurant).
  const shownAlready = (e: Evaluation, requireWarning = hasAgeDoubt(e)) => {
    return keysOf(e).some(({ key, within }) => shownNames.get(key)?.some((p) => {
      if (requireWarning && !hasAgeDoubt(p.entry)) return false;
      // A performance has a specific pin even on sprawling grounds.
      const bothVenues = p.entry.candidate.kind === "venue" && e.candidate.kind === "venue";
      const radius = bothVenues ? Math.max(p.within, within) : SAME_PLACE_M;
      return haversineMetres(p.entry.candidate.point, e.candidate.point) <= radius;
    }));
  };
  // A museum café is not a destination while the museum itself qualifies: hold children back when their parent is eligible.
  const eligibleVenueIds = new Set(eligible.map((e) => e.candidate.venueId));

  const kindCache = new Map<Evaluation, Set<string>>();
  const kinds = (e: Evaluation) => {
    let k = kindCache.get(e);
    if (!k) kindCache.set(e, (k = kindsOf(e)));
    return k;
  };
  // A single save (+0.1) can nudge the order without turning All into food only.
  const strongLike = (e: Evaluation) => (e.scores.taste ?? 0.5) >= 0.5 + TASTE.reasonFrom / 2;
  const likedIn = new Set(eligible.filter((e) => !viewed(e, ctx) && strongLike(e) && !hasAgeDoubt(e) && !kidsOnly(e, ctx)).map(standing));
  const admissible = (e: Evaluation, pass: Pass): boolean => {
    if ((pass.cls !== "any" && standing(e) !== pass.cls) || taken.has(e)) return false;
    if (pass.cls !== "any" && ordered.length < FIRST_PAGE &&
        (longTripToUnpricedKidsDropIn(e) || longTripToUnconfirmedShortActivity(e, ctx))) return false;
    // A doubt the party may go in at all (a bar with a child along) waits for the last pass: no
    // variety, no class pass, no demotion of the rest puts it before what they can surely do.
    if (pass.cls !== "any" && hasAgeDoubt(e)) return false;
    // A film advisory is not an entry restriction, so retain it for explicit searches and paging.
    // Let age-suitable choices fill their normal class first even when the rated film matches taste.
    if (pass.cls !== "any" && filmRatingDoubt(e)) return false;
    // A sparse page still shouldn't send a family to a timed event that will likely turn them away.
    // Keep the estimate available for checking on later pages and when inspecting a saved event.
    // Once a record of its name is listed (the host it is held in), the warning is what the party
    // most needs to see: never hold it back behind one that does not carry it.
    if (ordered.length < FIRST_PAGE && e.candidate.kind === "occurrence" && e.unresolved.includes("AGE_LIMIT_LIKELY") && !shownAlready(e, false)) return false;
    // A sparse broad search shouldn't send children to nightlife on a guess.
    // Keep a displayed twin's warning, explicit searches and published all-ages visits.
    if (!narrowed && ordered.length < FIRST_PAGE && e.candidate.kind === "venue" &&
        hasAgeDoubt(e) && minorInParty(ctx) && e.timing &&
        (e.candidate.category === "bar" || e.candidate.category === "nightclub" || subtypeOf(e.candidate) === "casino") &&
        isLateNightHour(localClock(e.timing.arrival, e.candidate.timezone).hour) && !shownAlready(e, false)) return false;
    const parent = e.candidate.parentVenueId;
    if (usedVenues.has(e.candidate.venueId) || shownAlready(e)) return false;
    // Preserve the warning for a displayed twin without recommending an unverified stop on its own.
    if (!narrowed && hasAgeDoubt(e) && unverifiedOffHours(e) && !shownAlready(e, false)) return false;
    if (parent && (usedVenues.has(parent) || (!pass.releaseChildren && eligibleVenueIds.has(parent)))) return false;
    // Three adjacent lawns, riverfront segments or sidewalk-art pins are not three outing ideas.
    // Apply this only while composing a broad first page. Once three distinct choices exist, the
    // skipped records remain eligible for later pages; a narrowed search is never clustered.
    if (broad && ordered.length < FIRST_PAGE && shortOutdoorStop(e) && ordered.some((shown) =>
      shortOutdoorStop(shown) && haversineMetres(shown.candidate.point, e.candidate.point) <= SHORT_OUTDOOR_CLUSTER_M)) return false;
    if ((pass.freshOnly || pass.diverse) && (!goodFit(e) || kidsOnly(e, ctx))) return false;
    if (pass.freshOnly && viewed(e, ctx)) return false;
    if (pass.diverse && (incidental(e, ctx) || usedActivities.has(varietyKey(e)))) return false;
    if (pass.diverse && likedIn.has(standing(e)) && !strongLike(e)) return false;
    return true;
  };
  const take = (e: Evaluation) => {
    ordered.push(e);
    taken.add(e);
    usedVenues.add(e.candidate.venueId);
    if (e.candidate.parentVenueId) usedVenues.add(e.candidate.parentVenueId);
    usedActivities.add(varietyKey(e));
    for (const { key, within } of keysOf(e)) {
      shownNames.set(key, [...(shownNames.get(key) ?? []), { entry: e, within }]);
    }
  };

  for (const pass of selectionPasses(!!ctx.seenIds?.length)) {
    if (narrowed && pass.diverse) continue;
    // One of each activity, best first; and the leftovers, in merit order.
    if (pass.diverse || pass.cls === "any") {
      for (const e of eligible) if (admissible(e, pass)) take(e);
      continue;
    }
    // Filling within a class: the best place once a repeat of the last few shown is paid for.
    // Within a class `eligible` is in merit order and the penalty is never negative, so the scan
    // stops at the first place whose merit alone can't beat the best found.
    // Every place a page can show (MAX_OFFSET + a page) is ordered this way; the rest follow in merit order.
    while (ordered.length < MAX_OFFSET + 3) {
      const recent = ordered.slice(-VARIETY.window);
      // Let the first street-art stop carry the culture bonus. A second one
      // can still win on its own merits, or fill an otherwise sparse page.
      const artShown = cultureMoodOnly && ordered.length < FIRST_PAGE && recent.some((r) => isStreetArt(r.candidate));
      for (const r of recent) kinds(r);
      let best: Evaluation | null = null;
      let bestScore = Number.NEGATIVE_INFINITY;
      for (const e of eligible) {
        if (standing(e) !== pass.cls) continue;
        const m = merit(e);
        if (m <= bestScore) break;
        if (!admissible(e, pass)) continue;
        const repeatedArtBonus = artShown && isStreetArt(e.candidate)
          ? Math.max(0, (e.scores.taste ?? 0.5) - 0.5) * TASTE.merit.taste : 0;
        const score = m - repeatPenalty(e, kinds(e), recent, kindCache) - repeatedArtBonus;
        if (score > bestScore) {
          best = e;
          bestScore = score;
        }
      }
      if (!best) break;
      take(best);
    }
    for (const e of eligible) if (admissible(e, pass)) take(e);
  }
  keepLovedOnFirstPage(ordered, ctx, broad);
  if (broad) {
    keepActivityOnFirstPage(ordered, ctx);
    featureCafeBreak(ordered, ctx);
    roundOutPage(ordered, ctx);
    preferPricedOrder(ordered, ctx);
    featureOutings(ordered, eligible, ctx, (show) => {
      const host = ordered.findIndex((e) => e.candidate.venueId === show.candidate.venueId);
      if (host >= 0 || show.candidate.parentVenueId || usedVenues.has(show.candidate.venueId)) return host;
      // Only a single nearby host can stand in for a separately pinned event.
      // Never displace another performance or guess between two branches.
      const key = keysOf(show)[0]?.key;
      if (!key) return -1;
      const nearby = shownNames.get(key)?.filter(({ entry }) =>
        haversineMetres(entry.candidate.point, show.candidate.point) <= SAME_PLACE_M);
      return nearby?.length === 1 && nearby[0]!.entry.candidate.kind === "venue" ? ordered.indexOf(nearby[0]!.entry) : -1;
    });
  }
  // Preserve the first page, but give people a way to leave now. For venues,
  // tolerate a short wait and don't replace a personal match with a generic
  // stop. Keep the existing immediate-departure rule for timed events.
  const lead = ordered[0];
  if (lead?.timing && lead.timing.departAt > ctx.now) {
    const event = lead.candidate.kind === "occurrence";
    const longWait = +lead.timing.departAt - +ctx.now >= 20 * 60_000;
    if (event || longWait) {
      const ready = ordered.slice(0, FIRST_PAGE).findIndex(e =>
        e.class === "ready" && standing(e) === "ready" && !!e.timing && +e.timing.departAt === +ctx.now &&
        (event || (goodFit(e) && !viewed(e, ctx) && !kidsOnly(e, ctx) && (!lead.tasteLead || e.tasteLead === lead.tasteLead))));
      if (ready > 0) ordered.unshift(...ordered.splice(ready, 1));
    }
  }
  if (broad) keepOutdoorClustersOffFirstPage(ordered);
  return ordered;
}

/**
 * Deepest page start served ("More options" 100 times). The engine owns this limit: it clamps the
 * requested offset to it and never offers a next page beyond it, so a caller that clamps to the same
 * constant can never be sent back to a page it has already shown.
 */
export const MAX_OFFSET = 300;

export function selectShortlist(all: Evaluation[], ctx: RequestContext, opts: { size?: number; offset?: number; maxOffset?: number } = {}): Shortlist {
  const size = opts.size ?? 3;
  const maxOffset = opts.maxOffset ?? MAX_OFFSET;
  const offset = Math.min(Math.max(0, Math.floor(opts.offset ?? 0)), maxOffset);
  const relevant = all.filter((e) => !outsideAudience(e, ctx));
  const ordered = orderForDisplay(relevant, ctx);
  const items = ordered.slice(offset, offset + size);
  const fewer = items.length < size && offset === 0;
  const next = offset + items.length;
  const hasMore = items.length > 0 && ordered.length > next && next <= maxOffset;
  return {
    items,
    all,
    ordered: ordered.slice(0, maxOffset + size),
    offset,
    hasMore,
    nextOffset: hasMore ? next : null,
    fewerThanThree: fewer,
    relaxations: fewer ? relaxations(relevant, ctx) : [],
    engineVersion: ENGINE_VERSION,
    weightsVersion: WEIGHTS_VERSION,
  };
}

/** Must-haves in a relaxation's words: "without outdoor seating or Wi-Fi". */
const FEATURE_WORDS: Readonly<Record<string, string>> = { outdoor_seating: "outdoor seating", wifi: "Wi-Fi" };

/** Which single change would admit the most currently-ineligible candidates? Offer that, specifically. */
export function relaxations(all: Evaluation[], ctx: RequestContext): Relaxation[] {
  const counts = new Map<string, number>();
  for (const e of all) {
    if (e.class !== "ineligible" || !e.excludedBy) continue;
    counts.set(e.excludedBy, (counts.get(e.excludedBy) ?? 0) + 1);
  }
  const out: Relaxation[] = [];
  const add = (exclusion: string | string[], code: string, text: string) => {
    const admits = [exclusion].flat().reduce((n, x) => n + (counts.get(x) ?? 0), 0);
    if (admits > 0) out.push({ code, text, admits });
  };
  add("TOO_FAR", "longer_travel", ctx.mode === "walk" ? "allow a longer walk" : ctx.mode === "drive" ? "allow a longer drive" : "allow a longer trip");
  add("NOT_ENOUGH_TIME", "more_time", "give it more time");
  add(["CLOSED_ON_ARRIVAL", "KITCHEN_CLOSED"], "different_time", "try a different time");
  add("OVER_BUDGET", "higher_budget", "raise the budget");
  add("NOT_FREE", "include_paid", "include paid options");
  // A cuisine or diet search without categories asked for food: widening means any cuisine, not other kinds of place.
  if (ctx.categories?.length || !(ctx.cuisines?.length || ctx.diets?.length)) add("NOT_REQUESTED", "more_categories", "widen the categories");
  add("OTHER_CUISINE", "any_cuisine", "try any cuisine");
  // A must-have the user can live without; a diet is a need, and is never offered.
  const optional = (ctx.features ?? []).map((f) => ownValue(FEATURE_WORDS, f)).filter((w): w is string => Boolean(w));
  if (optional.length) add("FEATURE_NOT_KNOWN", "without_features", `without ${optional.join(" or ")}`);
  add("TAKEOUT_ONLY", "takeout", "get food to go");
  add("NO_TAKEOUT", "dine_in", "sit down to eat");
  add("EVENT_ENDS_AFTER_DEADLINE", "stay_later", "stay out later");
  // Accessibility, diets and dismissals are never offered as relaxations.
  return out.slice(0, 3);
}
