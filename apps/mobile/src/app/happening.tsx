import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import type { RecommendationResponse } from "@outrn/contracts";
import { deckSelection } from "../lib/recent-picks";
import { useApp } from "../state/app";
import { ActivityExperience } from "../components/ActivityExperience";
import { Button, Copy, Heading, Screen } from "../components/ui";

/** What's on: the events-only search beside the main one, one event per screen. */
export default function HappeningScreen() {
  const { happening } = useApp();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <HappeningDeck key={`${happening?.requestId}:${id ?? ""}`} happening={happening} selectedId={id} />;
}

function HappeningDeck({ happening, selectedId }: { happening?: RecommendationResponse; selectedId?: string }) {
  const { dismissedIds } = useApp();
  const [selected, setSelected] = useState(selectedId);
  const { items, index, item } = deckSelection(happening?.items ?? [], dismissedIds, selected);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  if (!happening || !item)
    return (
      <Screen>
        <Heading>Nothing on right now</Heading>
        <Copy>
          No events fit this search. Pull to refresh on Now, or try a longer
          window.
        </Copy>
        <Button label="Back" onPress={back} />
      </Screen>
    );
  return (
    <ActivityExperience
      key={item.id}
      placeId={item.placeId}
      item={item}
      response={happening}
      position={index + 1}
      onBack={back}
      onPrevious={index > 0 ? () => setSelected(items[index - 1]!.id) : undefined}
      onNext={
        index < items.length - 1 ? () => setSelected(items[index + 1]!.id) : undefined
      }
    />
  );
}
