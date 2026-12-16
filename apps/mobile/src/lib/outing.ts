import type { PlaceDetails, RecommendationItem, RecommendationResponse } from "@outrn/contracts";
import { actionLabel } from "./presentation";

export const unavailable = (place?: PlaceDetails) =>
  place?.status === "closed_permanently" || place?.status === "closed_temporarily";

// Venue tips can include a session window, a price for two or pickup instructions.
// Keep them intact in details even when they're too long for the thought bubble.
export function outingTip(item: RecommendationItem) {
  const note = item.reasons.find((r) => r.code === "OUTING_IDEA" && !r.required);
  return note?.text.trim().replace(/^OutRN idea\s*[·:]\s*/i, "");
}

/** Admission comes from the recommendation. A future plan isn't a prompt to leave now. */
export function outingStatus(
  item: RecommendationItem,
  response: RecommendationResponse,
  place?: PlaceDetails,
) {
  if (unavailable(place)) return "Closed";
  // Status gates Go Now. Never use a free-text departure step as that status.
  const admission = actionLabel({ status: item.status, callToAction: item.callToAction });
  if (admission !== "Go now") return admission;
  if (response.request.atIsExplicit) return "Planned";
  if (
    Date.parse(item.timing.leaveAt) > Date.parse(response.asOf) ||
    item.reasons.some((r) => r.code === "WAIT_FOR_OPENING")
  )
    return "Leave later";
  if (!place) return undefined;
  if (place.hoursNow.state === "closed") return "Closed now";
  return "Ready now";
}
