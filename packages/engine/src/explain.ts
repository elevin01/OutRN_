import { addMinutes, DEFAULT_MAX_TRAVEL_MINUTES, DESTINATION_LABEL, INTERESTS } from "@outrn/core";
import { destinationOf, isStreetArt } from "./destination.js";
import { subtypeOf } from "./daypart.js";
import { waitCeilingMinutes } from "./conditions.js";
import { kidFacilityLevels } from "./amenities.js";
import { leadCuisine } from "./cuisine.js";
import { ageLimitOf, eventScheduleDependsOnWeather } from "./feasibility.js";
import { happyHourAt } from "./offers.js";
import { parkStepText } from "./parking.js";
import { fmtDuration, fmtTime, fmtUntil } from "./format.js";
import { hasDropInWindow, sessionForVisit, timeBeforeEvent } from "./visit.js";
import type { Evaluation, ReasonCode, RequestContext, Timing } from "./types.js";
import type { AgeOrHeight } from "@outrn/core";

/**
 * Explanations are rendered from reason codes and timing facts, never free text. A sentence
 * appears only when its inputs are valid. Estimates keep their tilde.
 */

/** Minutes in each direction on a shorter walk. Allow ten minutes to get
 * back to the entrance and round down to a five-minute turnaround. */
function shortWalkLeg(t: Timing): number | null {
  if (t.visit.style !== "walk" || t.usefulMinutes >= t.visit.typicalMinutes || t.usefulMinutes < 30) return null;
  return Math.floor((t.usefulMinutes - 10) / 10) * 5;
}

export { fmtDuration, fmtTime } from "./format.js";

const UNRESOLVED_TEXT: Partial<Record<ReasonCode, string>> = {
  HOURS_UNKNOWN: "hours not listed",
  HOURS_DOUBTFUL: "the hours listed look mistyped",
  HOURS_UNVERIFIED: "hours not checked recently",
  NIGHT_ACCESS_UNCONFIRMED: "confirm park access after dark",
  HOURS_APPROXIMATE: "hours are approximate",
  ADMISSION_UNCONFIRMED: "admission not confirmed",
  ADULT_BOOKER_REQUIRED: "an adult must book and attend. Check supervision rules for minors",
  ADMISSION_UNKNOWN: "walk-in status unknown",
  TOUR_ONLY: "by guided tour only",
  PRICE_UNKNOWN: "price unknown",
  RENTAL_MAY_EXCEED_BUDGET: "gear rental could put this over budget",
  GAME_RATE_UNCONFIRMED: "confirm the current walk-in rate and shoe rental",
  LATE_ENTRY_UNCERTAIN: "may be past last entry",
  ACCESS_LIMITED: "limited accessibility",
  WAIT_MAY_NOT_FIT: "a wait could leave too little time",
  BAR_AGE_UNCONFIRMED: "check the venue’s age policy before going",
  KIDS_UNCERTAIN: "a bar: check children are welcome",
  FILM_RATING_ADVISORY: "check that the film’s rating suits the youngest person going",
  FILM_GUARDIAN_REQUIRED: "R-rated: anyone under 17 needs an accompanying parent or adult guardian",
  PROGRAMME_UNLISTED: "check what's on",
  RAIN_LIKELY: "rain likely",
  DIET_FROM_NAME: "only its name says it serves this diet: check with them",
  RESTROOM_NOT_ACCESSIBLE: "its restroom isn't wheelchair accessible",
  RESTROOM_ACCESS_LIMITED: "its restroom has limited wheelchair access",
};

/** One reason or caveat as data: a stable code, its inputs, and default wording. */
export interface Note {
  code: ReasonCode;
  /** Default wording, lower case so it can sit inside a sentence. */
  text: string;
  params: Record<string, string | number | boolean | null>;
}

export interface CardCopy {
  /** e.g. "~12 min walk · takes about 1h20 · until 10pm · $15–35" */
  factLine: string;
  /** e.g. "Short walk, plenty of time, free." */
  sentence: string;
  /** e.g. "Check first: hours not checked recently" */
  caveat: string | null;
  cta: "Go now" | "Check first" | "Book" | null;
}

const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

