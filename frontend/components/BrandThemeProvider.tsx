/**
 * BrandThemeProvider Component
 *
 * Applies organization brand colors to CSS custom properties.
 * Wrap your app or dashboard with this component to enable dynamic theming.
 */

import { useEffect } from "react";
import { useBrandSettings } from "@/hooks/useBrandSettings";

/**
 * Convert hex color to space-separated RGB values for Tailwind CSS
 * Example: #3b82f6 -> "59 130 246"
 */
function hexToRgbValues(hex: string): string | null {
  // Remove # if present
  const cleanHex = hex.replace("#", "");

  // Validate hex format
  if (!/^[0-9A-Fa-f]{6}$/.test(cleanHex)) {
    return null;
  }

  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);

  return `${r} ${g} ${b}`;
}

/**
 * Darken RGB values by a percentage
 * Used for hover/active states
 */
function darkenRgbValues(rgbValues: string, percent: number): string {
  const [r, g, b] = rgbValues.split(" ").map(Number);
  const factor = 1 - percent / 100;

  return `${Math.round(r * factor)} ${Math.round(g * factor)} ${Math.round(b * factor)}`;
}

interface BrandThemeProviderProps {
  children: React.ReactNode;
}

/**
 * Provider component that applies brand colors to CSS variables
 * Falls back to default colors when none are configured
 */
export function BrandThemeProvider({ children }: BrandThemeProviderProps) {
  const { settings } = useBrandSettings();

  useEffect(() => {
    // Only run in browser
    if (typeof window === "undefined") return;

    const root = document.documentElement;

    // Apply primary color if configured
    if (settings.brand_primary_color) {
      const primaryRgb = hexToRgbValues(settings.brand_primary_color);
      if (primaryRgb) {
        root.style.setProperty("--color-brand-primary", primaryRgb);
        root.style.setProperty(
          "--color-brand-primary-dark",
          darkenRgbValues(primaryRgb, 15)
        );
      }
    } else {
      // Reset to defaults when no custom color
      root.style.removeProperty("--color-brand-primary");
      root.style.removeProperty("--color-brand-primary-dark");
    }

    // Apply secondary color if configured
    if (settings.brand_secondary_color) {
      const secondaryRgb = hexToRgbValues(settings.brand_secondary_color);
      if (secondaryRgb) {
        root.style.setProperty("--color-brand-secondary", secondaryRgb);
        root.style.setProperty(
          "--color-brand-secondary-dark",
          darkenRgbValues(secondaryRgb, 15)
        );
      }
    } else {
      // Reset to defaults when no custom color
      root.style.removeProperty("--color-brand-secondary");
      root.style.removeProperty("--color-brand-secondary-dark");
    }

    // Cleanup on unmount
    return () => {
      root.style.removeProperty("--color-brand-primary");
      root.style.removeProperty("--color-brand-primary-dark");
      root.style.removeProperty("--color-brand-secondary");
      root.style.removeProperty("--color-brand-secondary-dark");
    };
  }, [settings.brand_primary_color, settings.brand_secondary_color]);

  return <>{children}</>;
}

export default BrandThemeProvider;
