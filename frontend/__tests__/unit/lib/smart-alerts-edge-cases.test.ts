/**
 * Edge Case Tests for Smart Alert System
 * Tests boundary conditions, invalid inputs, and unusual data scenarios
 *
 * @see lib/server/smart-alerts.ts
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

describe("Smart Alert Edge Cases", () => {
  const defaultConfig: AlertConfig = {
    minForecastConfidence: 0.6,
    minForecastChangePercent: 10,
    goalWarningThreshold: 50,
    goalCriticalThreshold: 25,
    externalSignalChangeThreshold: 10,
  };

  describe("Forecast Alert Boundaries", () => {
    it("should handle exactly threshold confidence (0.6)", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 70,
          changePercent: -30,
          confidence: 0.6, // Exactly at threshold
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      // Should include since confidence is >= threshold
      expect(alerts).toHaveLength(1);
    });

    it("should handle just below threshold confidence (0.59)", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 70,
          changePercent: -30,
          confidence: 0.59, // Just below threshold
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(0);
    });

    it("should handle exactly threshold change percent (10%)", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 110,
          changePercent: 10, // Exactly at threshold
          confidence: 0.8,
          trend: "increasing",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      // Should include since change is >= threshold
      expect(alerts).toHaveLength(1);
    });

    it("should handle just below threshold change (9%)", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 109,
          changePercent: 9, // Just below threshold
          confidence: 0.8,
          trend: "increasing",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(0);
    });

    it("should handle -20% boundary for critical vs warning", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 80,
          changePercent: -20, // Exactly at critical boundary
          confidence: 0.8,
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      // -20% should be critical (sharp decline)
      expect(alerts[0].severity).toBe("critical");
    });

    it("should handle -19% (just above critical threshold)", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 81,
          changePercent: -19,
          confidence: 0.8,
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
    });
  });

  describe("Invalid and Unusual Forecast Inputs", () => {
    it("should handle empty forecasts array", () => {
      const alerts = generateForecastAlerts([], defaultConfig);
      expect(alerts).toHaveLength(0);
    });

    it("should handle zero current value", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 0,
          forecastValue: 50,
          changePercent: 100,
          confidence: 0.8,
          trend: "increasing",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
    });

    it("should handle zero forecast value", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 0,
          changePercent: -100,
          confidence: 0.8,
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("critical");
    });

    it("should handle very large change percentage", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 1,
          forecastValue: 1000,
          changePercent: 99900,
          confidence: 0.8,
          trend: "increasing",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      // Should still generate valid alert
      expect(typeof alerts[0].message).toBe("string");
    });

    it("should handle negative change percent for decline", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Meta",
          metric: "clicks",
          currentValue: 1000,
          forecastValue: 200,
          changePercent: -80,
          confidence: 0.75,
          trend: "declining",
          horizon: 14,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("critical");
    });

    it("should handle multiple platforms simultaneously", () => {
      const platforms = [
        "Google Ads",
        "Meta",
        "LinkedIn",
        "TikTok",
        "Pinterest",
      ];
      const forecasts: ForecastAlertInput[] = platforms.map(platform => ({
        platform,
        metric: "conversions",
        currentValue: 100,
        forecastValue: 70,
        changePercent: -30,
        confidence: 0.8,
        trend: "declining" as const,
        horizon: 7,
      }));

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(5);
      alerts.forEach((alert, i) => {
        expect(alert.title).toContain(platforms[i]);
      });
    });

    it("should handle confidence of exactly 1.0", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 130,
          changePercent: 30,
          confidence: 1.0, // Perfect confidence
          trend: "increasing",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(1);
    });

    it("should handle confidence of exactly 0.0", () => {
      const forecasts: ForecastAlertInput[] = [
        {
          platform: "Google Ads",
          metric: "conversions",
          currentValue: 100,
          forecastValue: 50,
          changePercent: -50,
          confidence: 0.0,
          trend: "declining",
          horizon: 7,
        },
      ];

      const alerts = generateForecastAlerts(forecasts, defaultConfig);

      expect(alerts).toHaveLength(0);
    });
  });

  describe("Goal Progress Alert Boundaries", () => {
    it("should handle below 25% progress (critical)", () => {
      // Implementation: progressPercent < 25 is critical (not <=)
      const goals: GoalProgress[] = [
        {
          goal: "leads",
          goalLabel: "Lead Generation",
          currentValue: 24,
          previousValue: 30,
          targetValue: 100,
          progressPercent: 24, // < 25 triggers critical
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
    });

    it("should handle below 50% progress with declining trend (warning)", () => {
      // Implementation: progressPercent < 50 AND trend === 'declining' is warning
      const goals: GoalProgress[] = [
        {
          goal: "leads",
          goalLabel: "Lead Generation",
          currentValue: 49,
          previousValue: 55,
          targetValue: 100,
          progressPercent: 49, // < 50 with declining trend
          changePercent: -11,
          trend: "declining",
          status: "at_risk",
          statusMessage: "At risk",
          milestones: [],
          format: "number",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
    });

    it("should handle 26% progress (just above critical)", () => {
      const goals: GoalProgress[] = [
        {
          goal: "leads",
          goalLabel: "Lead Generation",
          currentValue: 26,
          previousValue: 30,
          targetValue: 100,
          progressPercent: 26,
          changePercent: -13,
          trend: "declining",
          status: "at_risk",
          statusMessage: "At risk",
          milestones: [],
          format: "number",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
    });

    it("should handle exactly 100% progress (achieved)", () => {
      const goals: GoalProgress[] = [
        {
          goal: "leads",
          goalLabel: "Lead Generation",
          currentValue: 100,
          previousValue: 80,
          targetValue: 100,
          progressPercent: 100,
          changePercent: 25,
          trend: "improving",
          status: "achieved",
          statusMessage: "Achieved!",
          milestones: [],
          format: "number",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
    });

    it("should handle progress above 100% (over-achieved)", () => {
      const goals: GoalProgress[] = [
        {
          goal: "leads",
          goalLabel: "Lead Generation",
          currentValue: 150,
          previousValue: 100,
          targetValue: 100,
          progressPercent: 150,
          changePercent: 50,
          trend: "improving",
          status: "achieved",
          statusMessage: "Exceeded goal!",
          milestones: [],
          format: "number",
        },
      ];

      const alerts = generateGoalProgressAlerts(goals, defaultConfig);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
    });
  });

  describe("External Signal Edge Cases", () => {
    it("should handle empty signals array", () => {
      const alerts = generateExternalSignalAlerts([]);
      expect(alerts).toHaveLength(0);
    });

    it("should handle exactly 70 demand index (positive threshold)", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          value: 70,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
    });

    it("should handle demand index below 40 (warning threshold)", () => {
      // Implementation: |value - 50| > 10 triggers alert
      // So 38 gives |38 - 50| = 12 > 10, triggering warning
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          value: 38,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
    });

    it("should handle demand index of 0", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          value: 0,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
    });

    it("should handle demand index of 100", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          value: 100,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("positive");
    });

    it("should handle seasonality exactly 100 (no alert)", () => {
      const signals: ExternalSignal[] = [
        {
          source: "internal",
          metric: "seasonality",
          value: 100, // Normal, no alert
          timestamp: new Date().toISOString(),
          reliability: "medium",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(0);
    });

    it("should handle seasonality above 120 (opportunity threshold)", () => {
      // Implementation: seasonality > 120 triggers opportunity (not >=)
      const signals: ExternalSignal[] = [
        {
          source: "internal",
          metric: "seasonality",
          value: 121, // > 120 triggers the opportunity alert
          timestamp: new Date().toISOString(),
          reliability: "medium",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].category).toBe("opportunity");
    });

    it("should handle consumer confidence below 85 (warning threshold)", () => {
      // Implementation: consumer_confidence < 85 triggers warning severity
      // Values >= 85 get 'info' severity instead
      const signals: ExternalSignal[] = [
        {
          source: "fred",
          metric: "consumer_confidence",
          value: 80, // < 85 triggers warning
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      expect(alerts).toHaveLength(1);
      expect(alerts[0].severity).toBe("warning");
    });

    it("should handle multiple signals of different types", () => {
      const signals: ExternalSignal[] = [
        {
          source: "gtrends",
          metric: "demand_index",
          value: 80,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
        {
          source: "fred",
          metric: "consumer_confidence",
          value: 85,
          timestamp: new Date().toISOString(),
          reliability: "high",
        },
        {
          source: "internal",
          metric: "seasonality",
          value: 140,
          timestamp: new Date().toISOString(),
          reliability: "medium",
        },
      ];

      const alerts = generateExternalSignalAlerts(signals);

      // Should generate alerts for all applicable signals
      expect(alerts.length).toBeGreaterThan(0);
    });
  });

  describe("Alert Aggregation Edge Cases", () => {
    it("should handle all empty arrays", () => {
      const combined = aggregateAlerts([], [], []);
      expect(combined).toHaveLength(0);
    });

    it("should handle single alert in each category", () => {
      const forecast: SmartAlert[] = [
        createMockAlert("forecast", "warning", "F1"),
      ];
      const goal: SmartAlert[] = [
        createMockAlert("goal_progress", "critical", "G1"),
      ];
      const external: SmartAlert[] = [
        createMockAlert("external_signal", "positive", "E1"),
      ];

      const combined = aggregateAlerts(forecast, goal, external);

      expect(combined).toHaveLength(3);
    });

    it("should maintain severity order with many alerts", () => {
      const alerts: SmartAlert[] = [
        createMockAlert("forecast", "info", "I1"),
        createMockAlert("forecast", "positive", "P1"),
        createMockAlert("forecast", "warning", "W1"),
        createMockAlert("forecast", "critical", "C1"),
        createMockAlert("forecast", "info", "I2"),
        createMockAlert("forecast", "critical", "C2"),
      ];

      const combined = aggregateAlerts(alerts, [], []);

      // Critical should come first
      expect(combined[0].severity).toBe("critical");
      expect(combined[1].severity).toBe("critical");
      expect(combined[2].severity).toBe("warning");
    });

    it("should handle large number of alerts", () => {
      const manyAlerts: SmartAlert[] = Array(100)
        .fill(null)
        .map((_, i) => createMockAlert("forecast", "warning", `Alert ${i}`));

      const combined = aggregateAlerts(manyAlerts, [], []);

      expect(combined).toHaveLength(100);
    });
  });

  describe("Alert Summary Edge Cases", () => {
    it("should calculate summary with only info alerts", () => {
      const alerts: SmartAlert[] = [
        createMockAlert("forecast", "info", "I1"),
        createMockAlert("forecast", "info", "I2"),
      ];

      const summary = getAlertSummary(alerts);

      expect(summary.overallStatus).toBe("healthy");
      expect(summary.total).toBe(2);
    });

    it("should handle large number of alerts in summary", () => {
      const alerts: SmartAlert[] = [
        ...Array(10)
          .fill(null)
          .map(() => createMockAlert("forecast", "critical", "C")),
        ...Array(20)
          .fill(null)
          .map(() => createMockAlert("forecast", "warning", "W")),
        ...Array(30)
          .fill(null)
          .map(() => createMockAlert("forecast", "positive", "P")),
      ];

      const summary = getAlertSummary(alerts);

      expect(summary.total).toBe(60);
      expect(summary.critical).toBe(10);
      expect(summary.warnings).toBe(20);
      expect(summary.opportunities).toBe(30);
      expect(summary.overallStatus).toBe("critical");
    });

    it("should handle only positive alerts (opportunities)", () => {
      const alerts: SmartAlert[] = [
        createMockAlert("opportunity", "positive", "O1"),
        createMockAlert("opportunity", "positive", "O2"),
        createMockAlert("opportunity", "positive", "O3"),
      ];

      const summary = getAlertSummary(alerts);

      expect(summary.overallStatus).toBe("healthy");
      expect(summary.opportunities).toBe(3);
      expect(summary.critical).toBe(0);
      expect(summary.warnings).toBe(0);
    });
  });

  describe("Display Helper Edge Cases", () => {
    it("should handle unknown severity in getAlertIcon", () => {
      const icon = getAlertIcon("unknown" as any);
      // Should return a default or handle gracefully
      expect(typeof icon).toBe("string");
    });

    it("should handle unknown severity in getAlertColors", () => {
      const colors = getAlertColors("unknown" as any);
      // Should return default colors
      expect(typeof colors.bg).toBe("string");
      expect(typeof colors.border).toBe("string");
    });

    it("should handle unknown category in getCategoryLabel", () => {
      const label = getCategoryLabel("unknown" as any);
      // Should return the input or a default
      expect(typeof label).toBe("string");
    });

    it("should return consistent colors for all valid severities", () => {
      const severities = ["critical", "warning", "positive", "info"] as const;

      severities.forEach(severity => {
        const colors = getAlertColors(severity);
        expect(colors.bg).toBeDefined();
        expect(colors.border).toBeDefined();
        expect(colors.text).toBeDefined();
      });
    });

    it("should return distinct icons for all severities", () => {
      const severities = ["critical", "warning", "positive", "info"] as const;
      const icons = severities.map(s => getAlertIcon(s));

      // All should be unique
      const uniqueIcons = new Set(icons);
      expect(uniqueIcons.size).toBe(4);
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