/** For a booked activity, timing.arrival is the session start, after check-in. */
function checkInFor(e: Evaluation) {
  const rules = e.candidate.facts.entry_rules;
  if (!e.timing || e.candidate.kind === "occurrence" || !rules || rules.evidenceClass === "estimate") return null;
  const { leadMinutes: lead, reviewAfter } = rules.value as { leadMinutes?: number; reviewAfter?: string };
  if (reviewAfter && +e.timing.arrival >= Date.parse(reviewAfter)) return null;
  return lead ? { at: addMinutes(e.timing.arrival, -lead), lead } : null;
}

/** latestFinish already accounts for closing, a return trip and any age cutoff. */
function latestStart(t: Timing): Date {
  const byDuration = addMinutes(t.latestFinish, -t.visit.typicalMinutes);
  return t.latestArrival && t.latestArrival <= byDuration ? t.latestArrival : byDuration;
}

/** The actual window in which a full session would fit, not a claim about
 * the operator's booking calendar. Check-in already precedes t.arrival. */
function startWindow(e: Evaluation, tz: string): string {
  const t = e.timing;
  const c = e.candidate;
  if (!t || c.kind !== "venue" || t.minUsefulIsEstimate ||
      (c.category !== "activity" && c.category !== "arcade" && c.category !== "bowling" && !checkInFor(e))) return "";
  const admission = (c.facts.admission?.value as { requirement?: string })?.requirement;
  if (admission !== "ticket" && admission !== "reservation" && admission !== "reservation_available") return "";
  const latest = latestStart(t);
  if (latest < t.arrival) return "";
  const from = fmtTime(t.arrival, tz);
  const until = fmtTime(latest, tz);
  return from === until ? ` Only a ${from} start fits. Confirm first.` : ` Check for a start between ${from} and ${until}.`;
}

/** Give the visitor a decision at the door. A queue runs from arrival to
 * the start of the visit, so don't subtract the estimated wait a second time. */
function walkInCutoff(e: Evaluation, tz: string): string {
  const t = e.timing;
  const c = e.candidate;
  const admission = c.facts.admission;
  if (!t || c.kind !== "venue" || !admission || admission.evidenceClass === "estimate" ||
      admission.conflict || checkInFor(e) || e.unresolved.some((r) => r.startsWith("HOURS_") ||
        r.startsWith("ADMISSION_") || r === "LATE_ENTRY_UNCERTAIN")) return "";
  const req = (admission.value as { requirement?: string }).requirement;
  if (req !== "walk_in" && req !== "reservation_available") return "";

  const subtype = subtypeOf(c);
  const lane = c.category === "bowling" || subtype === "bowling_bar";
  const table = t.visit.style === "dine_in" || subtype === "billiards";
  const order = t.visit.style === "counter" || t.visit.style === "takeout";
  if (!lane && !table && !order && subtype !== "sports_bar" && c.category !== "activity" && c.category !== "arcade") return "";

  const latest = latestStart(t);
  const slack = (+latest - +t.arrival) / 60_000;
  const wait = waitCeilingMinutes(t.conditions);
  // A wide-open afternoon needs no countdown. Lanes can have longer queues.
  if (slack > Math.max(lane ? 60 : 30, wait)) return "";
  if (slack < 5) return ` Skip it if there’s a line. Wrap up by ${fmtUntil(t.latestFinish, t.arrival, tz)}.`;

  // Round down so a convenient clock time never steals minutes from the visit.
  const fiveMinutes = 5 * 60_000;
  const by = fmtUntil(new Date(Math.floor(+latest / fiveMinutes) * fiveMinutes), t.arrival, tz);
  const gate = t.latestArrival === latest ? t.latestArrivalKind : null;
  const action = gate === "last_entry" ? "get in" : order || gate === "last_order" ? "order" :
    lane ? "get a lane" : table ? "get a table" : "start";
  return wait > slack ? ` Skip it if you can’t ${action} by ${by}.` : ` Aim to ${action} by ${by}.`;
}

