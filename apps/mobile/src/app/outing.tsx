import { useState } from "react";
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useApp, type Outing } from "../state/app";
import { demoMode } from "../lib/api";
import { arrivalExpiresAt, departureExpiresAt, outingTip } from "../lib/outing";
import { usePlanClock } from "../state/plan-clock";
import {
  ageLabel,
  clock,
  eventVisitHours,
  priceLabel,
  tagLabels,
  travelLabel,
} from "../lib/presentation";
import {
  Button,
  Copy,
  Heading,
  Icon,
  IconButton,
  Panel,
  Row,
  Screen,
  colors,
} from "../components/ui";
import { ExternalButton } from "../components/ExternalButton";
import { RequiredNotes } from "../components/PlaceCard";
import { cardPhotoCredit, useCardPhoto } from "../components/CardPhoto";
import { OutingMap } from "../components/OutingMap";

const modes = { walk: "Walking", drive: "Driving", transit: "Transit" };

export default function OutingScreen() {
  const { outing, setOuting, query, search } = useApp();
  const departure = outing ? departureExpiresAt(outing.expiresAt, outing.item) : Infinity;
  const arrival = outing ? arrivalExpiresAt(outing.expiresAt, outing.item) : Infinity;
  const { now, refreshClock } = usePlanClock(departure, arrival);
  const [expanded, setExpanded] = useState(false);
  const { height, width } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  if (!outing)
    return (
      <Screen>
        <Heading>Where next?</Heading>
        <Copy>Choose somewhere from your shortlist to start an outing.</Copy>
        <Button label="Back to Now" onPress={() => router.replace("/")} />
      </Screen>
    );
  const { item, arrived, place, origin, originIsDefault } = outing;
  const expired = !demoMode && now >= arrival;
  const arrivalOnly = !demoMode && now >= departure && !expired;
  const stillCurrent = (deadline: number) => {
    if (demoMode || Date.now() < deadline) return true;
    refreshClock();
    return false;
  };
  const split = !expanded && width >= 660 && height < 520;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const finish = () => {
    setOuting(undefined);
    router.replace("/");
  };
  const website = item.actions.websiteUrl || place.contact.websiteUrl;
  const phone = item.actions.phone || place.contact.phone;
  const booking = item.callToAction === "book";
  return (
    <View style={[styles.root, split && { flexDirection: "row" }]}>
      <View
        style={
          expanded || split ? styles.fill : { height: Math.max(inset.top + 220, height * 0.42) }
        }
      >
        <OutingMap
          name={item.placeName}
          origin={origin}
          originIsDefault={originIsDefault}
          destination={item.location}
          topInset={inset.top}
        />
        <View
          pointerEvents="box-none"
          style={[
            styles.controls,
            {
              marginTop: inset.top + 6,
              marginLeft: inset.left + 14,
              marginRight: inset.right + 14,
            },
          ]}
        >
          <IconButton name="arrow-left" label="Back" onPress={back} />
          <Copy style={styles.banner} maxFontSizeMultiplier={1.35}>
            {demoMode
              ? "Demo · Fictional outing"
              : arrived
                ? "Arrived"
                : expired
                  ? "Plan expired"
                  : "Your outing"}
          </Copy>
          <IconButton
            name={expanded ? "minimize-2" : "maximize-2"}
            label={expanded ? "Show place details" : "Expand map"}
            onPress={() => setExpanded(!expanded)}
          />
        </View>
      </View>
      {expanded ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show place information"
          style={[styles.mini, { paddingBottom: inset.bottom + 14 }]}
          onPress={() => setExpanded(false)}
        >
          <View style={styles.fill}>
            <Copy style={styles.strong} numberOfLines={1}>
              {item.name}
            </Copy>
            <Copy style={styles.sub}>
              {arrived ? "Arrived" : expired ? "Plan expired" : arrivalOnly ? "Your outing" : travelLabel(item)}
            </Copy>
          </View>
          <Icon name="chevron-up" />
        </Pressable>
      ) : (
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[
            styles.details,
            { paddingBottom: inset.bottom + 24, paddingRight: inset.right + 22 },
          ]}
        >
          <Summary outing={outing} expired={expired} arrivalOnly={arrivalOnly} />
          {expired && !arrived ? (
            <Panel warm>
              <Copy>This plan has expired. Refresh your options before heading out.</Copy>
              <Button
                label="Find fresh options"
                onPress={() => {
                  if (query) void search(query);
                  finish();
                }}
              />
            </Panel>
          ) : (
            !arrived && (
              <>
                {(booking || item.callToAction === "check" || item.status === "check_first") && (
                  <Panel warm>
                    <Copy>
                      {booking
                        ? "Confirm admission with the venue. OutRN hasn’t booked anything for you."
                        : "Check admission with the venue."}
                    </Copy>
                    {!demoMode && website && (
                      <ExternalButton
                        url={website}
                        label={booking ? "Check booking on website" : "Check venue website"}
                      />
                    )}
                    {!demoMode && phone && (
                      <ExternalButton url={phone} label="Call the venue" phone />
                    )}
                  </Panel>
                )}
                {arrivalOnly ? (
                  <Copy>If you’re already on your way, you can still mark your arrival.</Copy>
                ) : demoMode ? (
                  <Copy style={styles.sub}>
                    These places and times are examples. Directions are off in demo mode.
                  </Copy>
                ) : (
                  <ExternalButton
                    url={item.actions.directionsUrl}
                    label={modes[item.timing.travel.mode] + " directions"}
                    secondary={false}
                    beforeOpen={() => stillCurrent(departure)}
                  />
                )}
                {!arrivalOnly && (
                  <View style={styles.plan}>
                    {item.plan.map((step, index) => (
                      <Row key={index}>
                        <Icon
                          name={index === 0 ? "navigation" : "clock"}
                          color={colors.green}
                          size={16}
                        />
                        <Copy style={[styles.fill, styles.sub]}>{step.text}</Copy>
                      </Row>
                    ))}
                  </View>
                )}
                <Button
                  label="I’m here"
                  secondary
                  onPress={() => {
                    if (stillCurrent(arrival)) setOuting({ ...outing, arrived: true });
                  }}
                />
                <Copy style={styles.sub}>
                  Mark your arrival yourself. OutRN doesn’t track your location during the outing.
                </Copy>
              </>
            )
          )}
          <Button label={arrived ? "Finish outing" : "End this plan"} secondary onPress={finish} />
        </ScrollView>
      )}
    </View>
  );
}

