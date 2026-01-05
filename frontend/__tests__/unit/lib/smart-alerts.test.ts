/**
 * Tests for Smart Alert System
 * @see lib/server/smart-alerts.ts
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #7
 */

import {
  generateForecastAlerts,
  generateGoalProgressAlerts,
  generateExternalSignalAlerts,
  aggregateAlerts,
  getAlertSummary,
  getAlertIcon,
  getAlertColors,
  getCategoryLabel,
  type ForecastAlertInput,
  type AlertConfig,
  type SmartAlert,
} from "@/lib/server/smart-alerts";
import type { GoalProgress } from "@/lib/server/goal-progress";
import type { ExternalSignal } from "@/lib/external/types";

describe("Smart Alert System", () => {
  describe("generateForecastAlerts", () => {
    const defaultConfig: AlertConfig = {
      minForecastConfidence: 0.6,
      minForecastChangePercent: 10,
      goalWarningThreshold: 50,
      goalCriticalThreshold: 25,
      externalSignalChangeThreshold: 10,
    };

    it("should generate critical alert for sharp decline", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 75,
          changePercent: -25,
          confidence: 0.8,
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("critical");
      expect(alerts[0].category).toBe("forecast");
      expect(alerts[0].title).toContain("Google Ads");
      expect(alerts[0].title).toContain("dropping sharply");
    });

    it("should generate warning alert for moderate decline", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Meta",
          metric: "clicks",
          currentValue: 1000,
          forecastValue: 850,
          changePercent: -15,
          confidence: 0.7,
          trend: "declining",
          horizon: 14,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
      expect(alerts[0].title).toContain("softening");
    });

    it("should generate positive alert for strong growth", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "LinkedIn",
          metric: "conversions",
          currentValue: 50,
          forecastValue: 65,
          changePercent: 30,
          confidence: 0.75,
          trend: "increasing",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
      expect(alerts[0].title).toContain("strong momentum");
    });

    it("should skip low-confidence forecasts", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "TikTok",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 50,
          changePercent: -50,
          confidence: 0.4, // Below threshold
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(0);
    });

    it("should skip small changes", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 105,
          changePercent: 5, // Below 10% threshold
          confidence: 0.8,
          trend: "increasing",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(0);
    });

    it("should skip stable trends", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 102,
          changePercent: 2,
          confidence: 0.8,
          trend: "stable",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(0);
    });
  });

  describe("generateGoalProgressAlerts", () => {
    const defaultConfig: AlertConfig = {
      minForecastConfidence: 0.6,
      minForecastChangePercent: 10,
      goalWarningThreshold: 50,
      goalCriticalThreshold: 25,
      externalSignalChangeThreshold: 10,
    };

    it("should generate critical alert for significantly behind goal", () => {
      const goals: GoalProgress[] = [
        {
          goal: "leads",
          goalLabel: "Lead Generation",
          currentValue: 20,
          previousValue: 25,
          targetValue: 100,
          progressPercent: 20,
          changePercent: -20,
          trend: "declining",
          status: "off_track",
          statusMessage: "Off track",
          milestones: [],
          format: "number",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("critical");
      expect(alerts[0].category).toBe("goal_progress");
      expect(alerts[0].title).toContain("significantly behind");
    });

    it("should generate warning for slowing progress", () => {
      const goals: GoalProgress[] = [
        {
          goal: "revenue",
          goalLabel: "Revenue Growth",
          currentValue: 4000,
          previousValue: 4500,
          targetValue: 10000,
          progressPercent: 40,
          changePercent: -11,
          trend: "declining",
          status: "at_risk",
          statusMessage: "At risk",
          milestones: [],
          format: "currency",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
      expect(alerts[0].title).toContain("progress slowing");
    });

    it("should generate positive alert for achieved goal", () => {
      const goals: GoalProgress[] = [
        {
          goal: "roas",
          goalLabel: "Return on Ad Spend",
          currentValue: 4.5,
          previousValue: 3.5,
          targetValue: 4.0,
          progressPercent: 112,
          changePercent: 28,
          trend: "improving",
          status: "achieved",
          statusMessage: "Goal achieved!",
          milestones: [],
          format: "ratio",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
      expect(alerts[0].title).toContain("achieved");
    });

    it("should skip goals without targets", () => {
      const goals: GoalProgress[] = [
        {
          goal: "awareness",
          goalLabel: "Brand Awareness",
          currentValue: 50000,
          previousValue: 40000,
          targetValue: null,
          progressPercent: null,
          changePercent: 25,
          trend: "improving",
          status: "no_target",
          statusMessage: "No target set",
          milestones: [],
          format: "number",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(0);
    });
  });

  describe("generateExternalSignalAlerts", () => {
    it("should generate positive alert for high demand", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          value: 75,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
      expect(alerts[0].title).toContain("demand surge");
    });

    it("should generate warning for low demand", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          value: 35,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
      expect(alerts[0].title).toContain("demand softening");
    });

    it("should generate warning for low consumer confidence", () => {
      const signals: ExternalSignal[] = [
        {
          source: "fred",
          metric: "consumer_confidence",
          value: 80,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
      expect(alerts[0].title).toContain("Economic headwinds");
    });

    it("should generate opportunity for peak seasonality", () => {
      const signals: ExternalSignal[] = [
        {
          source: "internal",
          metric: "seasonality",
          value: 135,
          timestamp: new Date().toISOString(),
          reliability: "medium",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].category).toBe("opportunity");
      expect(alerts[0].title).toContain("Peak season");
    });
  });

  describe("aggregateAlerts", () => {
    it("should combine and sort alerts by severity", () => {
      const forecastAlerts: SmartAlert[] = [
        createMockAlert("forecast", "warning", "Forecast Warning"),
      ];
      const goalAlerts: SmartAlert[] = [
        createMockAlert("goal_progress", "critical", "Critical Goal"),
      ];
      const externalAlerts: SmartAlert[] = [
        createMockAlert("external_signal", "positive", "Opportunity"),
      ];

      const combined = aggregateAlerts(
        forecastAlerts,
        goalAlerts,
        externalAlerts
      );

      expect(combined).toHaveLength(3);
      expect(combined[0].severity).toBe("critical");
      expect(combined[1].severity).toBe("warning");
      expect(combined[2].severity).toBe("positive");
    });
  });

  describe("getAlertSummary", () => {
    it("should calculate critical status when critical alerts exist", () => {
      const alerts: SmartAlert[] = [
        createMockAlert("forecast", "critical", "Critical 1"),
        createMockAlert("forecast", "warning", "Warning 1"),
      ];

      const summary = getAlertSummary(alerts);

      expect(summary.overallStatus).toBe("critical");
      expect(summary.critical).toBe(1);
      expect(summary.warnings).toBe(1);
      expect(summary.headline).toContain("immediate attention");
    });

    it("should calculate attention status for warnings only", () => {
      const alerts: SmartAlert[] = [
        createMockAlert("forecast", "warning", "Warning 1"),
        createMockAlert("goal_progress", "warning", "Warning 2"),
      ];

      const summary = getAlertSummary(alerts);

      expect(summary.overallStatus).toBe("attention");
      expect(summary.critical).toBe(0);
      expect(summary.warnings).toBe(2);
    });

    it("should calculate healthy status for opportunities only", () => {
      const alerts: SmartAlert[] = [
        createMockAlert("opportunity", "positive", "Opportunity 1"),
      ];

      const summary = getAlertSummary(alerts);

      expect(summary.overallStatus).toBe("healthy");
      expect(summary.opportunities).toBe(1);
      expect(summary.headline).toContain("opportunit");
    });

    it("should return healthy status for empty alerts", () => {
      const summary = getAlertSummary([]);

      expect(summary.overallStatus).toBe("healthy");
      expect(summary.total).toBe(0);
      expect(summary.headline).toContain("performing well");
    });
  });

  describe("Display helpers", () => {
    it("should return correct icons for each severity", () => {
      expect(getAlertIcon("critical")).toBe("🚨");
      expect(getAlertIcon("warning")).toBe("⚠️");
      expect(getAlertIcon("positive")).toBe("✨");
      expect(getAlertIcon("info")).toBe("ℹ️");
    });

    it("should return correct colors for each severity", () => {
      const criticalColors = getAlertColors("critical");
      expect(criticalColors.bg).toContain("red");
      expect(criticalColors.border).toContain("red");

      const positiveColors = getAlertColors("positive");
      expect(positiveColors.bg).toContain("green");
    });

    it("should return correct category labels", () => {
      expect(getCategoryLabel("forecast")).toBe("Forecast");
      expect(getCategoryLabel("external_signal")).toBe("Market Signal");
      expect(getCategoryLabel("goal_progress")).toBe("Goal Progress");
      expect(getCategoryLabel("opportunity")).toBe("Opportunity");
    });
  });
});

// Helper to create mock alerts
function createMockAlert(
  category: SmartAlert["category"],
  severity: SmartAlert["severity"],
  title: string
): SmartAlert {
  return {
    id: `test_${Date.now()}_${Math.random()}`,
    category,
    severity,
    title,
    message: "Test message",
    createdAt: new Date().toISOString(),
  };
}
