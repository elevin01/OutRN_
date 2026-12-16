import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, Copy, Icon } from "./ui";

const cloud = "#FFFAF0";
type Anchor = { x: number; y: number };

export function ScoutButton({
  ideas,
  index,
  onReveal,
  onNext,
}: {
  ideas: readonly string[];
  index: number;
  onReveal: () => void;
  onNext: () => void;
}) {
  const button = useRef<ComponentRef<typeof Pressable>>(null);
  const [anchor, setAnchor] = useState<Anchor>();
  const [reduceMotion, setReduceMotion] = useState(true);
  const [progress] = useState(() => new Animated.Value(1));
  const idea = ideas[index] ?? ideas[0];
  const close = () => setAnchor(undefined);
  const show = () => {
    onReveal();
    button.current?.measureInWindow((x, y) => setAnchor({ x, y }));
  };

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => {}); // Keep motion off if the platform can't tell us.
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    const resize = Dimensions.addEventListener("change", close);
    return () => {
      active = false;
      motion?.remove();
      resize.remove();
    };
  }, []);

  useEffect(() => {
    if (anchor && idea && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(idea);
  }, [anchor, idea]);

  useEffect(() => {
    if (!anchor || reduceMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const hop = Animated.timing(progress, {
      toValue: 1,
      duration: 440,
      useNativeDriver: Platform.OS !== "web",
    });
    hop.start();
    return () => hop.stop();
  }, [anchor, idea, progress, reduceMotion]);

  if (!idea) return null;
  const translateY = progress.interpolate({
    inputRange: [0, 0.35, 0.7, 0.85, 1],
    outputRange: [0, -7, 0, -1, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [0.82, 1.025, 1],
  });
  const more = ideas.length > 1;
  return (
    <View pointerEvents="box-none" style={styles.target}>
      <Pressable
        ref={button}
        accessibilityRole="button"
        accessibilityLabel="Show Scout’s idea"
        accessibilityState={{ expanded: !!anchor }}
        onPress={show}
        style={[styles.button, anchor && styles.selected]}
      >
        <Animated.Image
          accessible={false}
          source={require("../../assets/brand/scout.png")}
          style={[styles.bird, { transform: [{ scaleX: -1 }, { translateY }] }]}
        />
        <Copy style={styles.label} maxFontSizeMultiplier={1.4}>
          Idea
        </Copy>
      </Pressable>
      {!anchor ? (
        <Pressable accessible={false} onPress={show} style={styles.hint}>
          <View style={styles.ellipsis}>
            <View style={styles.puff} />
            <View style={styles.dot} />
            <View style={styles.dot} />
            <View style={styles.dot} />
            <View style={styles.trail} />
            <View style={styles.tip} />
          </View>
        </Pressable>
      ) : (
        <Thought anchor={anchor} scale={scale} close={close}>
          <Pressable
            accessibilityRole={more ? "button" : "text"}
            accessibilityLiveRegion="polite"
            onPress={more ? onNext : undefined}
            style={styles.body}
          >
            <Copy style={styles.text}>{idea}</Copy>
            {more && (
              <View style={styles.more}>
                <Icon name="refresh-cw" size={13} color={colors.accent} />
                <Copy style={styles.again}>Another idea</Copy>
              </View>
            )}
          </Pressable>
        </Thought>
      )}
    </View>
  );
}

// A rail child can't receive touches beyond the rail. Mount the open cloud in
// window coordinates so it can grow to the left without moving the card.
function Thought({
  anchor,
  close,
  scale,
  children,
}: {
  anchor: Anchor;
  close: () => void;
  scale: Animated.AnimatedInterpolation<number>;
  children: React.ReactNode;
}) {
  const { height, width: screenWidth, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const y = anchor.y + 23;
  const above = y - insets.top - 18;
  const below = height - y - insets.bottom - 18;
  const flip = above < 160 * fontScale && below > above;
  const available = anchor.x - insets.left - 40;
  const width = Math.min(
    242,
    available < 140 ? screenWidth - insets.left - insets.right - 40 : available,
  );
  const position = flip ? { top: y } : { bottom: height - y };
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={close}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Scout’s idea"
          style={StyleSheet.absoluteFill}
          onPress={close}
        />
        <Animated.View
          style={[
            styles.bubble,
            position,
            {
              left: Math.max(insets.left + 19, anchor.x - width - 21),
              width,
              transform: [{ scale }],
            },
          ]}
        >
          <View style={styles.crown} />
          <View style={styles.lobe} />
          <View style={[styles.tail, flip ? { top: 10 } : { bottom: 10 }]} />
          <View style={[styles.end, flip ? { top: 3 } : { bottom: 3 }]} />
          <ScrollView style={{ maxHeight: flip ? below : above }} bounces={false}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  target: { width: 94, alignItems: "flex-end", paddingTop: 18 },
  button: {
    width: 52,
    minHeight: 63,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "transparent",
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    backgroundColor: "#0B211791",
  },
  selected: { borderColor: "#FFAC8599" },
  bird: { width: 25, height: 27, tintColor: "#FFAC85", resizeMode: "contain" },
  label: { fontSize: 12, fontWeight: "500", lineHeight: 17, color: cloud },
  hint: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 44,
    height: 44,
    alignItems: "center",
    paddingTop: 6,
  },
  ellipsis: {
    width: 40,
    height: 23,
    borderRadius: 14,
    backgroundColor: cloud,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  puff: {
    position: "absolute",
    top: -5,
    left: 6,
    width: 22,
    height: 16,
    borderRadius: 11,
    backgroundColor: cloud,
  },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.green },
  trail: {
    position: "absolute",
    bottom: -5,
    right: 0,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: cloud,
  },
  tip: {
    position: "absolute",
    bottom: -10,
    right: -6,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: cloud,
  },
  overlay: { flex: 1 },
  bubble: {
    position: "absolute",
    borderRadius: 40,
    backgroundColor: cloud,
    boxShadow: "0 4px 14px #0B1D1633",
  },
  crown: {
    position: "absolute",
    top: -9,
    left: "25%",
    width: "48%",
    height: 36,
    borderRadius: "50%",
    backgroundColor: cloud,
  },
  lobe: {
    position: "absolute",
    bottom: -6,
    right: "19%",
    width: "42%",
    height: 28,
    borderRadius: "50%",
    backgroundColor: cloud,
  },
  tail: {
    position: "absolute",
    right: -11,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: cloud,
  },
  end: {
    position: "absolute",
    right: -20,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: cloud,
  },
  body: { alignItems: "center", paddingVertical: 14, paddingHorizontal: 17, gap: 9 },
  text: { color: "#183525", textAlign: "center", fontWeight: "600", lineHeight: 20 },
  more: { flexDirection: "row", gap: 5, alignItems: "center", justifyContent: "center" },
  again: { fontSize: 12, fontWeight: "600", lineHeight: 17, color: colors.accent },
});
