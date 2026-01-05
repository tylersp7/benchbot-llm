/**
 * Data Readiness Assessment (Spec #3: Zero-Lead Handling)
 *
 * REASONING:
 * Prevents misleading KPIs by detecting insufficient data conditions
 * and suppressing derived metrics when denominators are zero or too small.
 *
 * DESIGN DECISIONS:
 * - Three-tier readiness system (gathering/limited/ready)
 * - Configurable thresholds for different business contexts
 * - Deterministic decision table based on sample sizes
 * - Safe math utilities prevent division by zero
 * - Integration with Spec #1 reliability warnings
 *
 * EXAMPLE:
 * - CPL when leads=0 → suppressed=true, suppressedReason="Gathering data"
 * - CVR when clicks<200 → suppressed=true, suppressedReason="Insufficient clicks"
 */

import { DataReadiness, MetricEntry, ReliabilityWarning } from "./report-dto";

/**
 * Configurable thresholds for readiness assessment
 */
export interface ReadinessConfig {
  minClicksForCVR: number; // Default: 200
  minConversionsForCVR: number; // Default: 5
  minLeadsForCPL: number; // Default: 5
  minLookbackDays: number; // Default: 7
  minSpendForEfficiency: number; // Default: 100
}

/**
 * Default configuration aligned with Spec #3
 */
export const DEFAULT_READINESS_CONFIG: ReadinessConfig = {
  minClicksForCVR: 200,
  minConversionsForCVR: 5,
  minLeadsForCPL: 5,
  minLookbackDays: 7,
  minSpendForEfficiency: 100,
};

/**
 * Metric data for readiness assessment
 */
export interface MetricData {
  leads?: number | null;
  conversions?: number | null;
  clicks?: number | null;
  impressions?: number | null;
  spend?: number | null;
}

/**
 * Readiness assessment result
 */
export interface ReadinessResult {
  readiness: DataReadiness;
  suppressed?: boolean;
  suppressedReason?: string;
}

// ============================================================================
// SAFE MATH UTILITIES (Spec #3, Section 5: Computation Guardrails)
// ============================================================================

/**
 * Safe division with null propagation
 *
 * REASONING:
 * Prevents division by zero errors and returns null for invalid inputs.
 * Used for all derived metrics (CPL, CVR, CPA, etc.)
 *
 * @param num Numerator (can be null/undefined)
 * @param den Denominator (can be null/undefined)
 * @returns Ratio or null if invalid
 */
export const safeDivide = (
  num?: number | null,
  den?: number | null
): number | null => {
  if (den === null || den === undefined || den === 0) return null;
  if (num === null || num === undefined) return null;
  if (!Number.isFinite(num) || !Number.isFinite(den)) return null;
  return num / den;
};

/**
 * Normalize near-zero values to exactly zero
 *
 * REASONING:
 * Prevents "-0.0%" and "0.00000001" artifacts from floating point math.
 * Improves user experience with clean zero displays.
 *
 * @param v Value to normalize
 * @param eps Epsilon threshold (default: 1e-6)
 * @returns Normalized value
 */
export const normalizeZero = (v: number, eps = 1e-6): number => {
  if (!isFinite(v)) return 0;
  return Math.abs(v) < eps ? 0 : v;
};

/**
 * Format percentage with proper sign and normalization
 *
 * REASONING:
 * Consistent percentage formatting across UI with proper zero handling.
 * Uses minus sign (−) instead of hyphen (-) for negative values.
 *
 * @param d Decimal value (0.15 = 15%)
 * @returns Formatted percentage string
 */
export const fmtPercent = (d?: number | null): string => {
  if (d === null || d === undefined || !Number.isFinite(d)) return "—";
  const normalized = normalizeZero(d);
  if (normalized === 0) return "0.0%";
  const abs = Math.abs(normalized * 100);
  return `${normalized > 0 ? "+" : "−"}${abs.toFixed(1)}%`;
};

/**
 * Format currency with proper null handling
 *
 * @param v Currency value
 * @returns Formatted currency string
 */
export const fmtMoney = (v?: number | null): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return "N/A";
  return `$${v.toFixed(2)}`;
};

/**
 * Growth trend description without "-0.0%" artifacts
 *
 * @param d Decimal change value
 * @returns Human-readable trend description
 */