function Summary({ outing, expired, arrivalOnly }: {
  outing: Outing;
  expired: boolean;
  arrivalOnly: boolean;
}) {
  const { item, place, idea, arrived, plannedFor, timezone, status } = outing;
  const { timing } = item;
  const { current: photo, fail } = useCardPhoto({
    ...item,
    photos: item.photos.length ? item.photos : place.photos,
  });
  const highlights = tagLabels(item);
  const tip = outingTip(item);
  const arrive = item.plan.find((step) => step.kind === "arrive");
  const schedule = [
    [
      modes[timing.travel.mode],
      (timing.travel.isEstimate ? "~" : "") + timing.travel.minutes + " min",
    ],
    [
      "Arrival",
      (arrive?.isEstimate || timing.travel.isEstimate ? "~" : "") +
        clock(timing.arriveAt, timezone),
    ],
    [timing.closesAt ? "Closes" : "Finish by", clock(timing.closesAt ?? timing.finishBy, timezone)],
  ];
  return (
    <>
      <Row>
        <View style={[styles.fill, { gap: 5 }]}>
          <Copy style={styles.kind}>
            {item.category.label} · {priceLabel(item.price)}
            {!arrived && !expired && !arrivalOnly && "  ·  " + status}
          </Copy>
          <Copy accessibilityRole="header" style={styles.name}>
            {item.name}
          </Copy>
          {item.kind === "event" && <Copy>{item.placeName}</Copy>}
          {place.address && (
            <Copy style={styles.sub} selectable>
              {place.address}
            </Copy>
          )}
        </View>
        {photo && (
          <Image
            key={photo.key}
            source={photo.source}
            accessibilityLabel={photo.alt}
            style={styles.photo}
            onError={() => fail(photo.key)}
          />
        )}
      </Row>
      {photo && (
        <Copy
          style={styles.credit}
          accessibilityRole={photo.creditUrl ? "link" : undefined}
          onPress={
            photo.creditUrl
              ? () => void Linking.openURL(photo.creditUrl!).catch(() => undefined)
              : undefined
          }
        >
          {cardPhotoCredit(photo)}
        </Copy>
      )}
      {!expired && !arrived && (
        <>
          {plannedFor && (
            <Copy>
              Planned for{" "}
              {new Date(plannedFor).toLocaleDateString("en-US", {
                timeZone: timezone,
                month: "short",
                day: "numeric",
              })}{" "}
              at {clock(plannedFor, timezone)}
            </Copy>
          )}
          {!arrivalOnly && (
            <>
              <View style={styles.times}>
                {schedule.map(([label, value]) => (
                  <View style={styles.time} key={label}>
                    <Copy style={styles.sub}>{label}</Copy>
                    <Copy style={styles.strong}>{value}</Copy>
                  </View>
                ))}
              </View>
              <Copy style={styles.sub}>
                {outing.originIsDefault ? "From the area center" : "From your chosen starting point"} ·
                Leaving at {clock(timing.leaveAt, timezone)}
              </Copy>
            </>
          )}
          {item.event && (
            <Copy>
              {eventVisitHours(item.event, timezone, item.callToAction) ?? (
                <>
                  Starts {clock(item.event.startsAt, timezone)}
                  {item.event.entryCutoffAt && " · Last entry " + clock(item.event.entryCutoffAt, timezone)}
                  {item.event.endsAt && " · Ends " + clock(item.event.endsAt, timezone)}
                </>
              )}
            </Copy>
          )}
          {highlights.length > 0 && <Copy>{highlights.join(" · ")}</Copy>}
          {item.conditions.map((condition, i) => (
            <Copy key={i} style={styles.sub}>
              {condition.text}
            </Copy>
          ))}
        </>
      )}
      <RequiredNotes item={item} />
      {!expired && !!tip && tip !== idea && <Copy>{tip}</Copy>}
      {place.ageLimit && place.ageLimit.minAge !== item.ageLimit?.minAge && (
        <Copy>Venue · {ageLabel(place.ageLimit)}</Copy>
      )}
      {idea && (!expired || arrived) && (
        <View style={styles.idea}>
          <Image
            accessible={false}
            source={require("../../assets/brand/scout.png")}
            style={styles.bird}
          />
          <Copy style={styles.fill}>{idea}</Copy>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  fill: { flex: 1 },
  controls: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  banner: {
    flexShrink: 1,
    textAlign: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    fontSize: 13,
    lineHeight: 18,
    color: colors.green,
    fontWeight: "600",
    backgroundColor: colors.paper,
  },
  details: { padding: 22, gap: 14, width: "100%", maxWidth: 660, alignSelf: "center" },
  mini: { padding: 22, paddingTop: 14, flexDirection: "row", alignItems: "center" },
  kind: { fontWeight: "600", color: colors.green, fontSize: 13, lineHeight: 19 },
  name: { fontSize: 26, lineHeight: 30, fontWeight: "700", letterSpacing: -0.5 },
  photo: { width: 68, height: 72, borderRadius: 14 },
  credit: { marginTop: -8, fontSize: 11, lineHeight: 16, color: colors.muted },
  sub: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  strong: { fontWeight: "600", fontSize: 16, lineHeight: 23 },
  times: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderColor: colors.border,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: 12,
    gap: 8,
  },
  time: { flexGrow: 1, gap: 2 },
  idea: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 2 },
  bird: { width: 26, height: 28, resizeMode: "contain", tintColor: "#B24729" },
  plan: { gap: 10, paddingVertical: 6 },
});
