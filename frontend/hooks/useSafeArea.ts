/**
 * useSafeArea Hook
 *
 * Handles iOS safe area insets for notched devices.
 * Uses CSS env() values with fallback detection.
 */

import { useState, useEffect } from "react";

interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Get safe area insets for notched devices (iPhone X+, etc.)
 * Returns pixel values for each edge
 */
export function useSafeArea(): SafeAreaInsets {
  const [insets, setInsets] = useState<SafeAreaInsets>({
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    const getInsetValue = (property: string): number => {
      // Create a temporary element to measure CSS env() values
      const div = document.createElement("div");
      div.style.position = "fixed";
      div.style.left = "0";
      div.style.top = "0";
      div.style.width = `env(${property}, 0px)`;
      div.style.visibility = "hidden";
      document.body.appendChild(div);

      const value = div.offsetWidth;
      document.body.removeChild(div);

      return value;
    };

    const updateInsets = () => {
      setInsets({
        top: getInsetValue("safe-area-inset-top"),
        right: getInsetValue("safe-area-inset-right"),
        bottom: getInsetValue("safe-area-inset-bottom"),
        left: getInsetValue("safe-area-inset-left"),
      });
    };

    // Initial measurement
    updateInsets();

    // Update on orientation change
    window.addEventListener("orientationchange", updateInsets);
    window.addEventListener("resize", updateInsets);

    return () => {
      window.removeEventListener("orientationchange", updateInsets);
      window.removeEventListener("resize", updateInsets);
    };
  }, []);

  return insets;
}

/**
 * Check if the device has safe area insets (notched device)
 */
export function useHasSafeArea(): boolean {
  const insets = useSafeArea();
  return insets.top > 0 || insets.bottom > 0;
}

/**
 * Get just the bottom safe area inset (most common use case for tab bars)
 */
export function useSafeAreaBottom(): number {
  const insets = useSafeArea();
  return insets.bottom;
}

export default useSafeArea;
