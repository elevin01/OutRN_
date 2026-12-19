import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AreasResponse,
  PlaceDetails,
  ResolvedRequest,
  RecommendationItem,
  RecommendationRequest,
  RecommendationResponse,
  RecommendationsBody,
} from "@outrn/contracts";
import { api, RequestError } from "../lib/api";
import { usePreferences } from "./preferences";
import {
  initialQuery,
  nearestArea,
  requestTaste,
  type Setup,
  type Taste,
} from "../lib/onboarding";
import { deviceOrigin } from "../lib/device-location";
import { sharedAreaQuery } from "../lib/starting-point";
import { LocationProblem } from "../lib/location-request";
import { learn as learnFrom, type Signal } from "../lib/taste";
import { happeningRequest } from "../lib/happening";
import { allPicksSeen, createRecentPicks, feedbackId, skipForSearch } from "../lib/recent-picks";
import { useSavedLibrary } from "./saved-library";
import type { SavedMatch } from "../lib/saved-now";
export type { SavedPlace } from "../lib/saved-library";
export type Outing = {
  item: RecommendationItem;
  place: Pick<PlaceDetails, "address" | "ageLimit" | "photos" | "contact">;
  origin: ResolvedRequest["origin"];
  originIsDefault: boolean;
  idea?: string;
  status: string;
  plannedFor?: string;
  timezone: string;
  expiresAt: string;
  arrived: boolean;
};
const MAX_DISMISSED = 200;
function useAppState() {
  const preferences = usePreferences();
  const [areas, setAreas] = useState<AreasResponse>();
  const areasRef = useRef<AreasResponse | undefined>(undefined);
  const sharedArea = useRef<string | undefined>(undefined);
  const [initialized, setInitialized] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(true);
  const [setupNotice, setSetupNotice] = useState<string>();
  const [firstArrival, setFirstArrival] = useState(false);
  const [query, setQuery] = useState<RecommendationRequest>();
  const [seenPage, setSeenPage] = useState(false);
  const [result, setResult] = useState<RecommendationResponse>();
  const [error, setError] = useState<RequestError>();
  const [busy, setBusy] = useState(true);
  const library = useSavedLibrary();
  const [savedPlan, setSavedPlan] = useState<SavedMatch>();
  const [outing, setOuting] = useState<Outing>();
  const searchController = useRef<AbortController | null>(null);
  const loadController = useRef<AbortController | null>(null);
  // Keep the existing feedback behavior, with one shared preference writer.
  const learned = useRef(new Set<string>());
  const dismissed = useRef<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(new Set());
  const [recent] = useState(createRecentPicks);
  // Keep actual views across cursor pages for an explicit "show other picks".
  // A normal refresh still uses the existing soft, short-lived recent history.
  const viewed = useRef(new Set<string>());
  const recordPick = useCallback((id: string) => {
    viewed.current.add(id);
    recent.record(id);
  }, [recent]);
  function searchBeyond(plan: RecommendationRequest, events: readonly string[] = []) {
    return search(plan, undefined, [...events, ...viewed.current]);
  }
  function setTaste(taste: Taste) {
    // Explicit changes to interests start a new search. Passive feedback keeps the deck history.
    if (taste.weights !== preferences.current.current.taste.weights) recent.clear();
    void preferences.update({ taste });
  }
  // Happening soon: the same search, events only, beside the main one. Optional: a failure shows nothing.
  const [happening, setHappening] = useState<RecommendationResponse>();
  const [hiddenNudges, setHiddenNudges] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const happeningController = useRef<AbortController | null>(null);
  function refreshHappening(request: RecommendationRequest) {
    happeningController.current?.abort();
    const events = happeningRequest(request);
    if (!events) return;
    const controller = new AbortController();
    happeningController.current = controller;
    api
      .recommend(withTaste(events), controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setHappening(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHappening(undefined);
      });
  }
  /** Hide a nudge for this session (never stored). */
  function hideNudge(id: string) {
    setHiddenNudges((old) => new Set([...old, id]));
  }
  /** Current preferences on fresh searches; frozen cursors remain unchanged. */
  function withTaste(body: RecommendationsBody): RecommendationsBody {
    const offered = areasRef.current;
    if (!("areaId" in body) || !offered) return body;
    return {
      ...body,
      taste: requestTaste(preferences.current.current.taste, offered),
      ...(dismissed.current.length
        ? { dismissedIds: dismissed.current.slice(-MAX_DISMISSED) }
        : {}),
    };
  }
  function learn(
    item: Pick<RecommendationItem, "id" | "interests">,
    signal: Signal,
  ) {
    if (!preferences.ready) return;
    if (
      signal === "not_for_me" &&
      feedbackId(item.id) &&
      !dismissed.current.includes(item.id)
    ) {
      // A frozen cursor or an event response already in flight may still contain the card.
      dismissed.current = [...dismissed.current, item.id].slice(-MAX_DISMISSED);
      setDismissedIds(new Set(dismissed.current));
    }
    const key = `${signal === "unsave" ? "save" : signal}:${item.id}`;
    if (signal === "unsave") {
      if (!learned.current.delete(key)) return;
    } else {
      if (learned.current.has(key)) return;
      learned.current.add(key);
    }
    const current = preferences.current.current.taste;
    const next = learnFrom(current, item.interests, signal);
    if (next !== current) void preferences.update({ taste: next });
  }
  async function search(
    body: RecommendationsBody,
    nextQuery?: RecommendationRequest,
    skip: readonly string[] = [],
  ) {
    if ("areaId" in body) {
      // Carry skips through consecutive alternatives only, never a new plan.
      viewed.current = new Set(skip);
      // A new area or party must never show the previous search's event nudge while loading.
      happeningController.current?.abort();
      setHappening(undefined);
    }
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setBusy(true);
    setError(undefined);
    setResult(undefined);
    const offered = areasRef.current;
    const { query: plan, request } = recent.prepare(withTaste(body));
    if (plan) {
      setQuery(plan);
      const setup = preferences.current.current.setup;
      // Only setup, area selection and applying filters explicitly commit a plan.
      // Trying a walking alternative and refreshing it keep the saved driving preference.
      // Tweaking a shared plan's filters must not replace the person's usual starting point.
      const saveStart = sharedArea.current
        ? plan.areaId !== sharedArea.current || !!plan.origin
        : setup.completed;
      if (nextQuery && saveStart && offered) {
        sharedArea.current = undefined;
        void preferences.update({
          setup: {
            ...setup,
            completed: true,
            areaId: plan.areaId,
            travelMode:
              plan.travelMode ||
              offered.areas.find((area) => area.id === plan.areaId)
                ?.defaultTravelMode,
            originSource: plan.origin ? "device" : "area",
          },
        });
      }
    } else if (nextQuery) setQuery(nextQuery);
    try {
      const data = await api.recommend(skipForSearch(request, skip), controller.signal);
      if (!controller.signal.aborted) {
        setSeenPage(allPicksSeen(request, data.items));
        setResult(data);
        // Leaving the event deck should not immediately promote the same events again.
        if (plan && !skip.length) refreshHappening(plan);
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        const failure = e as RequestError;
        setError(failure);
        if (failure.fields?.some((field) => field.path === "origin")) {
          setSetupNotice(
            "Your location isn’t in this area’s coverage. Choose an area to explore.",
          );
          void preferences.update({
            setup: { ...preferences.current.current.setup, step: "area" },
          });
          setNeedsSetup(true);
        }
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function initialize() {
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    return api
      .areas(controller.signal)
      .then(async (data) => {
        if (controller.signal.aborted) return;
        setAreas(data);
        areasRef.current = data;
        setError(undefined);
        const shared = sharedAreaQuery(
          data,
          typeof document === "undefined" ? undefined : document.location,
        );
        if (shared) {
          sharedArea.current = shared.areaId;
          setNeedsSetup(false);
          void search(shared);
          return;
        }
        const setup = preferences.current.current.setup;
        if (!setup.completed || !data.areas.length) {
          setBusy(false);
          return;
        }
        let origin: RecommendationRequest["origin"];
        let restoredSetup = setup;
        if (setup.originSource === "device") {
          try {
            // Check existing authorization, never show a permission prompt on launch.
            origin = await deviceOrigin(false, controller.signal);
            const area = nearestArea(data.areas, origin);
            if (area) restoredSetup = { ...setup, areaId: area.id };
          } catch (error) {
            if (!controller.signal.aborted) {
              setSetupNotice(
                error instanceof LocationProblem
                  ? error.message
                  : "Choose a starting area.",
              );
              void preferences.update({ setup: { ...setup, step: "nearby" } });
              setNeedsSetup(true);
              setBusy(false);
            }
            return;
          }
        }
        if (controller.signal.aborted) return;
        const first = initialQuery(data, restoredSetup, origin);
        if (!first) {
          setSetupNotice(
            "Your previous area is no longer available. Choose another starting point.",
          );
          void preferences.update({ setup: { ...setup, step: "area" } });
          setNeedsSetup(true);
          setBusy(false);
          return;
        }
        setNeedsSetup(false);
        void search(first, first);
      })
      .catch((error: RequestError) => {
        if (!controller.signal.aborted) {
          setError(error);
          setBusy(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setInitialized(true);
      });
  }
  useEffect(() => {
    return () => {
      searchController.current?.abort();
      loadController.current?.abort();
      happeningController.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (preferences.ready) void initialize();
    // Wait for the stored taste before the first request. Later changes are explicit searches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferences.ready]);
  async function completeSetup(
    areaId: string,
    travelMode: Setup["travelMode"],
    origin?: RecommendationRequest["origin"],
  ) {
    const data = areasRef.current;
    if (!data?.areas.some((area) => area.id === areaId)) return;
    const setup: Setup = {
      version: 1,
      completed: true,
      step: "nearby",
      areaId,
      travelMode,
      originSource: origin ? "device" : "area",
    };
    const first = initialQuery(data, setup, origin);
    if (!first) return;
    await preferences.update({
      setup,
      taste: { ...preferences.current.current.taste, asked: true },
    });
    setSetupNotice(undefined);
    setFirstArrival(true);
    // Setup and result loading are separate. A failed search retries without replaying the wizard.
    void search(first, first);
    setNeedsSetup(false);
  }
  return {
    areas,
    query,
    result,
    error,
    busy,
    search,
    initialize: () => {
      setBusy(true);
      setError(undefined);
      return initialize();
    },
    ...library,
    savedPlan,
    setSavedPlan,
    // The preferences' own storage problem: Saved's retry only retries the saved library.
    tasteError: preferences.error,
    withTaste,
    outing,
    setOuting,
    initialized,
    needsSetup,
    taste: preferences.taste,
    setup: preferences.setup,
    setupNotice,
    updatePreferences: preferences.update,
    completeSetup,
    tasteHydrated: preferences.ready,
    setTaste,
    learn,
    recordPick,
    searchBeyond,
    seenPage,
    firstArrival,
    dismissArrival: () => setFirstArrival(false),
    happening,
    hiddenNudges,
    dismissedIds,
    hideNudge,
  };
}
const Context = createContext<ReturnType<typeof useAppState> | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const state = useAppState();
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export function useApp() {
  const value = useContext(Context);
  if (!value) throw new Error("AppProvider is missing");
  return value;
}
