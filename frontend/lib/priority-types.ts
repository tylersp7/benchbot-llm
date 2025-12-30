/**
 * Priority Types - Unified priority tier definitions
 *
 * Extends the implicit 5-tier system from zero-lead-guidance.ts into
 * explicit types with accuracy integration support.
 *
 * @see lib/zero-lead-guidance.ts - Original priority system
 * @see lib/accuracy-gating.ts - Confidence-based adjustments
 */

/**
 * 6-tier priority system
 *
 * Mapping from original numeric priorities:
 * - 1 -> CRITICAL (system failures, tracking broken)
 * - 2 -> URGENT (zero leads, data gaps)
 * - 3 -> HIGH (low volume, declining trends)
 * - 4 -> MEDIUM (optimization opportunities)
 * - 5 -> LOW (maintenance tasks)
 * - new -> INFORMATIONAL (insights, no action needed)
 */
export type PriorityTier =
  | "CRITICAL"
  | "URGENT"
  | "HIGH"
  | "MEDIUM"
  | "LOW"
  | "INFORMATIONAL";

/**
 * Numeric priority values for sorting
 */
export const PRIORITY_ORDER: Record<PriorityTier, number> = {
  CRITICAL: 1,
  URGENT: 2,
  HIGH: 3,
  MEDIUM: 4,
  LOW: 5,
  INFORMATIONAL: 6,
};

/**
 * Map legacy numeric priorities to new tier system
 */
export function legacyPriorityToTier(priority: number): PriorityTier {
  switch (priority) {
    case 1:
      return "CRITICAL";
    case 2:
      return "URGENT";
    case 3:
      return "HIGH";
    case 4:
      return "MEDIUM";
    case 5:
      return "LOW";
    default:
      return "INFORMATIONAL";
  }
}

/**
 * Map tier to legacy numeric priority
 */
export function tierToLegacyPriority(tier: PriorityTier): number {
  return PRIORITY_ORDER[tier];
}

/**
 * Confidence level for guidance
 */
export type ConfidenceLevel = "high" | "medium" | "low" | "unknown";

/**
 * Signal source types for priority calculation
 */
export type SignalSource =
  // Existing signals (from zero-lead-guidance)
  | "leads_count"
  | "conversions_count"
  | "clicks_count"
  | "spend_amount"
  | "reliability_warnings"
  // New accuracy signals
  | "forecast_confidence"
  | "forecast_trend"
  | "smape_badge"
  // New platform signals
  | "platform_health"
  | "connection_status"
  | "data_freshness";

/**
 * Signal contribution to priority
 */
export interface SignalContribution {
  source: SignalSource;
  value: number | string | boolean;
  impact: "positive" | "negative" | "neutral";
  weight: number;
}

/**
 * Priority action with full context
 */
export interface PriorityAction {
  id: string;
  tier: PriorityTier;
  title: string;
  description: string;
  actionUrl?: string;
  signals: SignalContribution[];
  confidenceLevel: ConfidenceLevel;
  accuracyGated: boolean;
  originalTier?: PriorityTier;
  adjustmentReason?: string;
}

/**
 * Priority tier display properties
 */
export interface TierDisplay {
  label: string;
  color: string;
  bgColor: string;
  icon: string;
}

/**
 * Get display properties for a priority tier
 */
export function getTierDisplay(tier: PriorityTier): TierDisplay {
  switch (tier) {
    case "CRITICAL":
      return {
        label: "Critical",
        color: "#DC2626",
        bgColor: "#FEE2E2",
        icon: "AlertTriangle",
      };
    case "URGENT":
      return {
        label: "Urgent",
        color: "#EA580C",
        bgColor: "#FFEDD5",
        icon: "AlertCircle",
      };
    case "HIGH":
      return {
        label: "High",
        color: "#CA8A04",
        bgColor: "#FEF9C3",
        icon: "ArrowUp",
      };
    case "MEDIUM":
      return {
        label: "Medium",
        color: "#2563EB",
        bgColor: "#DBEAFE",
        icon: "Info",
      };
    case "LOW":
      return {
        label: "Low",
        color: "#6B7280",
        bgColor: "#F3F4F6",
        icon: "Clock",
      };
    case "INFORMATIONAL":
      return {
        label: "Info",
        color: "#64748B",
        bgColor: "#F1F5F9",
        icon: "Lightbulb",
      };
  }
}

/**
 * Sort priority actions by tier
 */
export function sortByPriority(actions: PriorityAction[]): PriorityAction[] {
  return [...actions].sort(
    (a, b) => PRIORITY_ORDER[a.tier] - PRIORITY_ORDER[b.tier]
  );
}

/**
 * Filter actions by minimum tier
 */
export function filterByMinTier(
  actions: PriorityAction[],
  minTier: PriorityTier
): PriorityAction[] {
  const minOrder = PRIORITY_ORDER[minTier];
  return actions.filter((a) => PRIORITY_ORDER[a.tier] <= minOrder);
}

/**
 * Group actions by tier
 */
export function groupByTier(
  actions: PriorityAction[]
): Record<PriorityTier, PriorityAction[]> {
  const groups: Record<PriorityTier, PriorityAction[]> = {
    CRITICAL: [],
    URGENT: [],
    HIGH: [],
    MEDIUM: [],
    LOW: [],
    INFORMATIONAL: [],
  };

  for (const action of actions) {
    groups[action.tier].push(action);
  }

  return groups;
}
