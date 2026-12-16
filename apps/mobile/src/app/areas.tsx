import { useCallback, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import type { LatLon } from "@outrn/contracts";
import { useApp } from "../state/app";
import { deviceOrigin } from "../lib/device-location";
import { LocationProblem } from "../lib/location-request";
import { startingPointQuery } from "../lib/starting-point";
import {
  Button,
  Copy,
  Heading,
  Icon,
  IconButton,
  Problem,
  Row,
  Screen,
  colors,
  s,
} from "../components/ui";
export default function AreasScreen() {
  const { areas, query, search, initialize } = useApp();
  const [term, setTerm] = useState("");
  const [notice, setNotice] = useState<string>();
  const [locating, setLocating] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const activeCenter = query?.origin ? undefined : query?.areaId;
  const matches = areas?.areas.filter((a) =>
    a.name.toLowerCase().includes(term.trim().toLowerCase()),
  );
  const cancelLocation = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    setLocating(false);
  }, []);
  // Also stop a pending fix when the modal is swiped away or closed with Back.
  useFocusEffect(useCallback(() => cancelLocation, [cancelLocation]));
  function close() {
    cancelLocation();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }
  function choose(point: string | LatLon) {
    if (!areas) return;
    const next = startingPointQuery(areas, query, point);
    if (!next) return;
    void search(next, next);
    close();
  }
  async function locate() {
    if (pending.current || !areas?.areas.length) return;
    const attempt = new AbortController();
    pending.current = attempt;
    setLocating(true);
    setNotice(undefined);
    try {
      const origin = await deviceOrigin(true, attempt.signal);
      if (!attempt.signal.aborted) choose(origin);
    } catch (error) {
      if (attempt.signal.aborted) return;
      setNotice(
        error instanceof LocationProblem
          ? error.message
          : "We couldn’t find your location. Choose an area instead.",
      );
    } finally {
      if (pending.current === attempt) cancelLocation();
    }
  }
  return (
    <Screen>
      <Row style={s.between}>
        <Heading>Starting point</Heading>
        <IconButton name="x" label="Close area selection" onPress={close} />
      </Row>
      {!!areas?.areas.length && (
        <View style={{ gap: 10 }}>
          <Button
            label={
              locating
                ? "Finding your location…"
                : query?.origin
                  ? "Update my location"
                  : "Use my location"
            }
            icon="navigation"
            disabled={locating}
            onPress={() => void locate()}
          />
          <Copy style={[s.muted, { fontSize: 13 }]}>
            {query?.origin
              ? "Using your last location, rounded to about 100 m."
              : "Your location is rounded to about 100 m before it’s sent."}
          </Copy>
          {notice && <Copy accessibilityRole="alert">{notice}</Copy>}
        </View>
      )}
      <TextInput
        accessibilityLabel="Search areas"
        placeholder="Search areas"
        placeholderTextColor={colors.muted}
        value={term}
        onChangeText={setTerm}
        autoCorrect={false}
        style={{
          padding: 16,
          minHeight: 52,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          color: colors.ink,
          fontFamily: "DMSans",
          fontSize: 16,
          borderRadius: 16,
        }}
      />
      {!areas ? (
        <Problem
          message="The available areas haven’t loaded yet."
          retry={() => void initialize()}
        />
      ) : matches?.length ? (
        matches.map((area) => (
          <Pressable
            key={area.id}
            accessibilityRole="button"
            accessibilityState={{ selected: area.id === activeCenter }}
            onPress={() => choose(area.id)}
            style={{
              paddingVertical: 18,
              borderBottomWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Row>
              <Icon name="map-pin" />
              <View style={{ flex: 1 }}>
                <Copy style={{ fontWeight: "600" }}>{area.name}</Copy>
                <Copy style={[s.muted, { fontSize: 13 }]}>
                  Start from the area center
                </Copy>
              </View>
              {area.id === activeCenter && (
                <Icon name="check" color={colors.green} />
              )}
            </Row>
          </Pressable>
        ))
      ) : (
        <Copy>No supported areas match “{term}”. Try another name.</Copy>
      )}
    </Screen>
  );
}
