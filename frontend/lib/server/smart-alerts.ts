/**
 * Smart Alert System
 *
 * Proactive notification system that generates alerts based on:
 * - Forecast-triggered alerts (when forecasts indicate action needed)
 * - External signal anomaly alerts (economic/market changes)
 * - Goal progress warnings (falling behind on stated objectives)
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #7
 */

import type { GoalProgress } from "./goal-progress";
import type { ExternalSignal } from "../external/types";

// ============================================================================
// Types
// ============================================================================

export type AlertSeverity = "critical" | "warning" | "info" | "positive";
export type AlertCategory =
  | "forecast"
  | "external_signal"
  | "goal_progress"
  | "anomaly"
  | "opportunity";

/**
 * Smart alert structure
 */
export interface SmartAlert {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  message: string;
  /** Call to action */
  action?: {
    label: string;
    type: "link" | "button" | "dismiss";
    href?: string;
  };
  /** Related metric or data point */
  context?: {
    metric?: string;
    currentValue?: number;
    previousValue?: number;
    changePercent?: number;
    threshold?: number;
  };
  /** When the alert was generated */
  createdAt: string;
  /** Optional expiration */
  expiresAt?: string;
  /** Has user dismissed this alert? */
  dismissed?: boolean;
}

/**
 * Forecast data for alert generation
 */
export interface ForecastAlertInput {
  platform: string;
  metric: string;
  currentValue: number;
  forecastValue: number;
  changePercent: number;
  confidence: number;
  trend: "increasing" | "stable" | "declining";
  horizon: 7 | 14 | 30;
}

/**
 * Alert generation configuration
 */
export interface AlertConfig {
  /** Minimum confidence to generate forecast alerts */
  minForecastConfidence: number;
  /** Minimum change percent to trigger forecast alert */
  minForecastChangePercent: number;
  /** Goal progress threshold for warning (0-100) */
  goalWarningThreshold: number;
  /** Goal progress threshold for critical (0-100) */
  goalCriticalThreshold: number;
  /** External signal change threshold for alert */
  externalSignalChangeThreshold: number;
}

const DEFAULT_CONFIG: AlertConfig = {
  minForecastConfidence: 0.6,
  minForecastChangePercent: 10,
  goalWarningThreshold: 50,
  goalCriticalThreshold: 25,
  externalSignalChangeThreshold: 10,
};

// ============================================================================
// Alert Generation Functions
// ============================================================================

/**
 * Generate unique alert ID
 */
function generateAlertId(category: AlertCategory, key: string): string {
  const date = new Date().toISOString().split("T")[0];
  return `${category}_${key}_${date}`;
}

/**
 * Generate alerts from forecast data
 */
