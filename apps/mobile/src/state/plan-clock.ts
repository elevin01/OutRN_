import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { demoMode } from "../lib/api";

/** Keep relative labels current and wake exactly when the next plan expires.
 * A backgrounded app may have missed the timer, so also check on resume. */
export function usePlanClock(...deadlines: number[]) {
  const [now, setNow] = useState(Date.now);
  const [focused, setFocused] = useState(true);
  const refreshClock = useCallback(() => setNow(Date.now()), []);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      refreshClock();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refreshClock();
      });
      return () => {
        subscription.remove();
        setFocused(false);
      };
    }, [refreshClock]),
  );
  const next = Math.min(...deadlines.filter((at) => at > now));
  useEffect(() => {
    if (!focused || demoMode || !Number.isFinite(next)) return;
    const delay = Math.max(0, Math.min(15_000, next - Date.now()));
    const timer = setTimeout(refreshClock, delay);
    return () => clearTimeout(timer);
  }, [focused, next, now, refreshClock]);
  return { now, refreshClock, focused };
}
