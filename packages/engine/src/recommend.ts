import { CUISINE_CATEGORIES, estimateTravel, type IdeaBudget } from "@outrn/core";
import { identifiesVenue } from "@outrn/facts";
import { maxTravelFor } from "./destination.js";
import { markDetours } from "./detour.js";
import type { Candidate, CategoryPolicy, Evaluation, RequestContext, Shortlist } from "./types.js";
import { deadlineOf, evaluateFeasibility } from "./feasibility.js";
import { readWeather, WEATHER_LIMITS } from "./forecast.js";
import { markLikelyOpen, openShares } from "./likely.js";
import { ageDoubtIn, scoreCandidate } from "./score.js";
import { sessionForVisit } from "./visit.js";
import { tasteWeights } from "./taste.js";
import { includeParkAliases, selectShortlist } from "./select.js";

/**
 * Pure orchestration: candidates in, shortlist out. No I/O, so the correctness suite runs on
 * fixtures and the backtest can replay thousands of contexts in-process.
 */

function walkingWeather(ctx: RequestContext): boolean {
  const { rainy, cold, hot } = readWeather(ctx.weather);
  return !rainy && !cold && !hot && !(ctx.weather && ctx.weather.temperatureF >= WEATHER_LIMITS.hotF);
}

/** Choose the idea before its duration, ranking bonus or copy can affect this search.
 * A menu item does not set the venue's minimum spend. Keep its price evidence intact. */
function ideaForRequest(c: Candidate, { budget, diets }: RequestContext): Candidate {
  const tip = c.facts.outing_tip;
  if (!tip || c.kind !== "venue") return c;
  // A venue may offer vegetarian options without the featured dish being one.
  if (diets?.length && CUISINE_CATEGORIES.has(c.category)) {
    const { outing_tip: _tip, ...facts } = c.facts;
    return { ...c, facts };
  }
  if (budget === undefined) return c;
  const idea = tip.value as { budget?: IdeaBudget; weekdays?: number[]; typical?: number; suggestedMinimum?: number };
  const cap = budget === "free" ? 0 : budget;
  if (!idea.budget || idea.budget.perPerson <= cap) return c;
  const facts = { ...c.facts };
  // Alternatives are listed in editorial preference order.
  const alt = idea.budget.alternatives?.find((option) => option.perPerson <= cap);
  if (alt) {
    // Same visit, different activity. Do not retain a tailored order or session
    // from the more expensive plan. The original candidate may be reused.
    const { weekdays, typical, suggestedMinimum } = idea;
    facts.outing_tip = { ...tip, value: {
      text: alt.text, solo: alt.solo, weekdays, typical, suggestedMinimum,
      ...(alt.perPerson > 0 && { budget: { perPerson: alt.perPerson } }),
    } };
  } else delete facts.outing_tip;
  return { ...c, facts };
}

