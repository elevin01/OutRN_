import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type {
  PlaceDetails,
  PlaceFact,
  RecommendationItem,
  RecommendationResponse,
} from "@outrn/contracts";
import { api, demoMode, RequestError } from "../lib/api";
import type { DemoContent } from "../lib/demo-content";
import { departureExpiresAt, isDepartureDeferred, outingStatus, outingTip, unavailable, venueHoursDeadline } from "../lib/outing";
import { readableHours, venueActions } from "../lib/venue-info";
import { usePlanClock } from "../state/plan-clock";
import { ideasForCard } from "../lib/scout";
import {
  ageLabel,
  clock,
  eventVisitHours,
  isExpired,
  planDetails,
  priceLabel,
  safeExternalUrl,
  travelLabel,
} from "../lib/presentation";
import { useApp } from "../state/app";
import { activeGroup, groupsFor } from "../lib/categories";
import { photosFor } from "../lib/photos";
import { representativeForItem, representativePhotos } from "../lib/representative";
import { preferIllustration } from "../lib/photo-selection";
import { LiveMaps } from "./LiveMaps";
import { ActivityProfile } from "./ActivityProfile";
import { ScoutButton } from "./ScoutButton";
import { CategoryStrip } from "./CategoryStrip";
import { Community } from "./Community";
import { ExternalButton } from "./ExternalButton";
import { RequiredNotes } from "./PlaceCard";
import { Sheet } from "./Sheet";
import {
  Button,
  Copy,
  Icon,
  IconButton,
  Loading,
  Panel,
  Problem,
  Screen,
  colors,
  type IconName,
} from "./ui";

