/**
 * Goal Progress Tracking
 *
 * Calculates and tracks progress toward user-stated goals from onboarding.
 * Provides milestone tracking, trend analysis, and achievement detection.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #6
 */

import type { PrimaryGoal } from "./goal-widget-mapping";

// Re-export for convenience
export type { PrimaryGoal };

// ============================================================================
// Types
// ============================================================================

/**
 * Goal metric configuration
 */
interface GoalMetricConfig {
  /** Database column or computed field */
  metric: string;
  /** How to interpret higher values */
  direction: "up" | "down";
  /** Display format */
  format: "currency" | "number" | "percent" | "ratio";
  /** Default target if user hasn't set one */
  defaultTarget?: number;
  /** Unit label for display */
  unit?: string;
}

/**
 * Goal progress snapshot
 */
export interface GoalProgress {
  goal: PrimaryGoal;
  goalLabel: string;
  /** Current period value */
  currentValue: number;
  /** Previous period value for comparison */
  previousValue: number;
  /** User-set or default target */
  targetValue: number | null;
  /** Progress toward target (0-100+) */
  progressPercent: number | null;
  /** Period-over-period change */
  changePercent: number;
  /** Trend direction */
  trend: "improving" | "stable" | "declining";
  /** Status for traffic light display */
  status: "on_track" | "at_risk" | "off_track" | "achieved" | "no_target";
  /** Human-readable status message */
  statusMessage: string;
  /** Milestones achieved */
  milestones: GoalMilestone[];
  /** Format configuration */
  format: GoalMetricConfig["format"];
  unit?: string;
}

/**
 * Goal milestone
 */
export interface GoalMilestone {
  id: string;
  label: string;
  threshold: number;
  achieved: boolean;
  achievedAt?: string;
}

/**
 * Goal progress input data
 */
export interface GoalProgressInput {
  goal: PrimaryGoal;
  currentPeriodMetrics: Record<string, number>;
  previousPeriodMetrics: Record<string, number>;
  userTarget?: number;
  periodLabel?: string;
}

// ============================================================================
// Goal Metric Configurations
// ============================================================================

/**
 * Maps goals to their primary tracking metric
 */
const GOAL_METRIC_CONFIG: Record<PrimaryGoal, GoalMetricConfig> = {
  leads: {
    metric: "conversions",
    direction: "up",
    format: "number",
    defaultTarget: 100,
    unit: "leads",
  },
  sales: {
    metric: "revenue",
    direction: "up",
    format: "currency",
    defaultTarget: 10000,
    unit: "",
  },
  revenue: {
    metric: "revenue",
    direction: "up",
    format: "currency",
    defaultTarget: 25000,
    unit: "",
  },
  roas: {
    metric: "roas",
    direction: "up",
    format: "ratio",
    defaultTarget: 3.0,
    unit: "x",
  },
  awareness: {
    metric: "impressions",
    direction: "up",
    format: "number",
    defaultTarget: 100000,
    unit: "impressions",
  },
  calls: {
    metric: "calls",
    direction: "up",
    format: "number",
    defaultTarget: 50,
    unit: "calls",
  },
  store_visits: {
    metric: "store_visits",
    direction: "up",
    format: "number",
    defaultTarget: 200,
    unit: "visits",
  },
  cost_optimization: {
    metric: "cpa",
    direction: "down",
    format: "currency",
    defaultTarget: 25,
    unit: "",
  },
  channel_optimization: {
    metric: "roas",
    direction: "up",
    format: "ratio",
    defaultTarget: 2.5,
    unit: "x",
  },
};

/**
 * Human-readable goal labels
 */
const GOAL_LABELS: Record<PrimaryGoal, string> = {
  leads: "Lead Generation",
  sales: "Sales Growth",
  revenue: "Revenue Growth",
  roas: "Return on Ad Spend",
  awareness: "Brand Awareness",
  calls: "Call Volume",
  store_visits: "Store Visits",
  cost_optimization: "Cost Efficiency",
  channel_optimization: "Channel Performance",
};