export function generateForecastAlerts(
  forecasts: ForecastAlertInput[],
  config: AlertConfig = DEFAULT_CONFIG
): SmartAlert[] {
  const alerts: SmartAlert[] = [];
  const now = new Date().toISOString();

  for (const forecast of forecasts) {
    // Skip low-confidence forecasts
    if (forecast.confidence < config.minForecastConfidence) {
      continue;
    }

    const absChange = Math.abs(forecast.changePercent);

    // Skip small changes
    if (absChange < config.minForecastChangePercent) {
      continue;
    }

    // Determine severity and message based on trend and magnitude
    let severity: AlertSeverity;
    let title: string;
    let message: string;
    let action: SmartAlert["action"];

    if (forecast.trend === "declining") {
      if (absChange >= 20) {
        severity = "critical";
        title = `${forecast.platform} ${forecast.metric} dropping sharply`;
        message = `Forecast predicts ${forecast.changePercent.toFixed(0)}% decline in ${forecast.metric} over the next ${forecast.horizon} days. Immediate attention recommended.`;
        action = {
          label: "Review Platform",
          type: "link",
          href: `/dashboard?focus=${forecast.platform.toLowerCase()}`,
        };
      } else {
        severity = "warning";
        title = `${forecast.platform} performance softening`;
        message = `${forecast.metric} expected to decline ${absChange.toFixed(0)}% over ${forecast.horizon} days. Consider optimization.`;
        action = {
          label: "View Forecast",
          type: "link",
          href: "/dashboard#forecast",
        };
      }
    } else if (forecast.trend === "increasing") {
      if (absChange >= 15) {
        severity = "positive";
        title = `${forecast.platform} showing strong momentum`;
        message = `${forecast.metric} projected to increase ${forecast.changePercent.toFixed(0)}% over ${forecast.horizon} days. Consider scaling opportunity.`;
        action = {
          label: "Explore Opportunity",
          type: "link",
          href: `/dashboard?focus=${forecast.platform.toLowerCase()}`,
        };
      } else {
        severity = "info";
        title = `${forecast.platform} trending upward`;
        message = `${forecast.metric} expected to grow ${forecast.changePercent.toFixed(0)}% over ${forecast.horizon} days.`;
      }
    } else {
      // Stable - only alert if there's a significant context
      continue;
    }

    alerts.push({
      id: generateAlertId(
        "forecast",
        `${forecast.platform}_${forecast.metric}`
      ),
      category: "forecast",
      severity,
      title,
      message,
      action,
      context: {
        metric: forecast.metric,
        currentValue: forecast.currentValue,
        previousValue: forecast.forecastValue,
        changePercent: forecast.changePercent,
      },
      createdAt: now,
    });
  }

  return alerts;
}

/**
 * Generate alerts from goal progress data
 */
export function generateGoalProgressAlerts(
  goalProgress: GoalProgress[],
  config: AlertConfig = DEFAULT_CONFIG
): SmartAlert[] {
  const alerts: SmartAlert[] = [];
  const now = new Date().toISOString();

  for (const goal of goalProgress) {
    // Skip goals without targets
    if (goal.progressPercent === null) {
      continue;
    }

    // Check for critical progress
    if (
      goal.progressPercent < config.goalCriticalThreshold &&
      goal.trend !== "improving"
    ) {
      alerts.push({
        id: generateAlertId("goal_progress", goal.goal),
        category: "goal_progress",
        severity: "critical",
        title: `${goal.goalLabel} significantly behind target`,
        message: `Only ${goal.progressPercent.toFixed(0)}% of your ${goal.goalLabel.toLowerCase()} goal achieved. ${goal.statusMessage}`,
        action: {
          label: "View Goal Progress",
          type: "link",
          href: "/dashboard#goals",
        },
        context: {
          metric: goal.goal,
          currentValue: goal.currentValue,
          threshold: goal.targetValue ?? undefined,
          changePercent: goal.changePercent,
        },
        createdAt: now,
      });
    } else if (
      goal.progressPercent < config.goalWarningThreshold &&
      goal.trend === "declining"
    ) {
      alerts.push({
        id: generateAlertId("goal_progress", goal.goal),
        category: "goal_progress",
        severity: "warning",
        title: `${goal.goalLabel} progress slowing`,
        message: `At ${goal.progressPercent.toFixed(0)}% of target with declining trend. Consider adjusting strategy.`,
        action: {
          label: "Adjust Strategy",
          type: "link",
          href: "/dashboard#recommendations",
        },
        context: {
          metric: goal.goal,
          currentValue: goal.currentValue,
          threshold: goal.targetValue ?? undefined,
          changePercent: goal.changePercent,
        },
        createdAt: now,
      });
    } else if (goal.status === "achieved") {
      alerts.push({
        id: generateAlertId("goal_progress", `${goal.goal}_achieved`),
        category: "goal_progress",
        severity: "positive",
        title: `${goal.goalLabel} goal achieved!`,
        message: `Congratulations! You've reached your ${goal.goalLabel.toLowerCase()} target. Consider setting a new goal.`,
        action: {
          label: "Set New Goal",
          type: "button",
        },
        context: {
          metric: goal.goal,
          currentValue: goal.currentValue,
          threshold: goal.targetValue ?? undefined,
        },
        createdAt: now,
      });
    }
  }

  return alerts;
}

