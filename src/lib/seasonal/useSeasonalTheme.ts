import { useCallback, useEffect, useMemo, useState } from "react";
import { getNextNairobiMidnight, getSeasonForDate } from "./calendar";

const SEASONAL_PREFERENCE_KEY = "careersourcer-seasonal-effects";

function readSeasonalPreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SEASONAL_PREFERENCE_KEY) !== "off";
  } catch {
    return true;
  }
}

function isConstrainedDevice(): boolean {
  if (typeof window === "undefined") return false;
  const navigatorWithMemory = window.navigator as Navigator & { deviceMemory?: number };
  const memoryIsLimited = typeof navigatorWithMemory.deviceMemory === "number"
    && navigatorWithMemory.deviceMemory <= 4;
  const cpuIsLimited = window.navigator.hardwareConcurrency > 0
    && window.navigator.hardwareConcurrency <= 4;
  return window.matchMedia("(max-width: 768px)").matches || memoryIsLimited || cpuIsLimited;
}

export function useSeasonalTheme() {
  const [now, setNow] = useState(() => new Date());
  const [enabled, setEnabledState] = useState(readSeasonalPreference);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [isDocumentVisible, setIsDocumentVisible] = useState(() =>
    typeof document === "undefined" || document.visibilityState === "visible",
  );
  const [isConstrained, setIsConstrained] = useState(isConstrainedDevice);

  useEffect(() => {
    let timerId = 0;
    const refreshAtNairobiMidnight = () => {
      const current = new Date();
      setNow(current);
      const nextRefresh = getNextNairobiMidnight(current).getTime() - Date.now() + 1000;
      timerId = window.setTimeout(refreshAtNairobiMidnight, Math.max(1000, nextRefresh));
    };

    refreshAtNairobiMidnight();
    return () => window.clearTimeout(timerId);
  }, []);

  useEffect(() => {
    const refreshClockAndVisibility = () => {
      setNow(new Date());
      setIsDocumentVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", refreshClockAndVisibility);
    window.addEventListener("focus", refreshClockAndVisibility);
    return () => {
      document.removeEventListener("visibilitychange", refreshClockAndVisibility);
      window.removeEventListener("focus", refreshClockAndVisibility);
    };
  }, []);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setPrefersReducedMotion(motionPreference.matches);
    updateMotionPreference();
    motionPreference.addEventListener("change", updateMotionPreference);
    return () => motionPreference.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    const updateDeviceClass = () => setIsConstrained(isConstrainedDevice());
    window.addEventListener("resize", updateDeviceClass, { passive: true });
    return () => window.removeEventListener("resize", updateDeviceClass);
  }, []);

  const setEnabled = useCallback((nextEnabled: boolean) => {
    setEnabledState(nextEnabled);
    try {
      window.localStorage.setItem(SEASONAL_PREFERENCE_KEY, nextEnabled ? "on" : "off");
    } catch {
      // The toggle still works for the current visit when storage is unavailable.
    }
  }, []);

  const season = useMemo(() => getSeasonForDate(now), [now]);

  return {
    season,
    enabled,
    setEnabled,
    prefersReducedMotion,
    isDocumentVisible,
    isConstrained,
  };
}