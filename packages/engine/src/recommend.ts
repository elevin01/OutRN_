import { estimateTravel } from "@outrn/core";
import { maxTravelFor } from "./destination.js";
import { markDetours } from "./detour.js";
import type { Candidate, CategoryPolicy, Evaluation, RequestContext, Shortlist } from "./types.js";
import { deadlineOf, evaluateFeasibility } from "./feasibility.js";
import { readWeather, WEATHER_LIMITS } from "./forecast.js";
import { markLikelyOpen, openShares } from "./likely.js";
import { ageDoubtIn, scoreCandidate } from "./score.js";
import { tasteWeights } from "./taste.js";
import { selectShortlist } from "./select.js";

/**
 * Pure orchestration: candidates in, shortlist out. No I/O, so the correctness suite runs on
 * fixtures and the backtest can replay thousands of contexts in-process.
 */

function walkingWeather(ctx: RequestContext): boolean {
  const { rainy, cold, hot } = readWeather(ctx.weather);
  return !rainy && !cold && !hot && !(ctx.weather && ctx.weather.temperatureF >= WEATHER_LIMITS.hotF);
}

export function evaluateAll(candidates: Candidate[], ctx: RequestContext, policies: Map<string, CategoryPolicy>): Evaluation[] {
  const fallback: CategoryPolicy = { category: "other", minUsefulMinutes: 45, admissionBufferMinutes: 5, kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "browse" };
  const weights = tasteWeights(ctx);
  const compareWalk = ctx.mode === "drive" && !ctx.requireWheelchair && walkingWeather(ctx);
  // Events only: places are not candidates at all, so nothing about them is weighed or logged.
  const pool = ctx.eventsOnly ? candidates.filter((c) => c.kind === "occurrence") : candidates;
  const evals: Evaluation[] = pool.map((c) => {
    const policy = policies.get(c.category) ?? fallback;
    const f = evaluateFeasibility(c, ctx, policy);
    // A nudge is not asked for, and shows no caveat it can be read by: it never offers an event that
    // may turn someone in the party away (a wine tasting to a family), which a search would only mark Check first.
    const ageDoubt = ctx.eventsOnly === true && ageDoubtIn(f.unresolved);
    if (f.class === "ineligible" || !f.timing || ageDoubt) {
      return { candidate: c, class: "ineligible", excludedBy: f.excludedBy ?? "AGE_RESTRICTED", reasons: f.reasons, unresolved: f.unresolved, timing: f.timing, scores: { evidence: 0, fit: 0, appeal: 0, novelty: 0 }, cta: null, price: f.price };
    }
    // Propagate the same per-person quote to card text, the API and saved snapshots.
    if (f.visitPrice) c = { ...c, facts: { ...c.facts, price: f.visitPrice } };
    const { scores, extraReasons, dayPart, tasteLead } = scoreCandidate(c, ctx, f, policy, maxTravelFor(c, ctx), weights);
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
  const shown = new Set(ctx.seenIds);
  for (const e of result.items) shown.add(e.candidate.venueId);
  const admits = onFoot.items.filter(({ candidate, class: status, dayPart }) =>
    status === "ready" && dayPart !== "off" && !shown.has(candidate.id) && !shown.has(candidate.venueId),
  ).length;
  if (admits) result.relaxations = [{ code: "walk_instead", text: "try walking", admits }, ...result.relaxations].slice(0, 3);
  return result;
}
