import { useEffect, useState } from "react";
import { Modal, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "@expo/dom-webview";
import type { PlaceDetails } from "@outrn/contracts";
import { Button, Copy, IconButton, colors } from "./ui";

type Listing = NonNullable<PlaceDetails["liveMaps"]>[number];

export function LiveMaps({ listings }: { listings: Listing[] }) {
  const [selected, setSelected] = useState<Listing>();
  const [attempt, setAttempt] = useState(0);
  const close = () => setSelected(undefined);
  return (
    <View style={styles.group}>
      <Copy style={styles.title}>Live venue listings</Copy>
      <Copy style={styles.caption}>Loads from Apple or Google, which sees this device’s IP address and this place.</Copy>
      <View style={styles.row}>
        {listings.map((listing) => (
          <View style={styles.choice} key={listing.id}>
            <Button secondary label={listing.label} onPress={() => setSelected(listing)} />
          </View>
        ))}
      </View>
      {selected && (
        <Modal visible onRequestClose={close} animationType="slide">
          <SafeAreaView style={styles.page}>
            <View style={styles.bar}>
              <IconButton name="x" label="Close listing" onPress={close} />
              <Copy style={styles.title}>{selected.label}</Copy>
              <IconButton name="refresh-cw" label="Reload listing" onPress={() => setAttempt((i) => i + 1)} />
            </View>
            <ListingView key={attempt} listing={selected} />
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

function ListingView({ listing }: { listing: Listing }) {
  const [state, setState] = useState<"waiting" | "loaded" | "failed">("waiting");
  useEffect(() => {
    if (state !== "waiting") return;
    const timeout = setTimeout(() => setState("failed"), 20000);
    return () => clearTimeout(timeout);
  }, [state]);
  if (state === "failed") {
    return <Copy accessibilityRole="alert" style={styles.notice}>Listing unavailable. Reload or close to return to OutRN.</Copy>;
  }
  return (
    <>
      {state === "waiting" && <Copy style={styles.notice}>Loading {listing.label}…</Copy>}
      {Platform.OS === "web" ? (
        <iframe title={listing.label} src={listing.url} style={{ width: "100%", flex: 1, border: 0 }}
          onLoad={() => setState("loaded")} />
      ) : (
        <WebView
          source={{ uri: listing.url }}
          useExpoModulesBridge={false}
          onMessage={({ nativeEvent }) => {
            if (nativeEvent.data === "loaded") setState("loaded");
          }}
          onContentProcessDidTerminate={() => setState("failed")}
          onRenderProcessGone={() => setState("failed")}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8, paddingVertical: 4 },
  title: { color: colors.ink, fontSize: 16, fontWeight: "700" },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  choice: { flexGrow: 1, flexBasis: 140 },
  page: { flex: 1, backgroundColor: colors.surface },
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12 },
  notice: { padding: 16, color: colors.muted },
  caption: { color: colors.muted, fontSize: 13 },
});
