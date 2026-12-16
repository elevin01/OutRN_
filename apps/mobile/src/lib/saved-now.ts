import type {
  PlaceDetails,
  RecommendationItem,
  RecommendationRequest,
  RecommendationResponse,
  RecommendationsBody,
} from "@outrn/contracts";
import { outingStatus, unavailable } from "./outing";
import { isExpired } from "./presentation";

export type SavedMatch = {
  item: RecommendationItem;
  response: RecommendationResponse;
};
export type SavedMatches = {
  matches: Record<string, SavedMatch>;
  response: RecommendationResponse;
};

/** A match in a frozen search can outlive the venue's latest hours. Use the
 * same departure gate as the detail screen, with fresh place information only. */
export function savedTile(
  match: SavedMatch | undefined,
  detail: PlaceDetails | undefined,
  failed: boolean,
  now: number,
  demo: boolean,
) {
  const hours = detail?.hoursNow;
  const age = detail ? now - Date.parse(detail.asOf) : Infinity;
  const current =
    demo ||
    (age >= -60_000 && age < 60_000 &&
      (!hours?.closesAt || Date.parse(hours.closesAt) > now));
  const fresh = !failed && current ? detail : undefined;
  const closed = unavailable(detail);
  const summary =
    detail?.status === "closed_permanently" ? "Permanently closed"
    : detail?.status === "closed_temporarily" ? "Temporarily closed"
    : fresh ? hours?.summary || "Hours unconfirmed"
    : failed ? "Details unavailable"
    : detail ? "Refresh for latest hours" : "Checking details…";
  return {
    summary,
    open: !!fresh && !closed &&
      (hours?.state === "open" || hours?.state === "always_open"),
    status: match && !closed && (demo || !isExpired(match.response, now))
      ? outingStatus(match.item, match.response, fresh)
      : undefined,
  };
}

/**
 * A value keyed by a saved id, own keys only: a stored id is untrusted, and "constructor" or
 * "__proto__" must not read a prototype as a match or a place's details.
 */
export function byId<T>(
  values: Readonly<Record<string, T>> | undefined,
  id: string,
): T | undefined {
  return values && Object.prototype.hasOwnProperty.call(values, id)
    ? values[id]
    : undefined;
}

/** Only the API determines fitness. Traverse its frozen pages without replacing the Now deck. */
export async function loadSavedMatches(
  query: RecommendationRequest,
  placeIds: string[],
  recommend: (
    body: RecommendationsBody,
    signal?: AbortSignal,
  ) => Promise<RecommendationResponse>,
  signal: AbortSignal,
): Promise<SavedMatches> {
  const request = { ...query };
  // Fits now checks saved venues, even when Now is browsing only scheduled events.
  // Keep the window, return deadline, travel mode, party and other requirements.
  delete request.at;
  delete request.eventsOnly;
  const wanted = new Set(placeIds);
  const matches: Record<string, SavedMatch> = Object.create(null);
  const first = await recommend(request, signal);
  let page = first;
  const cursors = new Set<string>();
  while (!signal.aborted) {
    for (const item of page.items) {
      // An event at a saved venue is not a feasibility check for visiting that venue itself.
      // A check-first venue is also a definitive answer for this snapshot.
      if (item.kind !== "venue" || !wanted.delete(item.placeId)) continue;
      if (item.status === "ready")
        matches[item.placeId] = { item, response: page };
    }
    const cursor = page.page.nextCursor;
    if (!cursor || !wanted.size)
      return { matches, response: first };
    if (cursors.has(cursor))
      throw new Error("Saved places couldn’t be checked. Please try again.");
    cursors.add(cursor);
    const next = await recommend({ cursor }, signal);
    if (
      next.requestId !== first.requestId ||
      next.page.offset <= page.page.offset
    )
      throw new Error("This search changed. Please check again.");
    page = next;
  }
  throw new Error("Search cancelled");
}