/** Why this option is good, in the order the card sentence reads them. Only reasons the sentence would use. */
export function reasonNotes(e: Evaluation, tz: string, company?: RequestContext["company"], budget?: RequestContext["budget"]): Note[] {
  const t = e.timing;
  if (!t) return [];
  const out: Note[] = [];
  const has = (code: ReasonCode) => e.reasons.includes(code);
  const add = (code: ReasonCode, text: string, params: Note["params"] = {}) => out.push({ code, text, params });
  // What this person likes comes first: it is why this option is on their list.
  if (has("TASTE_MATCH") && e.tasteLead) add("TASTE_MATCH", `matches your taste for ${INTERESTS[e.tasteLead].toLowerCase()}`, { interest: e.tasteLead });
  const idea = e.candidate.facts.outing_tip?.value as {
    text?: string; solo?: string; date?: string; family?: string; friends?: string;
  } | undefined;
  let timingAdvice = "";
  if (has("OUTING_IDEA") && idea?.text) {
    const session = sessionForVisit(e.candidate, t, tz, budget);
    const price = e.candidate.facts.price;
    const amount = price?.value as { basis?: string; min?: number; currency?: string; unknown?: boolean } | undefined;
    // The budget is still per person. Price a pair only from an explicit
    // per-person rate, never a group price, inferred cost, or menu item.
    let pair = "";
    if (company === "date" && price?.evidenceClass === "published" && !price.conflict &&
        amount?.basis === "per_person" && amount.currency === "USD" && !amount.unknown && amount.min && amount.min > 0) {
      const total = Math.round((amount.min + (session?.extra ?? 0)) * 100) * 2;
      const dollars = (total / 100).toFixed(total % 100 ? 2 : 0);
      pair = session?.extra ? ` From $${dollars} for two with the show.` : ` From $${dollars} for two.`;
    }
    const tailored = company && idea[company === "alone" ? "solo" : company];
    const suggestion = tailored || idea.text;
    if (!session) timingAdvice = startWindow(e, tz) || walkInCutoff(e, tz);
    const walk = e.walkMinutes ? ` About ${e.walkMinutes} min on foot from your start. Driving time includes parking.` : "";
    add("OUTING_IDEA", (session?.text ?? suggestion + timingAdvice) + pair + walk);
  }
  if (has("EVENT_STARTS_SOON")) {
    const dropIn = hasDropInWindow(e.candidate);
    const gap = timeBeforeEvent(e);
    add("EVENT_STARTS_SOON", dropIn ? "opens soon" : gap ? `starts about ${fmtDuration(gap)} after arrival` : "starts soon", {
      startsAt: iso(e.candidate.occurrence?.start), ...(gap && { minutesAfterArrival: gap, isEstimate: true }),
    });
  }
  if (has("POPULAR_NOW")) {
    const p = e.candidate.facts.popularity?.value as { source?: string; rank?: number } | undefined;
    add("POPULAR_NOW", p?.source === "tmdb" ? "one of the most popular films right now" : "popular right now", { source: p?.source ?? null, rank: p?.rank ?? null });
  }
  // What it is worth going for, and when it is farther than an everyday outing, that it is worth it.
  const dest = has("DESTINATION") ? destinationOf(e.candidate) : null;
  if (dest) {
    const beyond = t.travel.minutes > DEFAULT_MAX_TRAVEL_MINUTES[t.travel.mode];
    let why = dest.note ?? DESTINATION_LABEL[dest.kind];
    const turn = shortWalkLeg(t);
    if (turn !== null) {
      why = `try a shorter walk and turn back by ${fmtTime(addMinutes(t.arrival, turn), tz)}. ${why.charAt(0).toUpperCase()}${why.slice(1)}`;
    }
    add("DESTINATION", beyond ? `worth the ${t.travel.mode === "drive" ? "drive" : t.travel.mode === "walk" ? "walk" : "trip"}: ${why}` : why, { kind: dest.kind, note: dest.note, beyondEveryday: beyond });
  }
  if (has("SHORT_TRAVEL")) add("SHORT_TRAVEL", t.travel.mode === "walk" ? "a short walk" : t.travel.mode === "drive" ? "a short drive" : "a short trip", { mode: t.travel.mode, minutes: t.travel.minutes });
  const happy = has("HAPPY_HOUR") ? happyHourAt(e.candidate, t.arrival, t.latestFinish) : null;
  if (happy) add("HAPPY_HOUR", happy.from ? `happy hour from ${fmtTime(happy.from, tz)}` : `happy hour until ${fmtUntil(happy.until, t.arrival, tz)}`, { from: iso(happy.from), until: iso(happy.until) });
  // A park's dawn to dusk is inferred: its opening is sunrise and its close dusk, both estimates
  // that say so, never a posted time.
  const dawnToDusk = has("DAWN_TO_DUSK");
  const art = dawnToDusk && isStreetArt(e.candidate);
  if (has("WAIT_FOR_OPENING")) {
    const opensAt = checkInFor(e)?.at ?? t.arrival;
    if (t.openUnconfirmed) add("WAIT_FOR_OPENING", `confirmed hours from ${fmtTime(opensAt, tz)}`);
    else if (dawnToDusk) add("WAIT_FOR_OPENING", art ? `view from about ${fmtTime(t.arrival, tz)}` : `opens around sunrise (~${fmtTime(t.arrival, tz)})`, { opensAt: iso(t.arrival), isEstimate: true });
    else add("WAIT_FOR_OPENING", `opens at ${fmtTime(opensAt, tz)}`, { opensAt: iso(opensAt) });
  }
  // The minimum may fit comfortably even when the suggested visit or the line won't.
  if (has("ENOUGH_TIME") && !timingAdvice && !e.unresolved.includes("WAIT_MAY_NOT_FIT")) add("ENOUGH_TIME", "plenty of time", { usefulMinutes: t.usefulMinutes });
  else if (has("CLOSES_SOON")) {
    if (t.closesAtIsEstimate) add("CLOSES_SOON", "dusk soon", { duskAt: iso(t.closesAt), isEstimate: true });
    else add("CLOSES_SOON", "closes soon", { closesAt: iso(t.closesAt) });
  }
  if (has("OPEN_LATE")) add("OPEN_LATE", "open late", { closesAt: iso(t.closesAt) });
  if (dawnToDusk) add("DAWN_TO_DUSK", art ? "view from the sidewalk in daylight" : "usually open dawn to dusk", { duskAt: t.closesAtIsEstimate ? iso(t.closesAt) : null, isEstimate: true });
  // Its own hours stay unknown (the caveat says so); this is why it is offered anyway.
  if (has("LIKELY_OPEN") && e.likelyOpen) add("LIKELY_OPEN", `most places like it nearby are open then (${e.likelyOpen.open} of ${e.likelyOpen.listed} that list hours)`, { open: e.likelyOpen.open, listed: e.likelyOpen.listed, isEstimate: true });
  if (has("HOURS_CONFIRMED")) add("HOURS_CONFIRMED", "hours confirmed", { verifiedAt: iso(e.candidate.facts.opening_hours?.verifiedAt) });
  if (has("FREE")) add("FREE", e.price.isEstimate ? "usually free" : "free");
  else if (has("FITS_BUDGET")) add("FITS_BUDGET", "within budget");
  if (has("SUNSET_WINDOW")) add("SUNSET_WINDOW", "sunset window");
  if (has("WEATHER_SUITABLE")) add("WEATHER_SUITABLE", "good weather for it");
  if (has("OUTDOOR_SEATING")) add("OUTDOOR_SEATING", "good weather to sit outside");
  if (has("ACCESSIBLE_RESTROOM")) add("ACCESSIBLE_RESTROOM", "an accessible restroom");
  // What it has for children, as much as its record says: a "limited" one reads as what it is.
  const kids = kidFacilityLevels(e.candidate);
  if (has("HIGH_CHAIRS")) add("HIGH_CHAIRS", "high chairs", { level: kids.highchair ?? null });
  if (has("CHANGING_TABLE")) add("CHANGING_TABLE", kids.changing_table === "limited" ? "somewhere to change a diaper" : "a changing table", { level: kids.changing_table ?? null });
  if (has("KIDS_AREA")) add("KIDS_AREA", kids.kids_area === "limited" ? "a limited kids' area" : "a kids' area", { level: kids.kids_area ?? null });
  if (has("FRESH_REPORT")) add("FRESH_REPORT", "recent report");
  if (has("LANDMARK")) add("LANDMARK", "a landmark");
  return out;
}