// ============================================================================
// Progress Calculation
// ============================================================================

/**
 * Calculate goal progress from metrics
 */
export function calculateGoalProgress(input: GoalProgressInput): GoalProgress {
  const config = GOAL_METRIC_CONFIG[input.goal];
  const label = GOAL_LABELS[input.goal];

  // Extract metric values
  const currentValue = input.currentPeriodMetrics[config.metric] ?? 0;
  const previousValue = input.previousPeriodMetrics[config.metric] ?? 0;
  const targetValue = input.userTarget ?? config.defaultTarget ?? null;

  // Calculate change
  const changePercent =
    previousValue > 0
      ? ((currentValue - previousValue) / previousValue) * 100
      : currentValue > 0
        ? 100
        : 0;

  // Determine trend (accounting for direction preference)
  const trend = determineTrend(changePercent, config.direction);

  // Calculate progress toward target
  let progressPercent: number | null = null;
  if (targetValue !== null && targetValue > 0) {
    if (config.direction === "up") {
      progressPercent = (currentValue / targetValue) * 100;
    } else {
      // For "down" metrics (like CPA), lower is better
      progressPercent =
        targetValue > 0 ? (targetValue / currentValue) * 100 : 0;
    }
  }

  // Determine status
  const status = determineStatus(progressPercent, trend, config.direction);
  const statusMessage = generateStatusMessage(
    status,
    input.goal,
    changePercent,
    progressPercent
  );

  // Generate milestones
  const milestones = generateMilestones(
    input.goal,
    currentValue,
    targetValue,
    config
  );

  return {
    goal: input.goal,
    goalLabel: label,
    currentValue,
    previousValue,
    targetValue,
    progressPercent,
    changePercent: Math.round(changePercent * 10) / 10,
    trend,
    status,
    statusMessage,
    milestones,
    format: config.format,
    unit: config.unit,
  };
}

/**
 * Determine trend direction
 */
function determineTrend(
  changePercent: number,
  direction: "up" | "down"
): "improving" | "stable" | "declining" {
  const threshold = 5; // 5% change threshold for "stable"

  if (Math.abs(changePercent) < threshold) {
    return "stable";
  }

  if (direction === "up") {
    return changePercent > 0 ? "improving" : "declining";
  } else {
    // For "down" metrics, decreasing is improving
    return changePercent < 0 ? "improving" : "declining";
  }
}

/**
 * Determine goal status
 */
function determineStatus(
  progressPercent: number | null,
  trend: "improving" | "stable" | "declining",
  direction: "up" | "down"
): GoalProgress["status"] {
  if (progressPercent === null) {
    return "no_target";
  }

  if (progressPercent >= 100) {
    return "achieved";
  }

  if (progressPercent >= 75 || trend === "improving") {
    return "on_track";
  }

  if (progressPercent >= 50 || trend === "stable") {
    return "at_risk";
  }

  return "off_track";
}

/**
 * Generate human-readable status message
 */
function generateStatusMessage(
  status: GoalProgress["status"],
  goal: PrimaryGoal,
  changePercent: number,
  progressPercent: number | null
): string {
  const changeDir = changePercent >= 0 ? "up" : "down";
  const absChange = Math.abs(Math.round(changePercent));

  switch (status) {
    case "achieved":
      return `Goal achieved! You've hit your ${GOAL_LABELS[goal].toLowerCase()} target.`;
    case "on_track":
      return `On track - ${absChange}% ${changeDir} this period. Keep it up!`;
    case "at_risk":
      return `Needs attention - progress has slowed. Consider adjusting strategy.`;
    case "off_track":
      return `Off track - ${absChange}% ${changeDir}. Review your approach.`;
    case "no_target":
      return `${absChange}% ${changeDir} this period. Set a target to track progress.`;
    default:
      return "";
  }
}

