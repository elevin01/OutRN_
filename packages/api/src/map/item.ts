import type { Aerial, Photo, RecommendationItem } from "@outrn/contracts";
import { CUISINE_CATEGORIES, DEFAULT_PARKING_BUFFER_MINUTES } from "@outrn/core";
import { candidateInterests, caveatNotes, cuisinesOf, dietLevelsOf, dietsFromNameOnly, explain, fmtTime, hasFeature, PARKING_SOURCE, planSteps, reasonNotes, type Evaluation, type RequestContext } from "@outrn/engine";
import { evaluateHours, isHoursValue } from "@outrn/facts";
import { labelOf } from "../config.js";
import { ageLimitFrom, cuisineOptions, dietOptions, directionsUrl, featureOptions, linksFrom, parkingFrom, priceOf, subtypeFrom, textFrom, websiteUrl } from "./values.js";

/** Reasons that must stay on the card: a park's hours are inferred, so its times are estimates. */
const REQUIRED_REASONS: ReadonlySet<string> = new Set(["DAWN_TO_DUSK"]);

const VISIT_LABEL: Record<string, string> = { dine_in: "Sit-down meal", counter: "Counter service", takeout: "Takeout", visit: "Visit", event: "Event", walk: "A walk" };

function departureAction(e: Evaluation, now: Date, action: string): string {
  const { candidate: c, timing: t } = e;
  if (action !== "Go now" || !t) return action;
  if (t.departAt > now) return "Leave later";
  // Entry time is part of the plan, but it doesn't make the journey longer.
  // Someone following the directions immediately could reach a locked door.
  const door = new Date(+t.departAt + t.travel.minutes * 60_000);
  const hours = c.facts.opening_hours;
  if (c.kind !== "venue" || door >= t.arrival || hours?.evidenceClass !== "published" ||
      hours.conflict || !isHoursValue(hours.value)) return action;
  const schedule = evaluateHours(hours.value, door, c.timezone, c.point);
  const opens = schedule.interval?.open;
  if (schedule.openNow === false && !schedule.approximate && !schedule.openUnconfirmed &&
      opens && opens > door && opens <= t.arrival && (!hours.validUntil || opens < hours.validUntil)) {
    return `Opens at ${fmtTime(opens, c.timezone)}`;
  }
  return action;
}

/**
 * Engine evaluation → public item. The engine's `Evaluation` never crosses the boundary: only what
 * the product needs, with estimates and unknowns kept explicit.
 */