/**
 * What to check before going: one note per unresolved code, none dropped. A code without its own
 * wording still appears (as its name) so a new engine caveat can never silently vanish from a card.
 */
export function caveatNotes(e: Evaluation): Note[] {
  const age = ageLimitOf(e.candidate)?.minAge ?? 0;
  // The forecast's own words for rain: "70% chance of rain between 3 and 5pm".
  const rain = e.timing?.conditions.find((x) => x.kind === "weather" && x.level === "rain");
  const entry = e.candidate.facts.entry_rules;
  const alternative = entry?.evidenceClass === "published" && (entry.value as { ageOrHeight?: AgeOrHeight }).ageOrHeight;
  const needsAdult = entry?.evidenceClass === "published" && (entry.value as { requires21PlusGuest?: true }).requires21PlusGuest;
  const cutoff = e.timing?.ageCutoff;
  const guardian = e.timing?.guardianAfter;
  const ticket = (e.candidate.facts.admission?.value as { requirement?: string })?.requirement === "ticket";
  const own: Partial<Record<ReasonCode, string>> = {
    ...(alternative ? { ADMISSION_UNCONFIRMED: `check that anyone under ${alternative.years} is at least ${alternative.inches} inches tall` } : {}),
    ...(needsAdult ? { ADMISSION_UNCONFIRMED: cutoff
      ? `one 21+ guest required, everyone must be 21+ from ${fmtTime(cutoff, e.candidate.timezone)}`
      : "check that your group includes a 21+ guest and confirm entry" } : {}),
    ...(guardian && e.timing && e.timing.latestFinish > guardian.at ? { ADMISSION_UNCONFIRMED:
      `anyone under ${guardian.underAge} needs a parent or legal guardian after ${fmtTime(guardian.at, e.candidate.timezone)}${ticket ? ". Check tickets" : ""}` } : {}),
    ...(e.candidate.kind === "occurrence" && !e.candidate.occurrence?.end ? { HOURS_APPROXIMATE: "end time unlisted, confirm when it finishes" }
      : eventScheduleDependsOnWeather(e.candidate) ? { HOURS_APPROXIMATE: "check with the organizer for weather-related schedule changes" } : {}),
    AGE_LIMIT_LIKELY: `probably ${age}+ only`, AGE_LIMIT_UNCERTAIN: `${age}+ only; check your group's ages`, ...(rain?.brief ? { RAIN_LIKELY: rain.brief } : {}) };
  if (e.timing?.schoolPermission) {
    const permission = "If school is in session, school-aged children need written permission from a parent, guardian or school";
    own.ADMISSION_UNCONFIRMED = own.ADMISSION_UNCONFIRMED
      ? `${own.ADMISSION_UNCONFIRMED}. ${permission}`
      : permission;
  }
  return e.unresolved.map((code) => ({
    code,
    text: own[code] ?? UNRESOLVED_TEXT[code] ?? code.toLowerCase().replace(/_/g, " "),
    params:
      code === "AGE_LIMIT_LIKELY" || code === "AGE_LIMIT_UNCERTAIN"
        ? { minAge: age }
        : code === "WAIT_MAY_NOT_FIT"
          ? { waitMinutes: waitCeilingMinutes(e.timing?.conditions ?? []) }
          : code === "RAIN_LIKELY"
            ? { chance: rain?.chance ?? null }
            : {},
  }));
}

