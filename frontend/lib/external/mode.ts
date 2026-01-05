/**
 * External Signals Mode Configuration for BenchBot
 *
 * REASONING:
 * Provides flexible configuration for external data enrichment sources,
 * allowing cost control and feature toggling across development, staging,
 * and production environments.
 *
 * DESIGN DECISIONS:
 * - Three-tier mode system (stub/cheap/live) for graduated feature access
 * - Environment variable-driven configuration
 * - Safe defaults to prevent accidental cost escalation
 * - Case-insensitive mode parsing for user convenience
 *
 * MODES:
 * - **stub**: Demo data for development and testing (zero cost)
 *   - Returns synthetic/hardcoded external signal data
 *   - No API calls to external vendors
 *   - Suitable for CI/CD pipelines and local development
 *
 * - **cheap**: Free data sources only (zero cost)
 *   - Google Trends public data
 *   - Wikipedia page views
 *   - Calendar events (holidays, industry dates)
 *   - Internal historical data
 *   - Rate-limited but no monetary cost
 *
 * - **live**: Paid vendor APIs (variable cost)
 *   - SEMrush competitive intelligence
 *   - Ahrefs backlink data
 *   - Moz domain authority
 *   - SimilarWeb traffic estimates
 *   - Requires API keys and active subscriptions
 *
 * ENVIRONMENT VARIABLES:
 * - EXTERNAL_MODE: Set to "stub", "cheap", or "live" (default: "stub")
 * - CHEAP_SOURCES: Comma-separated list of cheap sources to enable
 *   (default: "gtrends,wikipedia,calendar,internal")
 *
 * USAGE:
 * ```typescript
 * const mode = resolveExternalMode();
 * if (mode === 'live') {
 *   // Use paid vendor APIs
 *   await fetchSEMrushData(keyword);
 * } else if (mode === 'cheap') {
 *   // Use free sources only
 *   await fetchGoogleTrends(keyword);
 * } else {
 *   // Return stub data
 *   return getStubExternalSignals();
 * }
 * ```
 */

type ExternalMode = "stub" | "cheap" | "live";

const DEFAULT_MODE: ExternalMode = "stub";
const DEFAULT_CHEAP_SOURCES = [
  "gtrends",
  "wikipedia",
  "calendar",
  "internal",
  "fred",
  "bls",
  "census",
  "gdelt",
];

const normalize = (value: string | undefined): string | undefined =>
  value?.trim().toLowerCase() || undefined;

/**
 * Resolve the active external signals mode from environment variables
 *
 * @returns Current mode ("stub", "cheap", or "live")
 *
 * @example
 * // With EXTERNAL_MODE=live
 * const mode = resolveExternalMode();
 * // Returns: "live"
 *
 * @example
 * // With EXTERNAL_MODE unset or invalid
 * const mode = resolveExternalMode();
 * // Returns: "stub" (safe default)
 */
export function resolveExternalMode(): ExternalMode {
  const mode = normalize(process.env.EXTERNAL_MODE);
  if (mode === "cheap" || mode === "live" || mode === "stub") {
    return mode;
  }
  return DEFAULT_MODE;
}

/**
 * Get the list of enabled cheap data sources
 *
 * @returns Array of enabled cheap source identifiers
 *
 * AVAILABLE SOURCES:
 * - gtrends: Google Trends public data
 * - wikipedia: Wikipedia page view statistics
 * - calendar: Industry event calendar and holidays
 * - internal: Historical internal data and benchmarks
 * - fred: Federal Reserve Economic Data
 * - bls: Bureau of Labor Statistics data (unemployment, CPI)
 * - census: Census Bureau retail sales and economic indicators
 * - gdelt: GDELT Project global event data
 *
 * @example
 * // With CHEAP_SOURCES="gtrends,wikipedia"
 * const sources = enabledCheapSources();
 * // Returns: ["gtrends", "wikipedia"]
 *
 * @example
 * // With CHEAP_SOURCES unset
 * const sources = enabledCheapSources();
 * // Returns: ["gtrends", "wikipedia", "calendar", "internal"]
 *
 * @example
 * // Usage in conditional logic
 * const sources = enabledCheapSources();
 * if (sources.includes('gtrends')) {
 *   await fetchGoogleTrendsData(keyword);
 * }
 */
export function enabledCheapSources(): string[] {
  const raw = process.env.CHEAP_SOURCES;
  if (!raw) {
    return [...DEFAULT_CHEAP_SOURCES];
  }
  const list = raw
    .split(",")
    .map(value => normalize(value))
    .filter((value): value is string => Boolean(value));

  if (list.length === 0) {
    return [...DEFAULT_CHEAP_SOURCES];
  }

  return Array.from(new Set(list));
}
