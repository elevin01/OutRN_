import type { PlaceDetails, RecommendationItem, RecommendationResponse } from "@outrn/contracts";
import { actionLabel } from "./presentation";

export const unavailable = (place?: PlaceDetails) =>
  place?.status === "closed_permanently" || place?.status === "closed_temporarily";

/** An outing already underway needs time for admission, not a second trip.
 * Neither server deadline can extend the life of the search snapshot. */
function planDeadline(
  expiresAt: string,
  item: RecommendationItem | undefined,
  phase: "departureExpiresAt" | "arrivalExpiresAt",
): number {
  const snapshot = Date.parse(expiresAt);
  // The server issues venue deadlines too: last entry, last orders and the
  // useful visit must still fit when someone actually leaves. Event aliases
  // remain readable for older responses and can only shorten the item limit.
  const issued = [item?.[phase], item?.kind === "event" ? item.event?.[phase] : undefined]
    .filter((timestamp): timestamp is string => timestamp !== undefined);
  if (issued.length) {
    const limits = issued.map(Date.parse);
    return limits.every(Number.isFinite) ? Math.min(snapshot, ...limits) : 0;
  }
  if (item?.kind !== "event" || !item.event) return snapshot;
  const { event, timing } = item;

  // Older snapshots lack this field. Use the trip and admission times they
  // already supplied, including an arrival after the start if approved.
  const arrival = Date.parse(timing.arriveAt);
  const trip = phase === "arrivalExpiresAt" ? 0 : Math.max(
    timing.travel.minutes * 60_000,
    arrival - Date.parse(timing.leaveAt),
  );
  const finish = Math.min(
    Date.parse(timing.finishBy),
    Date.parse(event.endsAt ?? timing.finishBy),
  );
  const alreadyLate = event.lateEntry === null && !event.entryCutoffAt &&
    arrival > Date.parse(event.startsAt);
  const entry = event.dropIn ? event.entryCutoffAt :
    event.lateEntry === true || alreadyLate ? null : event.entryCutoffAt ?? event.startsAt;
  // The original plan accepts arrival exactly at its last admission time.
  const minimum = timing.visit.minMinutes * 60_000;
  const deadline = Math.min(
    snapshot,
    finish - trip - minimum + (minimum > 0 ? 1 : 0),
    entry ? Date.parse(entry) - trip + 1 : Infinity,
  );
  return Number.isFinite(deadline) ? deadline : 0;
}

export const departureExpiresAt = (expiresAt: string, item?: RecommendationItem) =>
  planDeadline(expiresAt, item, "departureExpiresAt");

export const arrivalExpiresAt = (expiresAt: string, item: RecommendationItem) =>
  planDeadline(expiresAt, item, "arrivalExpiresAt");

/** New hours can shorten a scheduled departure window. A visit can finish
 * exactly at closing, but arriving at closing is too late. */
export function venueHoursDeadline(item: RecommendationItem, place?: PlaceDetails) {
  const closesAt = place?.hoursNow.closesAt;
  if (!closesAt) return Infinity;
  const { timing } = item;
  const trip = Math.max(
    timing.travel.minutes * 60_000,
    Date.parse(timing.arriveAt) - Date.parse(timing.leaveAt),
  );
  const visit = timing.visit.minMinutes * 60_000;
  return Date.parse(closesAt) - trip - visit + (visit > 0 ? 1 : 0);
}

// Venue tips can include a session window, a price for two or pickup instructions.
// Keep them intact in details even when they're too long for the thought bubble.
export function outingTip(item: RecommendationItem) {
  const note = item.reasons.find((r) => r.code === "OUTING_IDEA" && !r.required);
  return note?.text.trim().replace(/^OutRN idea\s*[·:]\s*/i, "");
}

/** Closed at departure is compatible with a verified opening en route.
 * An entry buffer never counts as travel to the door. */
function opensDuringTrip(item: RecommendationItem, place: PlaceDetails, now: number, hoursCheck: number) {
  const { timing, departureExpiresAt } = item;
  const { opensAt } = place.hoursNow;
  if (!opensAt || !timing.closesAt || !departureExpiresAt) return false;
  const source = place.facts.find((f) => f.attribute === "opening_hours")?.provenance;
  if (source?.evidence !== "published" || source.conflict || source.dueForRecheck) return false;
  const leave = Date.parse(timing.leaveAt);
  const checked = Date.parse(place.asOf);
  const opens = Date.parse(opensAt);
  const trip = timing.travel.minutes * 60_000;
  const planned = Date.parse(timing.arriveAt) - leave;
  const arrival = now + Math.max(trip, planned);
  const finish = Math.min(Date.parse(timing.finishBy), Date.parse(timing.closesAt));
  return checked >= Math.max(leave, hoursCheck) && checked < opens && now < opens &&
    opens <= now + Math.min(trip, planned) &&
    arrival < finish && arrival + timing.visit.minMinutes * 60_000 <= finish;
}

/** Admission comes from the recommendation. A future plan isn't a prompt to leave now. */
export function outingStatus(
  item: RecommendationItem,
  response: RecommendationResponse,
  place?: PlaceDetails,
  now = Date.parse(response.generatedAt),
  hoursCheck = 0,
) {
  // A pinned search describes its requested time even if it's too late to leave now.
  const deadline = response.request.atIsExplicit
    ? Date.parse(response.expiresAt)
    : departureExpiresAt(response.expiresAt, item);
  if (now >= deadline) return undefined;
  if (unavailable(place)) return "Closed";
  // Status gates Go Now. Never use a free-text departure step as that status.
  const admission = actionLabel({ status: item.status, callToAction: item.callToAction });
  // Older plans may send a visitor straight to a session that has not
  // opened. Count travel and entry time, and respect earlier door cutoffs.
  const event = item.kind === "event" ? item.event : null;
  const target = event && Math.min(Date.parse(event.startsAt), Date.parse(event.entryCutoffAt ?? event.startsAt));
  const leaveAt = Date.parse(item.timing.leaveAt);
  const trip = Date.parse(item.timing.arriveAt) - leaveAt;
  const early = target != null && target - (now + trip) >= 20 * 60_000;
  // A wait note alone has no safe release time. Only a distinct scheduled
  // departure can supersede it, and then only with confirmed venue hours.
  const delayedVenue = item.kind === "venue" && leaveAt > Date.parse(response.asOf);
  const later = early || leaveAt > now ||
    (!delayedVenue && item.reasons.some((r) => r.code === "WAIT_FOR_OPENING"));
  // A fresh closure also matters on a Check first card. Keep future plans and events separate.
  if (item.kind === "venue" && !response.request.atIsExplicit && !later && place?.hoursNow.state === "closed") {
    if (!opensDuringTrip(item, place, now, hoursCheck)) return "Closed now";
    return admission === "Go now" ? "Ready now" : admission;
  }
  if (admission !== "Go now") return admission;
  if (response.request.atIsExplicit) return "Planned";
  if (later) return "Leave later";
  if (!place) return undefined;
  if (place.hoursNow.state === "closed") return "Closed now";
  if ((delayedVenue || hoursCheck > 0) && (
    place.hoursNow.state === "unknown" ||
    Date.parse(place.asOf) < Math.max(leaveAt, hoursCheck) ||
    now >= venueHoursDeadline(item, place)
  )) return undefined;
  return "Ready now";
}

/** Keep the Start action off both venue and event plans that require waiting. */
export const isDepartureDeferred = (status: ReturnType<typeof outingStatus>) =>
  status === "Leave later";
