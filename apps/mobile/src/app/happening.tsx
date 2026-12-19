import { useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import type { RecommendationResponse } from "@outrn/contracts";
import { api, RequestError } from "../lib/api";
import { eventCards, nextEventPage } from "../lib/happening";
import { deckSelection } from "../lib/recent-picks";
import { useApp } from "../state/app";
import { ActivityExperience } from "../components/ActivityExperience";
import { Button, Copy, Heading, Loading, Problem, Screen } from "../components/ui";

const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

export default function HappeningScreen() {
  const { happening } = useApp();
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (!happening)
    return (
      <Screen>
        <Heading>Nothing on right now</Heading>
        <Copy>Try a different time or area on Now.</Copy>
        <Button label="Back to Now" onPress={back} />
      </Screen>
    );
  return <HappeningDeck key={`${happening.requestId}:${id ?? ""}`} first={happening} firstId={id} />;
}

function HappeningDeck({ first, firstId }: { first: RecommendationResponse; firstId?: string }) {
  const { dismissedIds, query, search, searchBeyond } = useApp();
  const [pages, setPages] = useState([first]);
  const [selected, setSelected] = useState<string | null>();
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<RequestError>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const cards = eventCards(pages, firstId);
  const { items, index, item } = deckSelection(cards, dismissedIds, selected);
  const lastPage = pages[pages.length - 1]!;
  const more = selected !== null && !!lastPage.page.nextCursor;
  const previous = items[index - 1];
  function otherPicks() {
    if (query) void searchBeyond(query, cards.map((card) => card.id));
    back();
  }

  async function loadMore() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setFailure(undefined);
    try {
      const next = await nextEventPage(lastPage, dismissedIds, (cursor) =>
        api.recommend({ cursor }, controller.signal),
      );
      if (controller.signal.aborted) return;
      if (next) setPages([...pages, next]);
      setSelected(next?.items.find((card) => !dismissedIds.has(card.id))?.id ?? null);
    } catch (e) {
      if (!controller.signal.aborted)
        setFailure(e instanceof RequestError ? e : new RequestError("The event list changed.", "CURSOR_INVALID", false));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  if (loading) return (
    <Screen>
      <Loading label="Finding more events…" />
      <Button label="Back to Now" secondary onPress={back} />
    </Screen>
  );
  if (failure) return (
    <Screen>
      <Problem
        message={failure.message}
        retry={failure.retryable && !failure.code.startsWith("CURSOR_") ? loadMore : undefined}
      />
      <Button
        label="Find fresh picks"
        onPress={() => {
          if (query) void search(query);
          back();
        }}
      />
      <Button label="Back to Now" onPress={back} secondary />
    </Screen>
  );
  if (!item) return (
    <Screen contentStyle={{ flexGrow: 1, justifyContent: "center" }}>
      <Heading>Nothing catch your eye?</Heading>
      <Copy>
        {more
          ? "There are more events to explore."
          : "That’s all the events for this plan. Try nearby places with the same time and budget."}
      </Copy>
      {more && <Button label="See more events" onPress={loadMore} />}
      <Button label="Show other picks" icon="shuffle" secondary={more} onPress={otherPicks} />
      <Button label="Change my plan" icon="sliders" secondary onPress={() => router.push("/filters")} />
      {previous && <Button label="Previous event" secondary onPress={() => setSelected(previous.id)} />}
      <Button label="Back to Now" secondary onPress={back} />
    </Screen>
  );
  const following = items[index + 1];
  return (
    <ActivityExperience
      key={item.id}
      placeId={item.placeId}
      item={item}
      response={pages.find((page) => page.items.includes(item))!}
      position={index + 1}
      onBack={back}
      onPrevious={previous ? () => setSelected(previous.id) : undefined}
      atEnd={!following && !more}
      onNext={() => {
        if (following) setSelected(following.id);
        else if (more) void loadMore();
        else setSelected(null);
      }}
    />
  );
}