export function evaluateAll(candidates: Candidate[], ctx: RequestContext, policies: Map<string, CategoryPolicy>): Evaluation[] {
  const fallback: CategoryPolicy = { category: "other", minUsefulMinutes: 45, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "browse" };
  const weights = tasteWeights(ctx);
  const compareWalk = ctx.mode === "drive" && !ctx.requireWheelchair && walkingWeather(ctx);
  // Events only: places are not candidates at all, so nothing about them is weighed or logged.
  const pool = ctx.eventsOnly ? candidates.filter((c) => c.kind === "occurrence") : candidates;
  const evals: Evaluation[] = pool.map((candidate) => {
    let c = ideaForRequest(candidate, ctx);
    const policy = policies.get(c.category) ?? fallback;
    let f = evaluateFeasibility(c, ctx, policy);
    // A separate listing can still support a visit. Require its own identity
    // and hours, then recheck everything without relying on expired tips,
    // prices or links. Persistent admission restrictions remain in force.
    if (f.expiredGuideAt) {
      const until = f.expiredGuideAt;
      // Queue and crowd reports have their own arrival-time checks. A lapsed
      // age limit is no evidence the rule was lifted (ingestGuide keeps the
      // entry rules for the same reason), so it stays for the whole visit.
      const keep = Object.entries(c.facts).flatMap(([key, v]) =>
        !v.sources?.includes("local_guide") || !v.validUntil || v.validUntil > until ? [[key, v] as const]
          : key === "age_limit" ? [[key, { ...v, validUntil: null }] as const] : []);
      const facts: Candidate["facts"] = Object.fromEntries(keep);
      const hours = facts.opening_hours;
      if (hours && hours.evidenceClass === "published") {
        const alternative = { ...c, facts };
        const retry = evaluateFeasibility(alternative, ctx, policy);
        const finish = retry.timing?.latestFinish;
        if (finish && (!hours.validUntil || hours.validUntil >= finish) && keep.some(([key, v]) =>
          (!v.validUntil || v.validUntil >= finish) && identifiesVenue(key, v.evidenceClass, v.sources ?? null, v.value))) {
          c = alternative;
          f = retry;
        }
      }
    }
    // A nudge is not asked for, and shows no caveat it can be read by: it never offers an event that
    // may turn someone in the party away (a wine tasting to a family), which a search would only mark Check first.
    const ageDoubt = ctx.eventsOnly === true && ageDoubtIn(f.unresolved);
    if (f.class === "ineligible" || !f.timing || ageDoubt) {
      return { candidate: c, class: "ineligible", excludedBy: f.excludedBy ?? "AGE_RESTRICTED", reasons: f.reasons, unresolved: f.unresolved, timing: f.timing, scores: { evidence: 0, fit: 0, appeal: 0, novelty: 0 }, cta: null, price: f.price };
    }
    // Propagate the same per-person quote to card text, the API and saved snapshots.
    if (f.visitPrice) c = { ...c, facts: { ...c.facts, price: f.visitPrice } };
    const { scores, extraReasons, dayPart, tasteLead } = scoreCandidate(c, ctx, f, policy, maxTravelFor(c, ctx), weights);
    // Expire the advertised plan, not just admission to the building. Keep any earlier
    // venue cutoff, and include parking and entry time in the departure deadline.
    if (extraReasons.includes("OUTING_IDEA")) {
      const session = sessionForVisit(c, f.timing, ctx.timezone, ctx.budget);
      if (session) {
        const t = f.timing;
        const expires = +session.arriveBy + 1;
        if (!t.arrivalExpiresAt || expires < +t.arrivalExpiresAt) t.arrivalExpiresAt = new Date(expires);
        const leave = expires - (+t.arrival - +t.departAt);
        if (!t.departureExpiresAt || leave < +t.departureExpiresAt) t.departureExpiresAt = new Date(leave);
      }
    }
    // A station café may be across the platform. Preserve the requested
    // drive and its parking budget. Offer a walking estimate only when the
    // same visit passes every gate on foot, including the trip back.
    let walkMinutes: number | undefined;
    if (compareWalk && f.class === "ready" && extraReasons.includes("OUTING_IDEA") &&
        f.timing.departAt.getTime() === ctx.now.getTime() && !f.visitPrice) {
      const minutes = estimateTravel(ctx.origin, c.point, "walk").minutes;
      if (minutes > 0 && minutes <= 12 && minutes + (ctx.budget === "free" ? 0 : 3) <= f.timing.travel.minutes) {
        const walk = evaluateFeasibility(c, { ...ctx, mode: "walk" }, policy);
        if (walk.class === "ready" && walk.timing && walk.timing.departAt.getTime() === ctx.now.getTime() &&
            walk.timing.usefulMinutes >= f.timing.usefulMinutes) walkMinutes = minutes;
      }
    }
    return { ...(walkMinutes && { walkMinutes }), candidate: c, class: f.class, excludedBy: null, reasons: [...f.reasons, ...extraReasons], unresolved: f.unresolved, timing: f.timing, scores, cta: f.cta, price: f.price, dayPart, tasteLead };
  });
  markLikelyOpen(evals, openShares(candidates, policies, fallback.minUsefulMinutes));
  markDetours(evals, ctx);
  return evals;
}

export function recommend(candidates: Candidate[], ctx: RequestContext, policies: Map<string, CategoryPolicy>, opts: { size?: number; offset?: number; maxOffset?: number } = {}): Shortlist {
  // Keep aliases local to this search. The caller's card history stays unchanged.
  if (!ctx.eventsOnly && (ctx.dismissedIds?.length || ctx.seenIds?.length)) {
    ctx = {
      ...ctx,
      ...(ctx.dismissedIds?.length && { dismissedIds: includeParkAliases(candidates, ctx.dismissedIds) }),
      ...(ctx.seenIds?.length && { seenIds: includeParkAliases(candidates, ctx.seenIds) }),
    };
  }
  const all = evaluateAll(candidates, ctx, policies);
  const result = selectShortlist(all, ctx, opts);
  if (!result.fewerThanThree || ctx.mode !== "drive" || ctx.requireWheelchair || !candidates.length) return result;

  // Parking can cost more time than the walk. Only suggest a switch after checking
  // what the first walking page would actually show under the same constraints.
  const end = Math.min(deadlineOf(ctx).getTime(), ctx.backBy?.getTime() ?? Infinity);
  const remaining = end - ctx.now.getTime();
  if (remaining <= 0 || remaining > 90 * 60_000) return result;
  if (!walkingWeather(ctx)) return result;

  const walking: RequestContext = { ...ctx, mode: "walk" };
  const onFoot = selectShortlist(evaluateAll(candidates, walking, policies), walking, opts);
  const shown = includeParkAliases(candidates, result.items.map((e) => e.candidate.venueId));
  const alreadyShown = new Set([...shown, ...(ctx.seenIds ?? [])]);
  const admits = onFoot.items.filter(({ candidate, class: status, dayPart }) =>
    status === "ready" && dayPart !== "off" && !alreadyShown.has(candidate.id) && !alreadyShown.has(candidate.venueId),
  ).length;
  if (admits) result.relaxations = [{ code: "walk_instead", text: "try walking", admits }, ...result.relaxations].slice(0, 3);
  return result;
}
