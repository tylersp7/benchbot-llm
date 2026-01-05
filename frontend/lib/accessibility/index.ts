/**
 * Accessibility Utilities
 *
 * Helper functions and hooks for WCAG 2.1 AA compliance.
 * These utilities help ensure consistent accessibility patterns
 * across the application.
 */

import { useCallback, useEffect, useRef, useState } from "react";

// ============================================================================
// Focus Management
// ============================================================================

/**
 * Hook for trapping focus within a modal/dialog
 */
export function useFocusTrap(isActive: boolean = true) {
  const containerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isActive || !containerRef.current) return;

    const container = containerRef.current;
    const focusableElements = container.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;

      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault();
        lastElement?.focus();
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault();
        firstElement?.focus();
      }
    };

    // Focus first element on mount
    firstElement?.focus();

    container.addEventListener("keydown", handleKeyDown);
    return () => container.removeEventListener("keydown", handleKeyDown);
  }, [isActive]);

  return containerRef;
}

/**
 * Hook for managing focus on route changes
 */
export function useFocusOnRouteChange() {
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // Focus main content on route change for screen readers
    const handleRouteChange = () => {
      mainRef.current?.focus();
    };

    window.addEventListener("popstate", handleRouteChange);
    return () => window.removeEventListener("popstate", handleRouteChange);
  }, []);

  return mainRef;
}

// ============================================================================
// Keyboard Navigation
// ============================================================================

/**
 * Hook for handling keyboard navigation in lists/grids
 */
export function useKeyboardNavigation<T extends HTMLElement>(
  items: unknown[],
  options: {
    orientation?: "horizontal" | "vertical" | "grid";
    wrap?: boolean;
    onSelect?: (index: number) => void;
  } = {}
) {
  const { orientation = "vertical", wrap = true, onSelect } = options;
  const [focusedIndex, setFocusedIndex] = useState(0);
  const containerRef = useRef<T | null>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const isVertical = orientation === "vertical";
      const _isHorizontal = orientation === "horizontal";
      const prevKey = isVertical ? "ArrowUp" : "ArrowLeft";
      const nextKey = isVertical ? "ArrowDown" : "ArrowRight";

      if (e.key === prevKey) {
        e.preventDefault();
        setFocusedIndex(prev => {
          const newIndex = prev - 1;
          return newIndex < 0 ? (wrap ? items.length - 1 : 0) : newIndex;
        });
      } else if (e.key === nextKey) {
        e.preventDefault();
        setFocusedIndex(prev => {
          const newIndex = prev + 1;
          return newIndex >= items.length
            ? wrap
              ? 0
              : items.length - 1
            : newIndex;
        });
      } else if (e.key === "Home") {
        e.preventDefault();
        setFocusedIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setFocusedIndex(items.length - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect?.(focusedIndex);
      }
    },
    [items.length, orientation, wrap, focusedIndex, onSelect]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.addEventListener("keydown", handleKeyDown);
    return () => container.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return { containerRef, focusedIndex, setFocusedIndex };
}

// ============================================================================
// Screen Reader Utilities
// ============================================================================

/**
 * Announce message to screen readers
 */
export function announce(
  message: string,
  priority: "polite" | "assertive" = "polite"
) {
  const announcement = document.createElement("div");
  announcement.setAttribute("role", "status");
  announcement.setAttribute("aria-live", priority);
  announcement.setAttribute("aria-atomic", "true");
  announcement.className = "sr-only";
  announcement.textContent = message;

  document.body.appendChild(announcement);

  // Remove after announcement
  setTimeout(() => {
    document.body.removeChild(announcement);
  }, 1000);
}

/**
 * Hook for managing live region announcements
 */
export function useLiveRegion(_priority: "polite" | "assertive" = "polite") {
  const announce = useCallback((message: string) => {
    const region = document.getElementById("a11y-live-region");
    if (region) {
      region.textContent = message;
      // Clear after delay to allow repeat announcements
      setTimeout(() => {
        region.textContent = "";
      }, 100);
    }
  }, []);

  return announce;
}

// ============================================================================
// Color & Contrast
// ============================================================================

/**
 * Calculate relative luminance of a color
 */
export function getLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map(c => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/**
 * Calculate contrast ratio between two colors
 */
export function getContrastRatio(color1: string, color2: string): number {
  const parseHex = (hex: string) => {
    const h = hex.replace("#", "");
    return [
      parseInt(h.substr(0, 2), 16),
      parseInt(h.substr(2, 2), 16),
      parseInt(h.substr(4, 2), 16),
    ];
  };

  const [r1, g1, b1] = parseHex(color1);
  const [r2, g2, b2] = parseHex(color2);

  const l1 = getLuminance(r1, g1, b1);
  const l2 = getLuminance(r2, g2, b2);

  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Check if contrast meets WCAG requirements
 * @param ratio Contrast ratio
 * @param level 'AA' or 'AAA'
 * @param isLargeText Whether text is large (>=18pt or >=14pt bold)
 */
export function meetsContrastRequirement(
  ratio: number,
  level: "AA" | "AAA" = "AA",
  isLargeText: boolean = false
): boolean {
  if (level === "AAA") {
    return isLargeText ? ratio >= 4.5 : ratio >= 7;
  }
  return isLargeText ? ratio >= 3 : ratio >= 4.5;
}

// ============================================================================
// Reduced Motion
// ============================================================================

/**
 * Hook for respecting user's reduced motion preference
 */
export function useReducedMotion(): boolean {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  return prefersReducedMotion;
}

// ============================================================================
// ID Generation
// ============================================================================

let idCounter = 0;

/**
 * Generate unique ID for form associations
 */
export function useUniqueId(prefix: string = "a11y"): string {
  const idRef = useRef<string | null>(null);

  if (!idRef.current) {
    idRef.current = `${prefix}-${++idCounter}`;
  }

  return idRef.current;
}

// ============================================================================
// ARIA Helpers
// ============================================================================

/**
 * Get appropriate aria-live value based on importance
 */
export function getAriaLive(
  importance: "low" | "medium" | "high"
): "off" | "polite" | "assertive" {
  switch (importance) {
    case "high":
      return "assertive";
    case "medium":
      return "polite";
    default:
      return "off";
  }
}

/**
 * Build aria-describedby from multiple IDs
 */
export function combineAriaDescribedBy(
  ...ids: (string | undefined | null)[]
): string | undefined {
  const filtered = ids.filter(Boolean);
  return filtered.length > 0 ? filtered.join(" ") : undefined;
}

// ============================================================================
// Skip Links
// ============================================================================

export const SkipLinks = {
  mainContent: "skip-to-main",
  navigation: "skip-to-nav",
  search: "skip-to-search",
};

/**
 * CSS class for visually hiding content but keeping it accessible
 */
export const srOnlyClass = "sr-only";
export const srOnlyFocusableClass = "sr-only-focusable";