/**
 * Generate alerts from external signals
 */
export function generateExternalSignalAlerts(
  signals: ExternalSignal[],
  industry?: string,
  config: AlertConfig = DEFAULT_CONFIG
): SmartAlert[] {
  const alerts: SmartAlert[] = [];
  const now = new Date().toISOString();

  // Group signals by type for analysis
  const signalsByMetric = new Map<string, ExternalSignal[]>();
  for (const signal of signals) {
    const existing = signalsByMetric.get(signal.metric) ?? [];
    existing.push(signal);
    signalsByMetric.set(signal.metric, existing);
  }

  // Analyze demand signals (Google Trends)
  const demandSignals = signalsByMetric.get("demand_index") ?? [];
  for (const signal of demandSignals) {
    // Skip signals with null values
    if (signal.value === null) continue;
    const signalValue = signal.value;
    // Check for significant demand changes
    if (Math.abs(signalValue - 50) > config.externalSignalChangeThreshold) {
      const isHigh = signalValue > 60;
      alerts.push({
        id: generateAlertId("external_signal", `demand_${signal.source}`),
        category: "external_signal",
        severity: isHigh ? "positive" : "warning",
        title: isHigh
          ? "Market demand surge detected"
          : "Market demand softening",
        message: isHigh
          ? `Category interest is elevated (${signalValue.toFixed(0)}/100). Good time to capture increased demand.`
          : `Category interest is below average (${signalValue.toFixed(0)}/100). Consider tightening targeting.`,
        action: {
          label: isHigh ? "Capitalize on Demand" : "Adjust Strategy",
          type: "link",
          href: "/dashboard#recommendations",
        },
        context: {
          metric: "demand_index",
          currentValue: signalValue,
          threshold: 50,
        },
        createdAt: now,
      });
    }
  }

  // Analyze consumer confidence (FRED)
  const confidenceSignals =
    signalsByMetric.get("consumer_confidence") ??
    signalsByMetric.get("consumer_sentiment") ??
    [];
  for (const signal of confidenceSignals) {
    // Skip signals with null values
    if (signal.value === null) continue;
    const confValue = signal.value;
    // Consumer confidence below 95 is concerning
    if (confValue < 95 && signal.reliability === "high") {
      alerts.push({
        id: generateAlertId("external_signal", "consumer_confidence"),
        category: "external_signal",
        severity: confValue < 85 ? "warning" : "info",
        title: "Economic headwinds detected",
        message: `Consumer confidence at ${confValue.toFixed(0)} (neutral: 100). Conversion rates may be affected.`,
        action: {
          label: "Review Performance",
          type: "link",
          href: "/dashboard",
        },
        context: {
          metric: "consumer_confidence",
          currentValue: confValue,
          threshold: 100,
        },
        createdAt: now,
      });
    } else if (confValue > 105 && signal.reliability === "high") {
      alerts.push({
        id: generateAlertId("external_signal", "consumer_confidence_positive"),
        category: "opportunity",
        severity: "positive",
        title: "Economic tailwinds favorable",
        message: `Consumer confidence elevated at ${confValue.toFixed(0)}. Market conditions support scaling.`,
        context: {
          metric: "consumer_confidence",
          currentValue: confValue,
          threshold: 100,
        },
        createdAt: now,
      });
    }
  }

  // Analyze seasonality signals
  const seasonalitySignals = signalsByMetric.get("seasonality") ?? [];
  for (const signal of seasonalitySignals) {
    // Skip signals with null values
    if (signal.value === null) continue;
    const seasonValue = signal.value;
    if (seasonValue > 120) {
      alerts.push({
        id: generateAlertId("external_signal", "seasonality_peak"),
        category: "opportunity",
        severity: "positive",
        title: "Peak season approaching",
        message: `Seasonal demand index at ${seasonValue.toFixed(0)}. Prepare campaigns for increased activity.`,
        action: {
          label: "Plan Campaign",
          type: "link",
          href: "/dashboard#forecast",
        },
        context: {
          metric: "seasonality",
          currentValue: seasonValue,
          threshold: 100,
        },
        createdAt: now,
      });
    }
  }

  return alerts;
}

