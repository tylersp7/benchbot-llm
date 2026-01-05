/**
 * Responsive Design Constants
 *
 * Centralized breakpoints and responsive utilities.
 * Aligned with Tailwind CSS default breakpoints.
 */

/**
 * Tailwind CSS breakpoints in pixels
 */
export const BREAKPOINTS = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
} as const;

export type Breakpoint = keyof typeof BREAKPOINTS;

/**
 * Touch target sizes (Apple HIG recommends 44pt minimum)
 */
export const TOUCH_TARGETS = {
  minimum: 44, // Absolute minimum for accessibility
  comfortable: 48, // Comfortable tap target
  large: 56, // Large buttons, primary actions
} as const;

/**
 * Mobile typography scale
 */
export const MOBILE_TYPOGRAPHY = {
  "heading-1": "text-2xl font-bold", // Desktop: text-3xl
  "heading-2": "text-xl font-semibold", // Desktop: text-2xl
  "heading-3": "text-lg font-semibold", // Desktop: text-xl
  body: "text-base",
  "body-sm": "text-sm",
  caption: "text-xs",
} as const;

/**
 * Safe area CSS variable names
 */
export const SAFE_AREA_VARS = {
  top: "--safe-area-inset-top",
  right: "--safe-area-inset-right",
  bottom: "--safe-area-inset-bottom",
  left: "--safe-area-inset-left",
} as const;

/**
 * Mobile-first spacing scale
 */
export const MOBILE_SPACING = {
  cardPadding: "p-4", // Standard card padding on mobile
  sectionGap: "gap-4", // Gap between sections
  containerPadding: "px-4", // Container horizontal padding
  bottomTabHeight: 64, // Height of bottom tab bar in pixels
  headerHeight: 48, // Height of mobile header in pixels
} as const;

/**
 * Check if a width is considered mobile
 */
export function isMobileWidth(width: number): boolean {
  return width < BREAKPOINTS.sm;
}

/**
 * Check if a width is considered tablet
 */
export function isTabletWidth(width: number): boolean {
  return width >= BREAKPOINTS.sm && width < BREAKPOINTS.lg;
}

/**
 * Check if a width is considered desktop
 */
export function isDesktopWidth(width: number): boolean {
  return width >= BREAKPOINTS.lg;
}

/**
 * Get responsive class based on breakpoint
 * Useful for conditional class generation
 */
export function responsiveClass(
  base: string,
  breakpoints: Partial<Record<Breakpoint, string>>
): string {
  const classes = [base];

  for (const [bp, value] of Object.entries(breakpoints)) {
    if (value) {
      classes.push(`${bp}:${value}`);
    }
  }

  return classes.join(" ");
}