export function explain(e: Evaluation, tz: string, cuisines: readonly string[] = [], company?: RequestContext["company"], budget?: RequestContext["budget"]): CardCopy {
  if (e.class === "ineligible" || !e.timing) {
    return { factLine: "", sentence: "", caveat: e.excludedBy ? `Excluded: ${e.excludedBy.toLowerCase().replace(/_/g, " ")}` : null, cta: null };
  }
  const t = e.timing;
  // What a food place serves leads, the cuisine asked for first: "Thai · ~12 min walk · …".
  const cuisine = e.candidate.kind === "occurrence" ? null : leadCuisine(e.candidate, cuisines);
  const parts: string[] = [...(cuisine ? [cuisine] : []), t.travel.basis];
  if (e.candidate.kind === "occurrence" && e.candidate.occurrence) {
    const o = e.candidate.occurrence;
    if (o.end && hasDropInWindow(e.candidate)) {
      const hours = `${fmtTime(o.start, tz)}–${fmtTime(o.end, tz)}`;
      parts.push(e.cta === "book" ? `${hours}, admission required` : `drop in ${hours}`);
    } else {
      parts.push(`starts ${fmtTime(o.start, tz)}${o.end ? `, ends ${fmtTime(o.end, tz)}` : ""}`);
    }
    // Later events have no starts-soon reason to carry the estimate.
    const gap = timeBeforeEvent(e);
    if (gap && !e.reasons.includes("EVENT_STARTS_SOON")) parts.push(`~${fmtDuration(gap)} from arrival to start`);
  } else {
    // Keep the duration consistent with the recommended turnaround. Typical
    // length stays available as metadata even when this outing must be shorter.
    const turn = shortWalkLeg(t);
    if (turn !== null) parts.push(`short walk, about ${fmtDuration(turn * 2)} round trip`);
    else if (t.visit.typicalMinutes <= t.usefulMinutes) {
      const label = t.visit.style === "takeout" ? "to go, about" : t.visit.style === "walk" ? "a walk, about" : "takes about";
      parts.push(`${label} ${fmtDuration(t.visit.typicalMinutes)}`);
    } else parts.push(`up to ${fmtDuration(t.usefulMinutes)} here`);
    // A wait is time the visit costs on top: its usual range, or what a report saw.
    const wait = t.conditions.find((x) => x.kind === "wait");
    if (wait?.minutes) parts.push(`~${wait.minutes.min}–${wait.minutes.max} min wait`);
    else if (wait && wait.basis === "report" && wait.level !== "none") parts.push(`${wait.level} line reported`);
    if (t.closesAt) parts.push(t.closesAtIsEstimate ? `until dusk (~${fmtTime(t.closesAt, tz)})` : `until ${fmtUntil(t.closesAt, t.arrival, tz)}`);
  }
  // Cold or heat outdoors is worth knowing before leaving; rain is a caveat of its own.
  const weather = t.conditions.find((x) => x.kind === "weather" && (x.level === "cold" || x.level === "hot"));
  if (weather?.brief) parts.push(weather.brief);
  parts.push(e.price.unknown ? "price unknown" : e.unresolved.includes("GAME_RATE_UNCONFIRMED") ? `${e.price.text} listed` :
    e.price.isEstimate && e.price.text === "free" ? "usually free" : e.price.text);
  // An age limit is always on the card, whoever is asking; an estimated one says so.
  const limit = ageLimitOf(e.candidate);
  if (limit && limit.minAge > 0) parts.push(`${limit.isEstimate ? "usually " : ""}${limit.minAge}+`);
  const factLine = parts.join(" · ");

  const notes = reasonNotes(e, tz, company, budget);
  const idea = notes.find((n) => n.code === "OUTING_IDEA")?.text;
  const s = notes.filter((n) => n.code !== "OUTING_IDEA").map((n) => n.text);
  const summary = s.length ? s[0]!.charAt(0).toUpperCase() + s.join(", ").slice(1) + "." : "";
  const sentence = [idea, summary].filter(Boolean).join(" ");

  const caveats = caveatNotes(e).map((n) => n.text);
  const caveat = caveats.length ? `Check first: ${caveats.join("; ")}` : null;
  const cta = e.cta === "go" ? "Go now" : e.cta === "book" ? "Book" : e.cta === "check" ? "Check first" : null;
  return { factLine, sentence, caveat, cta };
}