export const growthCopy = (d?: number | null): string => {
  if (d === null || d === undefined || !Number.isFinite(d))
    return "Trend is stable";
  const normalized = normalizeZero(d);
  if (normalized === 0) return "Trend is stable";
  if (Math.abs(normalized) < 0.0005) return "Trend is stable";
  return normalized > 0 ? "Trend is increasing" : "Trend is decreasing";
};

// ============================================================================
// READINESS ASSESSMENT LOGIC (Spec #3, Section 4: Readiness Rules)
// ============================================================================

/**
 * Assess readiness for a specific metric
 *
 * REASONING:
 * Implements the deterministic decision table from Spec #3.
 * Each metric has specific conditions that determine if it should be suppressed.
 *
 * DECISION TABLE:
 * - Leads = 0 → gathering, suppress CPL/CVR
 * - Conversions = 0 → gathering, CVR N/A
 * - Clicks < minClicks → limited, suppress CVR
 * - Spend < minSpend → limited, suppress efficiency metrics
 *
 * @param metric Metric label (e.g., "CPL", "CVR")
 * @param data Current metric data
 * @param config Readiness thresholds
 * @returns Readiness assessment result
 */
export function assessMetricReadiness(
  metric: string,
  data: MetricData,
  config: ReadinessConfig = DEFAULT_READINESS_CONFIG
): ReadinessResult {
  const leads = data.leads ?? 0;
  const conversions = data.conversions ?? 0;
  const clicks = data.clicks ?? 0;
  const spend = data.spend ?? 0;

  // ====== PRIMARY METRICS (never suppressed) ======
  const primaryMetrics = [
    "Spend",
    "Impressions",
    "Clicks",
    "Leads",
    "Conversions",
  ];
  if (primaryMetrics.includes(metric)) {
    // Even if zero, we show the actual count
    if (leads === 0 && metric === "Leads") {
      return {
        readiness: "gathering",
        suppressed: false, // Show "0 Leads"
      };
    }
    if (conversions === 0 && metric === "Conversions") {
      return {
        readiness: "gathering",
        suppressed: false, // Show "0 Conversions"
      };
    }
    return { readiness: "ready" };
  }

  // ====== DERIVED METRICS (suppressed when denominators insufficient) ======

  // CPL (Cost Per Lead) - requires leads
  if (metric === "CPL") {
    if (leads === 0) {
      return {
        readiness: "gathering",
        suppressed: true,
        suppressedReason: "Gathering lead data",
      };
    }
    if (leads < config.minLeadsForCPL) {
      return {
        readiness: "limited",
        suppressed: true,
        suppressedReason: `Insufficient leads (${leads} < ${config.minLeadsForCPL})`,
      };
    }
    if (spend < config.minSpendForEfficiency) {
      return {
        readiness: "limited",
        suppressed: false, // Show value but flag as limited
      };
    }
    return { readiness: "ready" };
  }

  // CVR (Conversion Rate) - requires clicks and conversions
  if (metric === "CVR") {
    if (conversions === 0) {
      return {
        readiness: "gathering",
        suppressed: true,
        suppressedReason: "Gathering conversion data",
      };
    }
    if (clicks < config.minClicksForCVR) {
      return {
        readiness: "limited",
        suppressed: true,
        suppressedReason: `Insufficient clicks (${clicks} < ${config.minClicksForCVR})`,
      };
    }
    if (conversions < config.minConversionsForCVR) {
      return {
        readiness: "limited",
        suppressed: false, // Show value but flag as limited
      };
    }
    return { readiness: "ready" };
  }

  // CPA (Cost Per Acquisition) - requires conversions
  if (metric === "CPA") {
    if (conversions === 0) {
      return {
        readiness: "gathering",
        suppressed: true,
        suppressedReason: "Gathering conversion data",
      };
    }
    if (conversions < config.minConversionsForCVR) {
      return {
        readiness: "limited",
        suppressed: true,
        suppressedReason: `Insufficient conversions (${conversions} < ${config.minConversionsForCVR})`,
      };
    }
    if (spend < config.minSpendForEfficiency) {
      return {
        readiness: "limited",
        suppressed: false,
      };
    }
    return { readiness: "ready" };
  }

  // CTR (Click-Through Rate) - requires impressions and clicks
  if (metric === "CTR") {
    if (clicks === 0) {
      return {
        readiness: "gathering",
        suppressed: true,
        suppressedReason: "Gathering click data",
      };
    }
    return { readiness: "ready" };
  }

  // CPC (Cost Per Click) - requires clicks
  if (metric === "CPC") {
    if (clicks === 0) {
      return {
        readiness: "gathering",
        suppressed: true,
        suppressedReason: "Gathering click data",
      };
    }
    if (spend < config.minSpendForEfficiency) {
      return {
        readiness: "limited",
        suppressed: false,
      };
    }
    return { readiness: "ready" };
  }

  // CPM (Cost Per Mille) - requires impressions
  if (metric === "CPM") {
    if ((data.impressions ?? 0) === 0) {
      return {
        readiness: "gathering",
        suppressed: true,
        suppressedReason: "Gathering impression data",
      };
    }
    if (spend < config.minSpendForEfficiency) {
      return {
        readiness: "limited",
        suppressed: false,
      };
    }
    return { readiness: "ready" };
  }

  // Default: ready (for any unknown metrics)
  return { readiness: "ready" };
}