/**
 * Generate milestone markers for goal
 */
function generateMilestones(
  goal: PrimaryGoal,
  currentValue: number,
  targetValue: number | null,
  config: GoalMetricConfig
): GoalMilestone[] {
  if (targetValue === null) return [];

  const milestones: GoalMilestone[] = [];
  const thresholds = [25, 50, 75, 100];

  for (const pct of thresholds) {
    let threshold: number;
    if (config.direction === "up") {
      threshold = (targetValue * pct) / 100;
    } else {
      // For "down" metrics, milestones are reductions
      threshold =
        targetValue +
        ((config.defaultTarget ?? targetValue) - targetValue) * (1 - pct / 100);
    }

    const achieved =
      config.direction === "up"
        ? currentValue >= threshold
        : currentValue <= threshold;

    milestones.push({
      id: `${goal}_${pct}`,
      label: `${pct}% of goal`,
      threshold,
      achieved,
      achievedAt: achieved ? new Date().toISOString() : undefined,
    });
  }

  return milestones;
}

// ============================================================================
// Multi-Goal Progress
// ============================================================================

/**
 * Calculate progress for multiple goals
 */
export function calculateMultiGoalProgress(
  goals: PrimaryGoal[],
  currentMetrics: Record<string, number>,
  previousMetrics: Record<string, number>,
  userTargets?: Partial<Record<PrimaryGoal, number>>
): GoalProgress[] {
  return goals.map(goal =>
    calculateGoalProgress({
      goal,
      currentPeriodMetrics: currentMetrics,
      previousPeriodMetrics: previousMetrics,
      userTarget: userTargets?.[goal],
    })
  );
}

/**
 * Get overall progress summary across all goals
 */
export function getOverallProgressSummary(progressItems: GoalProgress[]): {
  totalGoals: number;
  achieved: number;
  onTrack: number;
  atRisk: number;
  offTrack: number;
  overallStatus: "excellent" | "good" | "needs_attention" | "critical";
  summary: string;
} {
  const counts = {
    achieved: 0,
    on_track: 0,
    at_risk: 0,
    off_track: 0,
    no_target: 0,
  };

  for (const item of progressItems) {
    counts[item.status]++;
  }

  const totalGoals = progressItems.length;
  const activeGoals = totalGoals - counts.no_target;

  let overallStatus: "excellent" | "good" | "needs_attention" | "critical";
  let summary: string;

  const successRate =
    activeGoals > 0 ? (counts.achieved + counts.on_track) / activeGoals : 0;

  if (successRate >= 0.8) {
    overallStatus = "excellent";
    summary = "Great progress! Most goals are on track or achieved.";
  } else if (successRate >= 0.5) {
    overallStatus = "good";
    summary = "Making progress on your goals. Some areas need attention.";
  } else if (successRate >= 0.25) {
    overallStatus = "needs_attention";
    summary = "Several goals need attention. Review your strategy.";
  } else {
    overallStatus = "critical";
    summary = "Goals are off track. Consider adjusting targets or approach.";
  }

  return {
    totalGoals,
    achieved: counts.achieved,
    onTrack: counts.on_track,
    atRisk: counts.at_risk,
    offTrack: counts.off_track,
    overallStatus,
    summary,
  };
}

// ============================================================================
// Formatting Utilities
// ============================================================================

/**
 * Format value for display based on goal type
 */
export function formatGoalValue(
  value: number,
  format: GoalMetricConfig["format"],
  unit?: string
): string {
  let formatted: string;

  switch (format) {
    case "currency":
      formatted = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(value);
      break;
    case "percent":
      formatted = `${value.toFixed(1)}%`;
      break;
    case "ratio":
      formatted = `${value.toFixed(2)}${unit || "x"}`;
      break;
    case "number":
    default:
      formatted = new Intl.NumberFormat("en-US").format(Math.round(value));
      if (unit) formatted += ` ${unit}`;
      break;
  }

  return formatted;
}
