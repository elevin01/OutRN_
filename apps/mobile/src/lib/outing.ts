import type { PlaceDetails, RecommendationItem, RecommendationResponse } from "@outrn/contracts";
import { actionLabel } from "./presentation";

export const unavailable = (place?: PlaceDetails) =>
  place?.status === "closed_permanently" || place?.status === "closed_temporarily";

/** Admission comes from the recommendation. A future plan isn't a prompt to leave now. */
export function outingStatus(
  item: RecommendationItem,
  response: RecommendationResponse,
  place?: PlaceDetails,
) {
  if (unavailable(place)) return "Closed";
  const admission = actionLabel(item);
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