/**
 * Calculate global readiness from reliability warnings
 *
 * REASONING:
 * Determines overall data maturity state for the entire report.
 * Uses most severe readiness state from all warnings.
 *
 * PRIORITY:
 * gathering > limited > ready
 *
 * INTEGRATION:
 * Builds on Spec #1 reliability warnings to provide global state.
 *
 * @param warnings Array of reliability warnings from Spec #1
 * @returns Global readiness state
 */
export function calculateGlobalReadiness(
  warnings: ReliabilityWarning[]
): DataReadiness {
  if (!warnings || warnings.length === 0) {
    return "ready";
  }

  // Check for critical warnings that indicate "gathering" state
  const criticalCodes = ["NO_LEADS", "LOW_CONVERSIONS"];
  const hasCritical = warnings.some(
    w => w.level === "critical" && criticalCodes.includes(w.code)
  );
  if (hasCritical) {
    return "gathering";
  }

  // Check for caution warnings that indicate "limited" state
  const cautionCodes = ["LOW_CLICKS", "SHORT_WINDOW", "DATA_GAP"];
  const hasCaution = warnings.some(
    w => w.level === "caution" && cautionCodes.includes(w.code)
  );
  if (hasCaution) {
    return "limited";
  }

  // If only info warnings, still ready
  return "ready";
}

/**
 * Enhance metric entry with readiness assessment
 *
 * REASONING:
 * Applies readiness logic to a MetricEntry and updates its fields.
 * Used during report generation to enrich each metric.
 *
 * @param metric Metric entry to enhance
 * @param data Current metric data for assessment
 * @param config Readiness thresholds
 * @returns Enhanced metric entry
 */
export function enhanceMetricWithReadiness(
  metric: MetricEntry,
  data: MetricData,
  config: ReadinessConfig = DEFAULT_READINESS_CONFIG
): MetricEntry {
  const assessment = assessMetricReadiness(metric.label, data, config);

  const enhanced: MetricEntry = {
    ...metric,
    readiness: assessment.readiness,
  };

  if (assessment.suppressed !== undefined) {
    enhanced.suppressed = assessment.suppressed;
  }

  if (assessment.suppressedReason !== undefined) {
    enhanced.suppressedReason = assessment.suppressedReason;
  }

  return enhanced;
}

/**
 * Get readiness badge color
 *
 * @param readiness Data readiness state
 * @returns Tailwind CSS color class
 */
export function getReadinessBadgeColor(readiness: DataReadiness): string {
  switch (readiness) {
    case "gathering":
      return "bg-yellow-100 text-yellow-800";
    case "limited":
      return "bg-orange-100 text-orange-800";
    case "ready":
      return "bg-green-100 text-green-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

/**
 * Get human-readable readiness label
 *
 * @param readiness Data readiness state
 * @returns Display label
 */
export function getReadinessLabel(readiness: DataReadiness): string {
  switch (readiness) {
    case "gathering":
      return "Gathering Data";
    case "limited":
      return "Limited Data";
    case "ready":
      return "Data Ready";
    default:
      return "Unknown";
  }
}

/**
 * Get readiness description for UI tooltips
 *
 * @param readiness Data readiness state
 * @returns Description text
 */
export function getReadinessDescription(readiness: DataReadiness): string {
  switch (readiness) {
    case "gathering":
      return "Insufficient data for reliable calculations. Some metrics are suppressed.";
    case "limited":
      return "Limited data available. Metrics shown with caution.";
    case "ready":
      return "Sufficient data for reliable business decisions.";
    default:
      return "";
  }
}
