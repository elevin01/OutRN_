import { useMemo, useState } from "react";
import { Image, Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import type { LatLon } from "@outrn/contracts";
import { outingMapFrame, TILE_SIZE } from "../lib/outing-map";
import { Copy, Icon, colors } from "./ui";

// Native clients identify the app. Browsers supply their own UA and referrer.
// Leave the HTTP image cache enabled. No prefetch or background location access.
const headers = Platform.OS === "web" ? undefined : { "User-Agent": "OutRN/0.1 (Expo mobile)" };
const copyright = "https://www.openstreetmap.org/copyright";

export function OutingMap({
  origin,
  destination,
  topInset = 0,
  name,
  originIsDefault,
}: {
  origin: LatLon;
  destination: LatLon;
  topInset?: number;
  name: string;
  originIsDefault: boolean;
}) {
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState<string>();
  const [creditError, setCreditError] = useState(false);
  const frame = useMemo(
    () => outingMapFrame(width, height, origin, destination, topInset),
    [width, height, origin, destination, topInset],
  );
  const unavailable = !frame || frame.tiles.some((tile) => tile.path === failed);
  const start = originIsDefault ? "Area center" : "Start";
  // Keep labels clear of both markers, including nearly east-west trips.
  const nameBelow =
    frame &&
    frame.destination.y >= frame.origin.y &&
    (frame.destination.y - frame.origin.y > 12 ||
      Math.abs(frame.destination.x - frame.origin.x) > 30);
  const nameInset = nameBelow ? -15 : 19;
  return (
    <View
      style={styles.map}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: Math.round(layout.width), height: Math.round(layout.height) })
      }
    >
      {unavailable ? (
        width > 0 && (
          <View style={styles.offline}>
            <Copy>Map unavailable</Copy>
            {failed && (
              <Pressable
                accessibilityRole="button"
                style={styles.hit}
                onPress={() => setFailed(undefined)}
              >
                <Copy style={styles.retry}>Retry map</Copy>
              </Pressable>
            )}
          </View>
        )
      ) : (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Map showing ${start.toLowerCase()} and ${name}`}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        >
          {frame.tiles.map(({ path, left, top }) => (
            <Image
              key={`${path}:${left}:${top}`}
              accessible={false}
              source={{ uri: `https://tile.openstreetmap.org/${path}`, headers, cache: "default" }}
              style={[styles.tile, { left, top }]}
              onError={() => setFailed(path)}
            />
          ))}
          <View style={[styles.start, { left: frame.origin.x - 9, top: frame.origin.y - 9 }]} />
          <Copy
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
            style={[
              styles.startLabel,
              {
                left: frame.origin.x - 46,
                top: frame.origin.y + (nameBelow ? -32 : 12),
              },
            ]}
          >
            {start}
          </Copy>
          <View
            style={[styles.pin, { left: frame.destination.x - 15, top: frame.destination.y - 35 }]}
          >
            <View style={styles.pinIcon}>
              <Icon name="map-pin" color="#fff" size={18} />
            </View>
          </View>
          <Copy
            numberOfLines={1}
            maxFontSizeMultiplier={1.25}
            style={[
              styles.name,
              { top: frame.destination.y + (nameBelow ? 3 : -32), maxWidth: width / 2 - 26 },
              frame.destination.x > width / 2
                ? { right: width - frame.destination.x + nameInset }
                : { left: frame.destination.x + nameInset },
            ]}
          >
            {name}
          </Copy>
        </View>
      )}
      <Pressable
        accessibilityRole="link"
        style={styles.credit}
        onPress={() => void Linking.openURL(copyright).catch(() => setCreditError(true))}
      >
        <Copy style={styles.creditText}>
          {creditError ? "openstreetmap.org/copyright" : "© OpenStreetMap contributors"}
        </Copy>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { ...StyleSheet.absoluteFill, backgroundColor: colors.sage, overflow: "hidden" },
  tile: { position: "absolute", width: TILE_SIZE, height: TILE_SIZE },
  pin: {
    position: "absolute",
    width: 30,
    height: 30,
    borderRadius: 15,
    borderBottomRightRadius: 2,
    transform: [{ rotate: "45deg" }],
    backgroundColor: "#D74F21",
    borderColor: "#fff",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  pinIcon: { transform: [{ rotate: "-45deg" }] },
  start: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#276BD2",
    borderWidth: 3,
    borderColor: "#fff",
  },
  startLabel: {
    position: "absolute",
    width: 92,
    textAlign: "center",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
    textShadowColor: "#fff",
    textShadowRadius: 3,
  },
  name: {
    position: "absolute",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#183B2E",
    color: "#fff",
    fontWeight: "600",
    fontSize: 13,
    lineHeight: 18,
  },
  offline: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 28 },
  hit: { minHeight: 44, justifyContent: "center" },
  retry: { color: colors.green, fontWeight: "600" },
  credit: { position: "absolute", right: 0, bottom: 0, justifyContent: "flex-end", minHeight: 44 },
  creditText: { fontSize: 11, lineHeight: 16, paddingHorizontal: 5, backgroundColor: "#FFFFFFEF" },
});