/** One step of the plan, in order: when to leave, arrive, order or get in, wrap up, be back. */
export interface PlanStep {
  kind: "leave" | "park" | "arrive" | "event_starts" | "order_by" | "last_entry" | "entry_by" | "sunset" | "wrap_up" | "back_by";
  at: Date;
  /** True when the time rests on an estimate (travel today; a guessed last entry). */
  isEstimate: boolean;
  /** Default wording, sentence case. */
  text: string;
}

/**
 * The plan behind a card as timed steps. Built from the same timing the engine checked, so the steps
 * never promise more than feasibility allowed.
 */
export function planSteps(e: Evaluation, ctx: Pick<RequestContext, "timezone" | "backBy" | "sunset">): PlanStep[] {
  const t = e.timing;
  if (e.class === "ineligible" || !t) return [];
  const tz = ctx.timezone;
  const at = (d: Date) => fmtTime(d, tz);
  const steps: PlanStep[] = [{ kind: "leave", at: t.departAt, isEstimate: false, text: `Leave at ${at(t.departAt)}` }];
  // A drive with public parking nearby: the car is parked the walk before arriving.
  if (t.parking && t.travel.mode === "drive") steps.push({ kind: "park", at: addMinutes(t.departAt, t.travel.minutes - t.parking.walkMinutes), isEstimate: true, text: parkStepText(t.parking) });
  const opensThen = !t.openUnconfirmed && e.reasons.includes("WAIT_FOR_OPENING");
  // A park's sunrise opening is inferred, so arriving then is an estimate too.
  const atSunrise = opensThen && e.reasons.includes("DAWN_TO_DUSK");
  const o = e.candidate.kind === "occurrence" ? e.candidate.occurrence : undefined;
  const dropIn = o && hasDropInWindow(e.candidate);
  // A start or cutoff already behind the arrival is not an instruction: it becomes a note on arriving.
  const startedBefore = o !== undefined && o.start < t.arrival;
  const la = t.latestArrival && t.latestArrival >= t.arrival ? t.latestArrival : null;
  const missed = t.latestArrival && !la ? t.latestArrivalKind : null;
  const gap = timeBeforeEvent(e);
  let note = "";
  if (startedBefore && !dropIn) note = ` (it started at ${at(o!.start)}; joining late)`;
  else if (missed === "last_entry") note = " (last entry may have passed)";
  else if (missed === "event_entry") note = " (the entry cutoff may have passed)";
  else if (gap) note = `, about ${fmtDuration(gap)} before the start`;
  const checkIn = checkInFor(e);
  if (checkIn) {
    steps.push({ kind: "arrive", at: checkIn.at, isEstimate: true, text: `Arrive around ${at(checkIn.at)} for check-in. Allow ${checkIn.lead} min before your session.` });
  } else steps.push({ kind: "arrive", at: t.arrival, isEstimate: atSunrise || t.travel.isEstimate, text: atSunrise && isStreetArt(e.candidate) ? `Arrive around ${at(t.arrival)}` : atSunrise ? `Arrive around sunrise, ${at(t.arrival)}` : opensThen ? `Arrive as it opens at ${at(t.arrival)}` : `Arrive around ${at(t.arrival)}${note}` });
  if (o && !startedBefore) steps.push({ kind: "event_starts", at: o.start, isEstimate: false, text: `${dropIn ? "Opens" : "Starts"} at ${at(o.start)}` });
  if (la && la <= t.latestFinish && t.latestArrivalKind) {
    if (t.latestArrivalKind === "last_order") steps.push({ kind: "order_by", at: la, isEstimate: t.latestArrivalIsEstimate, text: `Order by ${at(la)}` });
    else if (t.latestArrivalKind === "last_entry") steps.push({ kind: "last_entry", at: la, isEstimate: t.latestArrivalIsEstimate, text: t.latestArrivalIsEstimate ? `Last entry likely around ${at(la)}` : `Last entry ${at(la)}` });
    else steps.push({ kind: "entry_by", at: la, isEstimate: false, text: `Get in by ${at(la)}` });
  }
  // The sunset a lookout or a waterfront is for, when the visit is there for it.
  if (ctx.sunset && e.reasons.includes("SUNSET_WINDOW") && ctx.sunset >= t.arrival && ctx.sunset <= t.latestFinish) steps.push({ kind: "sunset", at: ctx.sunset, isEstimate: false, text: `Sunset at ${at(ctx.sunset)}` });
  const f = t.latestFinish;
  const byClose = t.closesAt !== null && f.getTime() === t.closesAt.getTime();
  // With a back-by time, the deadline already leaves room for the (estimated) trip back.
  const byDeadline = f.getTime() === t.deadline.getTime();
  const byAge = !byClose && t.ageCutoff?.getTime() === f.getTime();
  const forTripBack = !byAge && !byClose && byDeadline && Boolean(ctx.backBy && t.returnTravel) && f < ctx.backBy!;
  const ageReason = t.guardianAfter?.at.getTime() === f.getTime()
    ? ", when a parent or legal guardian is required" : ", when 21+ hours begin";
  const why = byAge ? ageReason : byClose ? (o ? (o.end ? ", when it ends" : ", estimated finish") : t.closesAtIsEstimate ? ", around dusk" : ", when it closes") : forTripBack ? " to get back in time" : "";
  // Otherwise the finish is a guess, like a kitchen's usual last orders before a posted close.
  const isEstimate = byClose ? t.closesAtIsEstimate : forTripBack ? t.returnTravel!.isEstimate : !byDeadline;
  steps.push({ kind: "wrap_up", at: f, isEstimate, text: `Wrap up by ${at(f)}${why}` });
  if (ctx.backBy && t.returnTravel) steps.push({ kind: "back_by", at: ctx.backBy, isEstimate: t.returnTravel.isEstimate, text: `Back by ${at(ctx.backBy)}` });
  // In time order, always (a stable sort keeps the listed order for steps at the same minute).
  return steps.sort((a, b) => a.at.getTime() - b.at.getTime());
}

