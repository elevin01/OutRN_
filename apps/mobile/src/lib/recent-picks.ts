import { type AreasResponse, RecommendationRequest, type RecommendationResponse, type RecommendationsBody } from "@outrn/contracts";

// Four pages at most, for the lifetime of a typical search. Never write this to device storage.
const LIMIT = 12;
const LIFETIME_MS = 20 * 60_000;

// A response id can be any opaque string. Only UUIDs may go back in either feedback list.
export function feedbackId(id: string): boolean {
  return RecommendationRequest.shape.seenIds.safeParse([id]).success;
}

/** Keep server order, skipping only explicit dismissals, even on a previously fetched page.
 * Track the selected ID so removing one card never skips its immediate successor. */
export function deckSelection<T extends { id: string }>(
  page: readonly T[],
  dismissed: ReadonlySet<string>,
  selected?: string | null,
  startAtEnd = false,
) {
  const items = page.filter(({ id }) => !dismissed.has(id));
  const index = selected === null
    ? items.length
    : selected === undefined && startAtEnd
      ? Math.max(0, items.length - 1)
      : Math.max(0, items.findIndex(({ id }) => id === selected));
  return { items, index, item: items[index] };
}

/** Compare to the outgoing search, before viewing any cards on this page. */
export function allPicksSeen(
  request: RecommendationsBody,
  items: readonly { id: string }[],
): boolean {
  if ("cursor" in request || !request.seenIds?.length || !items.length)
    return false;
  const seen = new Set(request.seenIds);
  return items.every(({ id }) => seen.has(id));
}

/** Only the server can say that a different travel mode produces a viable alternative.
 * Keep the editable plan, including a precise device origin and an explicit return deadline. */
export function walkingAlternative(
  query: RecommendationRequest | undefined,
  result: Pick<RecommendationResponse, "request" | "insufficient">,
) {
  const count = result.insufficient?.relaxations.find(
    (r) => r.code === "walk_instead",
  )?.admits;
  if (
    !count || !query || query.eventsOnly || result.request.eventsOnly ||
    result.request.travelMode !== "drive" || query.areaId !== result.request.areaId ||
    (query.travelMode && query.travelMode !== "drive")
  ) return undefined;
  return {
    label: `Try walking · ${count} ${count === 1 ? "option" : "options"}`,
    request: { ...query, travelMode: "walk" as const },
  };
}

/** A generic "more time" hint does not verify this specific free plan. Only offer
 * a longer window when both the editable plan and the empty search allow it. */
export function twoHourAlternative(
  query: RecommendationRequest | undefined,
  { request, items, page, insufficient }: RecommendationResponse,
) {
  if (
    !query || query.areaId !== request.areaId ||
    (query.travelMode && query.travelMode !== request.travelMode) ||
    query.windowMinutes !== 60 || request.windowMinutes !== 60 ||
    query.budget?.kind !== "free" || request.budget.kind !== "free" ||
    query.backBy || request.backBy || query.at || request.atIsExplicit ||
    query.eventsOnly || request.eventsOnly ||
    items.length || page.offset !== 0 || page.nextCursor || page.prevCursor ||
    insufficient?.found !== 0 ||
    !insufficient.relaxations.some((r) => r.code === "try_two_hours" && r.admits > 0)
  ) return undefined;
  return {
    label: "Try 2 hours",
    request: { ...query, windowMinutes: 120 },
  };
}

// Compare what the person asked for, independent of filter order and automatic taste updates.
function intent(q: RecommendationRequest) {
  const sorted = (ids?: string[]) => [...(ids ?? [])].sort();
  return JSON.stringify([
    q.areaId, q.origin?.lat, q.origin?.lon, q.travelMode,
    q.windowMinutes, q.at, q.backBy,
    q.budget ?? { kind: "any" }, q.mood, q.company, q.youngestAge,
    q.visitStyle ?? "dine_in", q.eventsOnly ?? false,
    sorted(q.categories), sorted(q.cuisines), sorted(q.diets), sorted(q.features),
  ]);
}

export function createRecentPicks() {
  const shown = new Map<string, number>();
  let active: string | undefined;

  function record(id: string, now = Date.now()) {
    if (!feedbackId(id)) return;
    shown.delete(id);
    shown.set(id, now);
    if (shown.size > LIMIT) shown.delete(shown.keys().next().value!);
  }

  // Keep seenIds out of the editable query and the parallel event request. A cursor restart
  // may contain an old list from the server. Always rebuild it from the current session.
  function prepare(body: RecommendationsBody, now = Date.now()) {
    if ("cursor" in body) return { request: body, query: undefined };
    const { seenIds: _old, ...query } = body;
    const key = intent(query);
    if (key !== active) {
      shown.clear();
      active = key;
    }
    for (const [id, at] of shown) {
      if (now < at || now - at >= LIFETIME_MS || query.dismissedIds?.includes(id))
        shown.delete(id);
    }
    const request = shown.size ? { ...query, seenIds: [...shown.keys()] } : query;
    return { request, query };
  }

  return { prepare, record, clear: () => shown.clear() };
}

/** A one-search exclusion, applied after preparing the editable plan. Explicit
 * dismissals take priority. No taste updates and no persistent dislikes. */
export function skipForSearch(body: RecommendationsBody, skip: readonly string[]): RecommendationsBody {
  if ("cursor" in body || !skip.length) return body;
  const ids = new Set(body.dismissedIds);
  for (const id of skip) {
    if (ids.size >= 200) break;
    if (feedbackId(id)) ids.add(id);
  }
  return { ...body, dismissedIds: [...ids] };
}

/** Offer a single explicit change after the last card. No assumption that more
 * time guarantees results. Never move a fixed departure or a return deadline. */
export function longerWindow(
  query: RecommendationRequest,
  request: RecommendationResponse["request"],
  windows: AreasResponse["filters"]["windows"],
) {
  if (query.backBy || request.backBy || query.at || request.atIsExplicit ||
      query.areaId !== request.areaId || query.windowMinutes !== request.windowMinutes)
    return undefined;
  const next = windows.filter((w) => w.minutes > request.windowMinutes)
    .sort((a, b) => a.minutes - b.minutes)[0];
  if (!next) return undefined;
  return {
    label: `Try ${next.label}`,
    request: { ...query, windowMinutes: next.minutes },
  };
}
