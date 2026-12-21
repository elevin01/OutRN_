import type {
  PlaceDetails,
  RecommendationItem,
  RecommendationRequest,
  RecommendationResponse,
} from "@outrn/contracts";
import type { api } from "./api";
import { departureExpiresAt, outingStatus, unavailable } from "./outing";

export type SavedMatch = {
  item: RecommendationItem;
  response: RecommendationResponse;
};
export type SavedMatches = {
  matches: Record<string, SavedMatch>;
  response: RecommendationResponse;
};

/** A venue can stop fitting before the rest of its frozen search expires. */
export function savedMatchCurrent(match: SavedMatch | undefined, now = Date.now(), demo = false) {
  return !!match && (demo || now < departureExpiresAt(match.response.expiresAt, match.item));
}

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
    status: match && !closed && savedMatchCurrent(match, now, demo)
      ? outingStatus(match.item, match.response, fresh, demo ? undefined : now)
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

type IndexedPage = NonNullable<RecommendationResponse["page"]["readyVenuePages"]>[number];
const changedSearch = () => new Error("This search changed. Please check again.");

/** Ignore unrelated pages locally. A missing index means the server needs sequential paging. */
function matchingPages(first: RecommendationResponse, wanted: Set<string>) {
  const { readyVenuePages, offset, size, nextCursor } = first.page;
  if (!readyVenuePages) return undefined;
  if (offset !== 0 || (readyVenuePages.length && !nextCursor))
    throw changedSearch();
  const pages: IndexedPage[] = [];
  const cursors = new Set<string>();
  let previous = 0;
  for (const entry of readyVenuePages) {
    if (
      entry.offset <= previous ||
      entry.offset % size !== 0 ||
      entry.placeIds.length > size ||
      cursors.has(entry.cursor)
    )
      throw changedSearch();
    previous = entry.offset;
    cursors.add(entry.cursor);
    if (entry.placeIds.some((id) => wanted.has(id))) pages.push(entry);
  }
  return pages;
}

/** The index is a shortcut, never a substitute for an actual ready recommendation. */
function matchesEntry(page: RecommendationResponse, entry: IndexedPage) {
  if (page.page.offset !== entry.offset) return false;
  const ready = page.items.filter(
    (item) => item.kind === "venue" && item.status === "ready",
  );
  return (
    ready.length === entry.placeIds.length &&
    ready.every((item, i) => item.placeId === entry.placeIds[i])
  );
}

/** Only the API determines fitness. Traverse its frozen pages without replacing the Now deck. */
export async function loadSavedMatches(
  query: RecommendationRequest,
  placeIds: string[],
  recommend: typeof api.recommend,
  signal: AbortSignal,
): Promise<SavedMatches> {
  const request = { ...query };
  // Fits now checks saved venues, even when Now is browsing only scheduled events.
  // Keep the window, return deadline, travel mode, party and other requirements.
  delete request.at;
  delete request.eventsOnly;
  const wanted = new Set(placeIds);
  const matches: Record<string, SavedMatch> = Object.create(null);
  if (signal.aborted) throw new Error("Search cancelled");
  const first = await recommend(request, signal, {
    includeReadyVenuePages: true,
  });
  if (signal.aborted) throw new Error("Search cancelled");
  const indexed = matchingPages(first, wanted)?.values();
  let page = first;
  const cursors = new Set<string>();
  for (;;) {
    for (const item of page.items) {
      // An event at a saved venue is not a feasibility check for visiting that venue itself.
      // A check-first venue is also a definitive answer for this snapshot.
      if (item.kind !== "venue" || !wanted.delete(item.placeId)) continue;
      if (item.status === "ready")
        matches[item.placeId] = { item, response: page };
    }
    const entry = indexed?.next().value;
    const cursor = indexed ? entry?.cursor : page.page.nextCursor;
    if (!cursor || !wanted.size) return { matches, response: first };
    if (cursors.has(cursor))
      throw new Error("Saved places couldn’t be checked. Please try again.");
    cursors.add(cursor);
    const next = await recommend({ cursor }, signal);
    if (signal.aborted) throw new Error("Search cancelled");
    if (
      next.requestId !== first.requestId ||
      next.page.offset <= page.page.offset ||
      next.page.size !== first.page.size ||
      (entry && (next.expiresAt !== first.expiresAt || !matchesEntry(next, entry)))
    )
      throw changedSearch();
    page = next;
  }
}