/**
 * Combine and prioritize all alerts
 */
export function aggregateAlerts(
  forecastAlerts: SmartAlert[],
  goalAlerts: SmartAlert[],
  externalAlerts: SmartAlert[]
): SmartAlert[] {
  const allAlerts = [...forecastAlerts, ...goalAlerts, ...externalAlerts];

  // Sort by severity priority
  const severityOrder: Record<AlertSeverity, number> = {
    critical: 0,
    warning: 1,
    positive: 2,
    info: 3,
  };

  return allAlerts.sort((a, b) => {
    const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
    if (severityDiff !== 0) return severityDiff;
    // Secondary sort by creation time (newest first)
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/**
 * Get alert summary for dashboard header
 */
export function getAlertSummary(alerts: SmartAlert[]): {
  total: number;
  critical: number;
  warnings: number;
  opportunities: number;
  overallStatus: "healthy" | "attention" | "critical";
  headline: string;
} {
  const critical = alerts.filter(a => a.severity === "critical").length;
  const warnings = alerts.filter(a => a.severity === "warning").length;
  const opportunities = alerts.filter(a => a.severity === "positive").length;

  let overallStatus: "healthy" | "attention" | "critical";
  let headline: string;

  if (critical > 0) {
    overallStatus = "critical";
    headline = `${critical} issue${critical > 1 ? "s" : ""} need${critical === 1 ? "s" : ""} immediate attention`;
  } else if (warnings > 0) {
    overallStatus = "attention";
    headline = `${warnings} area${warnings > 1 ? "s" : ""} to review`;
  } else if (opportunities > 0) {
    overallStatus = "healthy";
    headline = `${opportunities} growth opportunit${opportunities > 1 ? "ies" : "y"} detected`;
  } else {
    overallStatus = "healthy";
    headline = "All systems performing well";
  }

  return {
    total: alerts.length,
    critical,
    warnings,
    opportunities,
    overallStatus,
    headline,
  };
}

// ============================================================================
// Display Helpers
// ============================================================================

/**
 * Get icon for alert severity
 */
export function getAlertIcon(severity: AlertSeverity): string {
  switch (severity) {
    case "critical":
      return "🚨";
    case "warning":
      return "⚠️";
    case "positive":
      return "✨";
    case "info":
    default:
      return "ℹ️";
  }
}

/**
 * Get color classes for alert severity
 */
export function getAlertColors(severity: AlertSeverity): {
  bg: string;
  border: string;
  text: string;
  icon: string;
} {
  switch (severity) {
    case "critical":
      return {
        bg: "bg-red-50",
        border: "border-red-200",
        text: "text-red-800",
        icon: "text-red-600",
      };
    case "warning":
      return {
        bg: "bg-yellow-50",
        border: "border-yellow-200",
        text: "text-yellow-800",
        icon: "text-yellow-600",
      };
    case "positive":
      return {
        bg: "bg-green-50",
        border: "border-green-200",
        text: "text-green-800",
        icon: "text-green-600",
      };
    case "info":
    default:
      return {
        bg: "bg-blue-50",
        border: "border-blue-200",
        text: "text-blue-800",
        icon: "text-blue-600",
      };
  }
}

/**
 * Get category label for display
 */
export function getCategoryLabel(category: AlertCategory): string {
  switch (category) {
    case "forecast":
      return "Forecast";
    case "external_signal":
      return "Market Signal";
    case "goal_progress":
      return "Goal Progress";
    case "anomaly":
      return "Anomaly";
    case "opportunity":
      return "Opportunity";
    default:
      return "Alert";
  }
}
