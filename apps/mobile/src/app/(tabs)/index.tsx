import { useCallback, useState, type ReactNode } from "react";
import { router, useFocusEffect } from "expo-router";
import type { RecommendationResponse } from "@outrn/contracts";
import { useApp } from "../../state/app";
import {
  Button,
  Copy,
  Heading,
  IconButton,
  Loading,
  Panel,
  Problem,
  Row,
  Screen,
  s,
} from "../../components/ui";
import { Wordmark } from "../../components/Wordmark";
import { ActivityExperience } from "../../components/ActivityExperience";
import { EventsOnlyPill, HappeningPill } from "../../components/HappeningPill";
import { deckSelection, longerWindow, twoHourAlternative, walkingAlternative } from "../../lib/recent-picks";
import { eventFilter, happeningSoon } from "../../lib/happening";
import { demoMode } from "../../lib/api";
import { isExpired } from "../../lib/presentation";
import { departureExpiresAt } from "../../lib/outing";
import { usePlanClock } from "../../state/plan-clock";
import { FirstPickLoading } from "../../components/OnboardingChrome";

export default function NowScreen() {
  const {
    areas,
    query,
    result,
    busy,
    error,
    search,
    initialize,
    firstArrival,
    dismissArrival,
    happening,
    hiddenNudges,
    dismissedIds,
    hideNudge,
  } = useApp();
  const [backPage, setBackPage] = useState<string>();
  const { now, refreshClock } = usePlanClock(
    result ? Date.parse(result.expiresAt) : Infinity,
    ...(happening?.items.map((item) => departureExpiresAt(happening.expiresAt, item)) ?? []),
  );
  const refresh = () => {
    dismissArrival();
    setBackPage(undefined);
    if (query) void search(query);
    else void initialize();
  };
  const expired = result && !demoMode && isExpired(result, now);
  if (busy && firstArrival) return <FirstPickLoading />;
  // Happening soon: an event starting within two hours, one this person loves first; not one already
  // on the shortlist, and not one hidden this session.
  const happeningNow = demoMode && happening ? Date.parse(happening.asOf) : now;
  const nudge = happeningSoon(
    happening && {
      ...happening,
      items: happening.items.filter(
        (i) =>
          !hiddenNudges.has(i.id) &&
          !dismissedIds.has(i.id) &&
          !result?.items.some((r) => r.id === i.id),
      ),
    },
    happeningNow,
  );
  if (!busy && !error && result && !expired && areas?.areas.length)
    return (
      <ActivityDeck
        key={`${result.requestId}:${result.page.offset}`}
        result={result}
        refresh={refresh}
        startAtEnd={backPage === `${result.requestId}:${result.page.offset}`}
        banner={
          nudge && happening ? (
            <HappeningPill
              item={nudge}
              timezone={happening.area.timezone}
              now={happeningNow}
              onOpen={() => {
                if (!demoMode && Date.now() >= departureExpiresAt(happening.expiresAt, nudge)) {
                  refreshClock();
                  return;
                }
                router.push({
                  pathname: "/happening",
                  params: { id: nudge.id },
                });
              }}
              onHide={() => hideNudge(nudge.id)}
            />
          ) : undefined
        }
        page={(cursor, backwards) => {
          setBackPage(
            backwards
              ? `${result.requestId}:${Math.max(0, result.page.offset - result.page.size)}`
              : undefined,
          );
          void search({ cursor });
        }}
      />
    );
  return (
    <Screen>
      <Row style={s.between}>
        <Wordmark />
        <IconButton
          name="sliders"
          label="Plans & preferences"
          onPress={() => router.push("/filters")}
        />
      </Row>
      {busy ? (
        <Loading label="Finding nearby activities…" />
      ) : error ? (
        <Problem
          message={error.message}
          retry={
            error.retryable || error.code.startsWith("CURSOR_")
              ? () => {
                  // The cursor may carry skips for just the previous search.
                  const retry = query ?? error.restart;
                  if (retry) void search(retry);
                  else void initialize();
                }
              : undefined
          }
          label={
            error.code.startsWith("CURSOR_")
              ? "Find fresh options"
              : "Try again"
          }
        />
      ) : expired ? (
        <Panel warm>
          <Heading>Find something for now</Heading>
          <Copy>
            These recommendations have expired. Refresh before heading out.
          </Copy>
          <Button label="Find fresh options" onPress={refresh} />
        </Panel>
      ) : (
        <Panel>
          <Heading>More places soon</Heading>
          <Copy>There are no supported areas yet.</Copy>
          <Button label="Check again" onPress={refresh} />
        </Panel>
      )}
    </Screen>
  );
}
function ActivityDeck({
  result,
  startAtEnd,
  page,
  refresh,
  banner,
}: {
  result: RecommendationResponse;
  startAtEnd: boolean;
  page: (cursor: string, backwards: boolean) => void;
  refresh: () => void;
  banner?: ReactNode;
}) {
  const {
    firstArrival, dismissArrival, recordPick, seenPage, dismissedIds, query, search, searchBeyond, areas,
  } = useApp();
  const [selected, setSelected] = useState<string | null>();
  const { items, index, item } = deckSelection(result.items, dismissedIds, selected, startAtEnd);
  // The deck can update behind another tab. Count only the card visible on Now.
  useFocusEffect(
    useCallback(() => {
      if (item) recordPick(item.id);
    }, [item, recordPick]),
  );
  const previous =
    index > 0
      ? () => setSelected(items[index - 1]!.id)
      : result.page.prevCursor
        ? () => page(result.page.prevCursor!, true)
        : undefined;
  const next = () => {
    dismissArrival();
    if (index < items.length - 1) setSelected(items[index + 1]!.id);
    else if (result.page.nextCursor) page(result.page.nextCursor, false);
    else setSelected(null);
  };
  const more = result.page.nextCursor;
  const finished = !item && !more && result.items.length > 0;
  const includePlaces = query?.eventsOnly
    ? () => {
        dismissArrival();
        const mixed = eventFilter(query, false);
        if (finished) void searchBeyond(mixed);
        else void search(mixed);
      }
    : undefined;
  const noEvents = !!includePlaces && !result.items.length && !more;
  const emptyMood = !result.items.length && !more && query?.mood
    ? areas?.filters.moods.find((option) => option.id === query.mood)?.label
    : undefined;
  const walk = walkingAlternative(query, result);
  const longer = twoHourAlternative(query, result);
  const extraTime = finished && !walk && !includePlaces && query && areas
    ? longerWindow(query, result.request, areas.filters.windows)
    : undefined;
  const alternative = walk ?? longer ?? extraTime;
  const action = alternative ? (
    <Button
      label={alternative.label}
      onPress={() => {
        dismissArrival();
        if (finished) void searchBeyond(alternative.request);
        else void search(alternative.request);
      }}
    />
  ) : undefined;
  const intro = seenPage
    ? more
      ? "You’ve seen these picks. See more options below."
      : "You’ve seen these picks. Try a different time or area."
    : firstArrival
      ? "Here’s a good place to start."
      : undefined;
  if (item)
    return (
      <ActivityExperience
        introduction={index === 0 && result.page.offset === 0 ? intro : undefined}
        seenPage={seenPage}
        onMore={
          seenPage && more && index < items.length - 1
            ? () => page(more, false)
            : undefined
        }
        key={item.id}
        placeId={item.placeId}
        item={item}
        response={result}
        walkAction={action}
        position={result.page.offset + result.items.indexOf(item) + 1}
        onPrevious={previous}
        onNext={next}
        atEnd={index === items.length - 1 && !more}
        onRefresh={refresh}
        banner={
          includePlaces ? <EventsOnlyPill onClear={includePlaces} /> : banner
        }
      />
    );
  return (
    <Screen>
      <Heading>
        {noEvents
          ? "No events fit this plan"
          : items.length
            ? "Nothing catch your eye?"
            : result.items.length
              ? "You’ve passed on these picks."
              : walk
                ? "Nothing fits by car"
                : longer
                  ? "No free options fit in an hour"
                  : emptyMood
                    ? `Nothing fits your ${emptyMood} mood right now`
                    : "Let’s try a little differently."}
      </Heading>
      <Copy>
        {noEvents
          ? "Try a different time or area, or include places with the same filters."
          : finished && includePlaces
            ? "That’s all the events for this plan. Try nearby places with the same time and budget."
            : walk
              ? "Keep your time and filters. See what fits on foot."
              : longer || extraTime
                ? "Got more time? Try a longer outing with the same budget."
                : more
                  ? "There are more options in this search."
                  : "Try a different time, budget, or area."}
      </Copy>
      {action}
      {includePlaces && (
        <Button
          label="Include places"
          onPress={includePlaces}
          secondary={!!alternative || !!more}
        />
      )}
      {!items.length && more && (
        <Button label="See more options" onPress={() => page(more, false)} />
      )}
      {emptyMood && query ? (
        <Button
          label="Clear mood"
          onPress={() => {
            dismissArrival();
            void search({ ...query, mood: undefined });
          }}
          secondary={!!alternative || noEvents}
        />
      ) : !result.items.length && !seenPage && !more && (
        <Button
          label="Find fresh options"
          onPress={refresh}
          secondary={!!alternative || noEvents}
        />
      )}
      <Button
        label={finished ? "Change my plan" : "Plans & preferences"}
        secondary={!!alternative || !!includePlaces || !finished}
        onPress={() => router.push("/filters")}
      />
      <Button
        label="Try another area"
        secondary
        onPress={() => router.push("/areas")}
      />
      {previous && (
        <Button label="Previous activity" onPress={previous} secondary />
      )}
      {result.insufficient?.relaxations
        .filter((r) =>
          r.code !== "try_two_hours" &&
          (!longer || r.code !== "more_time") &&
          (!walk || r.code !== "walk_instead"),
        )
        .map((r) => (
          <Copy key={r.code}>
            {r.text} · {r.admits} more
          </Copy>
        ))}
      <Copy style={s.muted}>{result.attributions.join(" · ")}</Copy>
    </Screen>
  );
}
