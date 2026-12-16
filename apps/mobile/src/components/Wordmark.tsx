import { Image } from "react-native";
import { colors } from "./ui";

// The same bird and lowercase lockup as the OutRN site, rendered for native.
export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <Image
      accessible
      accessibilityLabel="OutRN"
      pointerEvents="none"
      source={require("../../assets/brand/outrn.png")}
      resizeMode="contain"
      tintColor={light ? "white" : colors.ink}
      style={{ width: 94, height: 28 }}
    />
  );
}