export function toItem(e: Evaluation, ctx: RequestContext, photos: Photo[] = [], aerial: Aerial | null = null): RecommendationItem {
  const c = e.candidate;
  const t = e.timing;
  if (e.class === "ineligible" || !t) throw new Error(`toItem: ${c.id} is ineligible and must not be shown`);
  const copy = explain(e, ctx.timezone, ctx.cuisines, ctx.company, ctx.budget);
  const o = c.occurrence;
  const steps = planSteps(e, ctx);
  // A booked venue's internal arrival is the session start. The public arrival
  // is check-in, so someone already on the way must reach it that much earlier.
  const arriveAt = steps.find((s) => s.kind === "arrive")?.at ?? t.arrival;
  const checkInOffset = Math.max(0, +t.arrival - +arriveAt);
  return {
    id: c.id,
    kind: c.kind === "occurrence" ? "event" : "venue",
    placeId: c.venueId,
    name: c.name,
    placeName: c.venueName ?? c.name,
    photos: photos.slice(0, 3),
    aerial,
    category: { id: c.category, label: labelOf(c.category) },
    subtype: subtypeFrom(c.facts.subtype?.value),
    cuisines: cuisineOptions(cuisinesOf(c, ctx.cuisines)),
    // As the record states them: a name's guess is a caveat (DIET_FROM_NAME), never a label.
    diets: CUISINE_CATEGORIES.has(c.category) && !dietsFromNameOnly(c) ? dietOptions(dietLevelsOf(c)) : [],
    features: featureOptions((f) => hasFeature(c, f)),
    // What it is in full (the place an event is held at counts for half, and is left out).
    interests: Object.entries(candidateInterests(c))
      .filter(([, strength]) => strength >= 1)
      .map(([id]) => id)
      .slice(0, 4),
    status: e.class,
    callToAction: e.cta ?? "check",
    location: { lat: c.point.lat, lon: c.point.lon },
    ...(t.departureExpiresAt && { departureExpiresAt: t.departureExpiresAt.toISOString() }),
    ...(t.arrivalExpiresAt && { arrivalExpiresAt: new Date(+t.arrivalExpiresAt - checkInOffset).toISOString() }),
    event: o ? {
      startsAt: o.start.toISOString(),
      endsAt: o.end?.toISOString() ?? null,
      entryCutoffAt: o.entryCutoff?.toISOString() ?? null,
      lateEntry: o.lateEntry,
      ...(t.departureExpiresAt && { departureExpiresAt: t.departureExpiresAt.toISOString() }),
      ...(t.arrivalExpiresAt && { arrivalExpiresAt: t.arrivalExpiresAt.toISOString() }),
    } : null,
    timing: {
      travel: {
        mode: t.travel.mode,
        minutes: t.travel.minutes,
        isEstimate: t.travel.isEstimate,
        parkingMinutes: t.travel.mode === "drive" ? (t.parkingMinutes ?? ctx.parkingBufferMinutes ?? DEFAULT_PARKING_BUFFER_MINUTES) : null,
      },
      leaveAt: t.departAt.toISOString(),
      arriveAt: arriveAt.toISOString(),
      usefulMinutes: t.usefulMinutes,
      finishBy: t.latestFinish.toISOString(),
      // A closing time only when it is known: an inferred dusk is finishBy, named by DAWN_TO_DUSK.
      closesAt: t.closesAt && !t.closesAtIsEstimate ? t.closesAt.toISOString() : null,
      visit: { style: t.visit.style, label: VISIT_LABEL[t.visit.style] ?? "Visit", minMinutes: t.visit.minMinutes, typicalMinutes: t.visit.typicalMinutes, isEstimate: t.visit.isEstimate },
    },
    plan: steps.map((s) => ({ kind: s.kind, at: s.at.toISOString(), isEstimate: s.isEstimate, text: s.text })),
    parking: t.travel.mode === "drive" ? parkingFrom(t.parking) : null,
    conditions: t.conditions.map((x) => ({ kind: x.kind, level: x.level, basis: x.basis, isEstimate: x.isEstimate, minutes: x.minutes, reportedAt: x.reportedAt?.toISOString() ?? null, text: x.text })),
    price: priceOf(c.facts.price),
    ageLimit: ageLimitFrom(c.facts.age_limit),
    reasons: reasonNotes(e, ctx.timezone, ctx.company, ctx.budget).map((n) => ({ ...n, required: REQUIRED_REASONS.has(n.code) })),
    caveats: caveatNotes(e).map((n) => ({ ...n, required: true })),
    copy: { summary: copy.factLine, sentence: copy.sentence || null, caveat: copy.caveat, action: departureAction(e, ctx.now, copy.cta ?? "Check first") },
    actions: {
      directionsUrl: directionsUrl(c.point, t.travel.mode),
      websiteUrl: websiteUrl(textFrom(c.facts.website?.value)),
      phone: textFrom(c.facts.phone?.value),
      links: linksFrom(c.facts.links?.value, textFrom(c.facts.website?.value)),
    },
  };
}

/** Distinct sources behind what these evaluations show (for attribution): their facts, and the parking a drive names. */
export function sourcesOf(evaluations: Evaluation[]): string[] {
  const out = new Set<string>();
  for (const e of evaluations) {
    for (const f of Object.values(e.candidate.facts)) for (const s of f?.sources ?? []) out.add(s);
    if (e.timing?.parking) out.add(PARKING_SOURCE);
  }
  return [...out];
}