export function ActivityExperience({
  placeId,
  item,
  response,
  position,
  onNext,
  atEnd,
  onPrevious,
  onRefresh,
  seenPage,
  onMore,
  walkAction,
  onBack,
  introduction,
  banner,
}: {
  placeId: string;
  item?: RecommendationItem;
  response?: RecommendationResponse;
  position?: number;
  onNext?: () => void;
  atEnd?: boolean;
  onPrevious?: () => void;
  onRefresh?: () => void;
  seenPage?: boolean;
  onMore?: () => void;
  walkAction?: ReactNode;
  onBack?: () => void;
  introduction?: string;
  /** Under the category shortcuts: "Happening soon" on the Now deck. */
  banner?: ReactNode;
}) {
  const {
    saved,
    taste,
    toggleSaved,
    hydrated,
    storageError,
    tasteError,
    setOuting,
    query,
    search,
    initialize,
    areas,
    busy,
    learn,
  } = useApp();
  const [resource, setResource] = useState<{
    id: string;
    hoursCheck: number;
    place?: PlaceDetails;
    error?: RequestError;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<"sources" | "maps">();
  const [linkError, setLinkError] = useState(false);
  const [mode, setMode] = useState<"walk" | "drive" | "transit">(
    item?.timing.travel.mode || "walk",
  );
  const [scrolled, setScrolled] = useState(false);
  const { height, fontScale } = useWindowDimensions();
  const [viewport, setViewport] = useState(height - 80);
  const heroHeight = useRef(viewport);
  const scroll = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  const deadline = response ? departureExpiresAt(response.expiresAt, item) : Infinity;
  const leaveAt = item && response && !response.request.atIsExplicit
    ? Date.parse(item.timing.leaveAt)
    : Infinity;
  const liveVenue = item?.kind === "venue" && response && !response.request.atIsExplicit && !demoMode;
  const delayedVenue = liveVenue && leaveAt > Date.parse(response.asOf);
  const cached = resource?.id === placeId ? resource : undefined;
  const hours = cached?.place?.hoursNow;
  const opening = hours?.state === "closed" && hours.opensAt ? Date.parse(hours.opensAt) : Infinity;
  // Keep the last check after new details replace the original opening timestamp.
  const checked = cached && cached.hoursCheck >= leaveAt ? cached.hoursCheck : 0;
  const arrival = liveVenue && (delayedVenue || opening <= Date.parse(item.timing.arriveAt))
    ? Date.parse(item.timing.arriveAt)
    : Infinity;
  const hoursDeadline = liveVenue && (delayedVenue || checked)
    ? venueHoursDeadline(item, cached?.place)
    : Infinity;
  const { now, focused, refreshClock } = usePlanClock(
    hoursDeadline,
    leaveAt,
    opening,
    arrival,
    deadline,
    response ? Date.parse(response.expiresAt) : Infinity,
  );
  const hoursCheck = liveVenue ? Math.max(
    checked,
    delayedVenue && now >= leaveAt ? leaveAt : 0,
    opening >= leaveAt && now >= opening ? opening : 0,
    now >= arrival ? arrival : 0,
  ) : 0;
  const current = cached?.hoursCheck === hoursCheck ? cached : undefined;
  const place = current?.place;
  const error = current?.error;
  const name = item?.name || place?.name || "Activity";
  const photoPlaceName = item?.placeName || name;
  const category = item?.category || place?.category;
  const zone = response?.area.timezone || place?.timezone || "America/New_York";
  // Keep the inline check: Metro removes this module, its fictional posts, and all four
  // static photo requires from production exports. Imported demoMode cannot do that.
  /* eslint-disable @typescript-eslint/no-require-imports -- A static import would bundle demo assets in production. */
  const demo: DemoContent | undefined =
    process.env.EXPO_PUBLIC_DEMO_MODE === "true"
      ? (
          require("../lib/demo-content") as typeof import("../lib/demo-content")
        ).getDemoContent(category?.id || "")
      : undefined;
  /* eslint-enable @typescript-eslint/no-require-imports */
  const cannotDepart = !demoMode && now >= deadline;
  const needsTimeCheck = cannotDepart && response && !isExpired(response, now);
  const expired = cannotDepart && !(needsTimeCheck && response.request.atIsExplicit);
  // The place's own photos (the card's at once, the details' once loaded); else its stand-ins: an
  // aerial photo of its spot and representative ones, each labelled as what it is.
  const representative = useMemo(() => item
    ? representativeForItem(item, response?.items)
    : representativePhotos(place?.category.id ?? "", undefined, place), [item, response?.items, place]);
  const preferRepresentative = item ? preferIllustration(item) : place ? preferIllustration(place) : false;
  const aerial = item?.aerial ?? place?.aerial ?? null;
  const photos = useMemo(
    () =>
      photosFor(
        photoPlaceName,
        category?.label || "place",
        item?.photos.length ? item.photos : place?.photos,
        representative,
        (uri) => ({ uri }),
        { aerial, categoryId: category?.id, preferRepresentative },
      ),
    [photoPlaceName, category?.label, category?.id, item?.photos, place?.photos, representative, aerial, preferRepresentative],
  );
  // When none of the place's own photos loads: its stand-ins, labelled as such.
  const fallback = useMemo(
    () =>
      photosFor(
        photoPlaceName,
        category?.label || "place",
        undefined,
        representative,
        (uri) => ({ uri }),
        { aerial, categoryId: category?.id, preferRepresentative },
      ),
    [photoPlaceName, category?.label, category?.id, representative, aerial, preferRepresentative],
  );
  // Only Now owns this search. Saved and Happening have their own responses.
  const groups = useMemo(
    () =>
      areas
        ? groupsFor(areas.filters.categories, areas.limits.maxCategories)
        : [],
    [areas],
  );
  const strip =
    onRefresh && item && response && query && groups.length > 1 ? (
      <CategoryStrip
        groups={groups}
        active={activeGroup(groups, query.categories)}
        disabled={busy}
        onSelect={(g) => {
          const { categories: _previous, ...rest } = query;
          void search(
            g.categories.length ? { ...rest, categories: g.categories } : rest,
          );
        }}
      />
    ) : undefined;
  const status =
    item && response && !expired
      ? outingStatus(item, response, place, demoMode ? Date.parse(response.asOf) : now, hoursCheck)
      : undefined;
  const closed = unavailable(place) || status === "Closed now";
  const tip = item && !expired && !closed ? outingTip(item) : undefined;
  // A Save can change the ranking. Hold the revealed set until the card changes.
  const [revealed, setRevealed] = useState<{
    item: RecommendationItem;
    ideas: string[];
    index: number;
  }>();
  const selection = revealed && revealed.item === item ? revealed : undefined;
  const ideas = useMemo(
    () =>
      item && response && !closed && !expired
        ? (selection?.ideas ?? ideasForCard(item, response, { taste, saved }))
        : [],
    [item, response, taste, saved, closed, expired, selection],
  );
  const ideaIndex = selection?.index ?? 0;
  const planNow = response && (demoMode || response.request.atIsExplicit)
    ? Date.parse(response.asOf)
    : now;
  const deferred = isDepartureDeferred(status);
  const needsFreshOptions = (delayedVenue || hoursCheck > 0) && !status && !!(place || error);
  // An older event response can still say to leave now for a much later start.
  const premature = deferred && item?.kind === "event" && Date.parse(item.timing.leaveAt) <= planNow;
  const plan = planDetails(item, mode, expired || closed || premature, planNow);
  const afterDismiss = onNext || (item?.kind === "event" ? onBack : undefined);
  const directions =
    place?.actions.directionsUrls[mode] ||
    (item?.timing.travel.mode === mode
      ? item.actions.directionsUrl
      : undefined);
  const goMaps = () => {
    if (!demoMode && Date.now() >= deadline) {
      refreshClock();
      return;
    }
    setLinkError(false);
    const safe = directions && safeExternalUrl(directions);
    if (safe) void Linking.openURL(safe).catch(() => setLinkError(true));
  };
  const maps = () => {
    if (demoMode || (item && status !== "Ready now") || closed || expired)
      setSheet("maps");
    else goMaps();
  };
  const refresh = () => {
    if (onRefresh) onRefresh();
    else setAttempt((a) => a + 1);
  };
  const findFresh = () => {
    if (query) void search(query);
    else void initialize();
    router.replace("/");
  };
  useEffect(() => {
    if (expired) return;
    const controller = new AbortController();
    api
      .place(placeId, controller.signal)
      .then((place) => {
        if (!controller.signal.aborted) setResource({ id: placeId, hoursCheck, place });
      })
      .catch((error: RequestError) => {
        if (!controller.signal.aborted) setResource({ id: placeId, hoursCheck, error });
      });
    return () => controller.abort();
  }, [placeId, attempt, expired, hoursCheck]);
  const start = () => {
    if (!item || !response || !place || closed || !status || deferred) return;
    const tappedAt = Date.now();
    if (!demoMode && (tappedAt >= deadline ||
      (liveVenue && outingStatus(item, response, place, tappedAt, hoursCheck) !== status))) {
      refreshClock();
      return;
    }
    setOuting({
      item,
      place: {
        address: place.address,
        ageLimit: place.ageLimit,
        photos: place.photos,
        contact: place.contact,
      },
      origin: response.request.origin,
      originIsDefault: response.request.originIsDefault,
      status,
      plannedFor: response.request.atIsExplicit ? response.asOf : undefined,
      idea: ideas[ideaIndex],
      timezone: zone,
      expiresAt: response.expiresAt,
      arrived: false,
    });
    learn(item, "go");
    router.push("/outing");
  };
  // Happening and individual place routes can outlive the Now deck. Replace
  // the entire stale card, including event times, drawer and venue conditions.
  if (expired)
    return (
      <Screen>
        <Panel warm>
          <Copy accessibilityRole="alert">
            {needsTimeCheck
              ? (item?.kind === "event" ? "This event needs a fresh time check." : "This visit needs a fresh time check.")
              : "This recommendation has expired."}
          </Copy>
          {needsTimeCheck && onNext && <Button label={atEnd ? "Try something else" : "Next activity"} onPress={onNext} />}
          <Button label="Find fresh options" onPress={onRefresh ?? findFresh} />
          {onBack && <Button label="Back" secondary onPress={onBack} />}
        </Panel>
      </Screen>
    );
  const layout = (e: LayoutChangeEvent) =>
    setViewport(e.nativeEvent.layout.height);
  // A ticket or timed visit may cost more than ordinary admission. Even an
  // unknown outing price takes precedence over the venue's usual rate.
  const facts = place?.facts.filter((f) => !item || f.attribute !== "price") ?? [];
  // Keep source and conflict notices for the venue rate behind a visit.
  const sources = item?.kind === "venue" ? place?.facts ?? [] : facts;
  const actions = venueActions(place, item);
  const price = item?.price ?? place?.price;
  const reported = facts.some((f) => f.provenance.evidence === "reported");
  const menu = facts.find((f) => f.attribute === "menu_preview");
  const visibleFacts = facts.filter((f) => f !== menu && f.attribute !== "outing_tip" &&
    !(f.attribute === "business_status" && place?.status === "operating" &&
      !f.provenance.conflict && !f.provenance.dueForRecheck));
  return (
    <View style={styles.root} onLayout={layout}>
      {focused && <StatusBar style={scrolled ? "dark" : "light"} />}
      <ScrollView
        ref={scroll}
        testID="activity-stream"
        directionalLockEnabled
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 180)}
        scrollEventThrottle={32}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={refresh}
            tintColor="white"
          />
        }
      >
        <View
          onLayout={(e) => {
            heroHeight.current = e.nativeEvent.layout.height;
          }}
        >
          <ActivityProfile
            introduction={introduction}
            key={placeId}
            item={item}
            place={place}
            name={name}
            category={category?.label || "Loading"}
            area={response?.area.name || "OutRN"}
            timezone={zone}
            photos={photos}
            fallback={fallback}
            strip={
              strip || banner ? (
                <>
                  {strip}
                  {banner}
                </>
              ) : undefined
            }
            height={viewport}
            saved={saved.some((p) => p.id === placeId)}
            saveDisabled={!hydrated || !category}
            mapsDisabled={cannotDepart || !directions || !safeExternalUrl(directions)}
            onSave={() => {
              if (!category) return;
              if (item)
                learn(
                  item,
                  saved.some((p) => p.id === placeId) ? "unsave" : "save",
                );
              toggleSaved({
                id: placeId,
                name: place?.name || name,
                category: category.id,
              });
            }}
            onMaps={maps}
            status={status}
            scout={
              item && ideas.length ? (
                <ScoutButton
                  key={item?.id}
                  ideas={ideas}
                  index={ideaIndex}
                  onReveal={() =>
                    setRevealed({ item, ideas, index: ideaIndex })
                  }
                  onNext={() =>
                    setRevealed({
                      item,
                      ideas,
                      index: (ideaIndex + 1) % ideas.length,
                    })
                  }
                />
              ) : undefined
            }
            onStart={status === "Ready now" ? start : undefined}
            onNext={onNext}
            atEnd={atEnd}
            onBack={onBack}
            onDetails={() =>
              scroll.current?.scrollTo({
                y: heroHeight.current - insets.top - 68,
                animated: true,
              })
            }
          />
        </View>
        <View style={styles.section} testID="before-you-go">
          <View style={styles.row}>
            <Copy accessibilityRole="header" style={styles.heading}>
              Before you go
            </Copy>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View sources"
              onPress={() => setSheet("sources")}
              style={styles.sources}
            >
              <Icon name="info" size={15} color={colors.green} />
              <Copy style={styles.label}>Sources</Copy>
            </Pressable>
          </View>
          {!!place?.address && <Copy style={styles.strong}>{place.address}</Copy>}
          {!closed && place?.hoursNow.summary && (
            <Copy style={styles.strong}>
              {place.facts.find((f) => f.attribute === "opening_hours")?.provenance.evidence === "estimate" ? "Estimated · " : ""}
              {place.hoursNow.summary}
            </Copy>
          )}
          {!!place?.liveMaps?.length && <LiveMaps key={placeId} listings={place.liveMaps} />}
          {(storageError || tasteError) && (
            <Copy accessibilityRole="alert">{storageError ?? tasteError}</Copy>
          )}
          {linkError && (
            <Copy accessibilityRole="alert">
              Couldn’t open Maps. Please try again.
            </Copy>
          )}
          {closed && (
            <Panel warm>
              <Copy>
                {status === "Closed now"
                  ? place?.hoursNow.summary || "This place is closed right now."
                  : "This place is no longer listed as operating."}
              </Copy>
              <Button label="Find fresh options" onPress={findFresh} />
            </Panel>
          )}
          {response?.request.atIsExplicit && (
            <Copy style={styles.sub}>
              For{" "}
              {new Date(response.asOf).toLocaleDateString("en-US", {
                timeZone: zone,
                month: "short",
                day: "numeric",
              })}{" "}
              at {clock(response.asOf, zone)}.
            </Copy>
          )}
          {needsTimeCheck && (
            <Copy accessibilityRole="alert">
              {item?.kind === "event" ? "This event needs a fresh time check." : "This visit needs a fresh time check."}
            </Copy>
          )}
          {item && (
            <>
              {status && !closed && <Copy style={styles.admission}>{status}</Copy>}
              <RequiredNotes item={item} />
              {!!tip && <Copy>{tip}</Copy>}
              {/* What to expect at the arrival, in the API's words: the crowd, a wait, the weather. */}
              {item.conditions.map((c, i) => (
                <Copy key={`${c.kind}-${i}`} style={styles.sub}>
                  {c.text}
                </Copy>
              ))}
            </>
          )}
          {item?.event && (
            <Copy>
              {eventVisitHours(item.event, zone, item.callToAction) ?? (
                <>
                  {Date.parse(item.event.startsAt) <= planNow ? "Started" : "Starts"}{" "}
                  {clock(item.event.startsAt, zone)}
                  {item.event.endsAt ? ` · Ends ${clock(item.event.endsAt, zone)}` : ""}
                  {item.event.entryCutoffAt ? ` · Last entry ${clock(item.event.entryCutoffAt, zone)}` : ""}
                </>
              )}
            </Copy>
          )}
          {error ? (
            <Problem
              message={error.message}
              retry={
                error.retryable ? () => setAttempt((a) => a + 1) : undefined
              }
            />
          ) : !place ? (
            <Loading label="Getting the details…" />
          ) : (
            <>
              {menu && (
                <View style={styles.menu}>
                  <Fact fact={menu} />
                  <Copy style={styles.caption}>Listed per item. Prices and availability can change.</Copy>
                </View>
              )}
              <View style={styles.grid}>
                {visibleFacts.map((fact, i) => (
                  <View
                    key={`${fact.attribute}-${i}`}
                    style={[styles.fact, (fontScale > 1.15 || fact.attribute.endsWith("_hours") ||
                      fact.value.length > 48) && styles.wideFact]}
                  >
                    <Fact fact={fact} />
                  </View>
                ))}
                {price && price.kind !== "unknown" && !facts.some((f) => f.attribute === "price") && (
                  <View
                    style={[styles.fact, fontScale > 1.15 && styles.wideFact]}
                  >
                    <FactValue
                      icon="tag"
                      label="Price"
                      value={priceLabel(price)}
                    />
                  </View>
                )}
              </View>
              {place.ageLimit && (
                <Copy style={styles.admission}>{ageLabel(place.ageLimit)}</Copy>
              )}
              {reported && (
                <Copy style={styles.caption}>Visitor reports describe that visit. Conditions can change.</Copy>
              )}
            </>
          )}
          {actions.length > 0 && (
            <View style={styles.actions}>
              {actions.map((action) => (
                <View key={action.url} style={styles.action}>
                  <ExternalButton {...action} />
                </View>
              ))}
            </View>
          )}
        </View>
        {demo && <Community demo={demo} />}
        <View style={styles.section}>
          <Copy accessibilityRole="header" style={styles.heading}>
            Getting there
          </Copy>
          <View style={styles.modes}>
            {(
              [
                ["walk", "Walk"],
                ["drive", "Drive"],
                ["transit", "Transit"],
              ] as const
            ).map(([value, label]) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{
                  selected: mode === value,
                  disabled: !place && value !== mode,
                }}
                disabled={!place && value !== mode}
                onPress={() => setMode(value)}
                style={[
                  styles.mode,
                  mode === value && { backgroundColor: colors.sage },
                ]}
              >
                <Copy style={styles.label}>{label}</Copy>
              </Pressable>
            ))}
          </View>
          <Copy style={styles.travel}>
            {item && mode === item.timing.travel.mode
              ? travelLabel(item)
              : "Check in Maps"}
          </Copy>
          <Copy style={styles.sub}>
            {response?.request.originIsDefault !== false
              ? "From the area center, not your phone’s location."
              : "From your chosen starting point."}
          </Copy>
          {item?.timing.travel.isEstimate &&
            mode === item.timing.travel.mode && (
              <Copy style={styles.caption}>
                Estimated travel time. Check the route before leaving.
              </Copy>
            )}
          {mode === "drive" && (plan?.parking || plan?.parkingMinutes != null) && (
            <View style={styles.grid}>
              <View style={styles.fact}>
                <FactValue
                  icon="map-pin"
                  label={plan?.parking ? "Nearby parking" : "Parking"}
                  value={plan?.parking || "Not confirmed"}
                  detail={
                    plan?.parkingMinutes != null
                      ? `Travel estimate includes ${plan.parkingMinutes} min for parking. Spaces aren’t guaranteed.`
                      : "Availability not reported"
                  }
                />
              </View>
            </View>
          )}
          <Button
            label="Open directions"
            secondary
            icon="arrow-up-right"
            disabled={cannotDepart || !directions}
            onPress={maps}
          />
        </View>
        <View style={styles.section}>
          <Copy accessibilityRole="header" style={styles.heading}>
            Your plan
          </Copy>
          {item && plan ? (
            <>
              <Copy style={styles.sub}>
                Based on leaving at {clock(item.timing.leaveAt, zone)}.
              </Copy>
              {plan.steps.map((text, index) => (
                <View key={index} style={styles.step}>
                  <Copy style={styles.stepNumber}>{index + 1}</Copy>
                  <View style={styles.stepCopy}>
                    <Copy style={styles.strong}>{text}</Copy>
                  </View>
                </View>
              ))}
              {plan.visit && <Copy>{plan.visit}</Copy>}
            </>
          ) : (
            <Copy style={styles.sub}>
              {item && !closed && !premature
                ? "Change the travel mode in Plans & preferences to update your timing."
                : "Refresh your options for current timing."}
            </Copy>
          )}
          <Copy style={styles.sub}>Check the hours and admission first.</Copy>
          {response?.request.backBy && (
            <Copy>
              Your return deadline: {clock(response.request.backBy, zone)}.
            </Copy>
          )}
          {item?.callToAction === "book" && (
            <Copy style={styles.admission}>
              Book with the venue before leaving. OutRN hasn’t reserved
              anything.
            </Copy>
          )}
          {deferred ? null : item && !closed && !cannotDepart && !needsFreshOptions ? (
            <Button
              label="Start this outing"
              icon="arrow-up-right"
              disabled={!place || !status}
              onPress={start}
            />
          ) : (
            <Button label="Find fresh options" onPress={findFresh} />
          )}
        </View>
        <View style={styles.section}>
          {onNext && (
            <Button
              secondary
              label={atEnd ? "Try something else" : "See the next activity"}
              icon={atEnd ? "shuffle" : "arrow-right"}
              onPress={onNext}
            />
          )}
          {afterDismiss && item && (
            <Button
              secondary
              label="Not for me"
              icon="thumbs-down"
              onPress={() => {
                // Less of this kind of thing, and not this one again this session.
                learn(item, "not_for_me");
                afterDismiss();
              }}
            />
          )}
          {onPrevious && (
            <Button secondary label="Previous activity" onPress={onPrevious} />
          )}
          {onRefresh && item && !closed && !seenPage && (
            <Button secondary label="Find fresh options" onPress={onRefresh} />
          )}
          {onMore && !closed && (
            <Button secondary label="See more options" onPress={onMore} />
          )}
          <Button
            secondary
            label="Plans & preferences"
            icon="sliders"
            onPress={() => router.push("/filters")}
          />
          {position && <Copy style={styles.caption}>Activity {position}</Copy>}
          {response?.insufficient && (
            <>
              <Copy>
                {response.insufficient.found}{" "}
                {response.insufficient.found === 1
                  ? "activity fits"
                  : "activities fit"}{" "}
                this search.
              </Copy>
              {walkAction}
              {response.insufficient.relaxations
                .filter((r) => !walkAction || r.code !== "walk_instead")
                .map((r) => (
                  <Copy key={r.code} style={styles.sub}>
                    {r.text} · {r.admits} more
                  </Copy>
                ))}
            </>
          )}
          <Copy style={styles.caption}>
            {[
              ...new Set([
                ...(response?.attributions || []),
                ...(place?.attributions || []),
              ]),
            ].join(" · ")}
            {demo
              ? " · Illustrative photos: Unsplash"
              : photos.some((p) => p.kind === "representative")
                ? ` · Representative photos: ${[...new Set(photos.filter((p) => p.kind === "representative").map((p) => p.credit))].join("; ")}`
                : ""}
          </Copy>
        </View>
      </ScrollView>
      {scrolled && (
        <View style={[styles.context, { paddingTop: insets.top + 8 }]}>
          <View style={{ flex: 1 }}>
            <Copy style={styles.strong}>{name}</Copy>
            <Copy style={styles.caption}>Details & community</Copy>
          </View>
          <IconButton
            name="arrow-up"
            label="Back to activity photo"
            onPress={() => scroll.current?.scrollTo({ y: 0, animated: true })}
          />
        </View>
      )}
      <Sheet
        title={sheet === "sources" ? "Sources" : "Before you head out"}
        visible={!!sheet}
        close={() => setSheet(undefined)}
      >
        {sheet === "sources" ? (
          <>
            {demoMode && (
              <Copy style={styles.admission}>
                Demo sources from invented fixtures.
              </Copy>
            )}
            {sources.map((f, i) => (
              <View style={styles.sourceRow} key={`${f.attribute}-${i}`}>
                <Copy style={styles.strong}>{f.label}</Copy>
                <Copy>
                  {f.provenance.sources.map((s) => s.label).join(" · ") ||
                    "No source available"}
                </Copy>
                <Copy style={styles.caption}>{f.provenance.summary}</Copy>
                {f.provenance.conflict && (
                  <Copy style={styles.admission}>
                    Sources disagree. Check with the venue.
                  </Copy>
                )}
                {f.provenance.dueForRecheck && (
                  <Copy style={styles.admission}>Due for another check.</Copy>
                )}
              </View>
            ))}
            {!sources.length && (
              <Copy>
                {error
                  ? "Sources couldn’t be loaded. Try the details again."
                  : place
                    ? "No matching sources are available for this outing."
                    : "Sources are loading with the place details."}
              </Copy>
            )}
            <Copy style={styles.caption}>
              A source retrieval is not a verification. Estimates and visitor
              reports may have changed.
            </Copy>
            <Copy style={styles.caption}>
              {place?.attributions.join(" · ")}
            </Copy>
          </>
        ) : (
          <>
            {demoMode ? (
              <Copy>
                These are invented places. In the live app, Maps opens
                directions to the selected activity.
              </Copy>
            ) : (
              <>
                {item && (
                  <>
                    {status && <Copy style={styles.admission}>{status}</Copy>}
                    <RequiredNotes item={item} />
                  </>
                )}
                {closed ? (
                  <Button
                    label="Find fresh options"
                    onPress={() => {
                      setSheet(undefined);
                      findFresh();
                    }}
                  />
                ) : (
                  <>
                    {item?.callToAction === "book" && (
                      <Copy>
                        Confirm your booking with the venue. OutRN hasn’t
                        reserved anything.
                      </Copy>
                    )}
                    {item?.actions.websiteUrl && (
                      <ExternalButton
                        url={item.actions.websiteUrl}
                        label={
                          item.callToAction === "book"
                            ? "Check booking on website"
                            : "Venue website"
                        }
                      />
                    )}
                    <Button
                      label="Continue to Maps"
                      disabled={cannotDepart || !directions}
                      onPress={goMaps}
                    />
                    {linkError && (
                      <Copy accessibilityRole="alert">
                        Couldn’t open Maps. Please try again.
                      </Copy>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </Sheet>
    </View>
  );
}
function Fact({ fact }: { fact: PlaceFact }) {
  const prefix =
    fact.provenance.evidence === "estimate"
      ? "Estimate"
      : fact.provenance.evidence === "reported"
        ? "Reported"
        : undefined;
  return (
    <FactValue
      icon={
        fact.attribute === "opening_hours"
          ? "clock"
          : fact.attribute === "price"
            ? "tag"
            : "info"
      }
      label={fact.label}
      value={fact.attribute.endsWith("_hours")
        ? fact.provenance.evidence === "missing" ? "Hours unavailable · check before leaving" : readableHours(fact.value)
        : fact.value}
      detail={[
        prefix,
        fact.provenance.evidence !== "missing" && fact.detail,
        fact.provenance.freshness,
        fact.provenance.conflict ? "Sources disagree" : null,
        fact.provenance.dueForRecheck ? "Due for a recheck" : null,
      ]
        .filter(Boolean)
        .join(" · ")}
    />
  );
}
function FactValue({
  icon,
  label,
  value,
  detail,
}: {
  icon: IconName;
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <>
      <View style={styles.factLabel}>
        <Icon name={icon} size={18} color={colors.green} />
        <Copy style={styles.sub}>{label}</Copy>
      </View>
      <Copy style={styles.strong}>{value}</Copy>
      {!!detail && <Copy style={styles.caption}>{detail}</Copy>}
    </>
  );
}
const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    backgroundColor: colors.paper,
  },
  section: {
    padding: 24,
    gap: 16,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  heading: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  label: { fontSize: 13, lineHeight: 19, fontWeight: "500" },
  sub: { fontSize: 13, lineHeight: 20, color: colors.muted },
  caption: { fontSize: 12, lineHeight: 18, color: colors.muted },
  strong: { fontSize: 15, lineHeight: 22, fontWeight: "600" },
  sources: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: colors.sage,
  },
  menu: { padding: 16, borderRadius: 18, gap: 8, backgroundColor: colors.sage },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { flexGrow: 1, flexBasis: 148 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 20 },
  fact: { flexBasis: "44%", flexGrow: 1, gap: 5 },
  wideFact: { flexBasis: "100%" },
  factLabel: { flexDirection: "row", gap: 8, alignItems: "center" },
  admission: {
    color: colors.accent,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: "500",
  },
  modes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  mode: {
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
  },
  travel: { fontSize: 24, lineHeight: 30, fontWeight: "600" },
  step: { flexDirection: "row", gap: 14 },
  stepNumber: {
    width: 32,
    height: 32,
    lineHeight: 32,
    textAlign: "center",
    backgroundColor: colors.sage,
    borderRadius: 16,
  },
  stepCopy: { flex: 1, gap: 3 },
  context: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    padding: 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  sourceRow: {
    gap: 6,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
