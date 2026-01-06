/**
 * Tests for report DTO adaptation and reliability feature integration
 *
 * Tests the adaptReportToV2 function with reliability warnings and metric reliability
 */

import {
  adaptReportToV2,
  ClientReportV2,
  MetricEntry,
  MetricReliability,
  ReliabilityWarning,
} from "../../lib/report-dto";

describe("adaptReportToV2", () => {
  describe("Basic report adaptation", () => {
    it("should adapt a minimal report correctly", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1 vs Week 2",
        period_dates: {
          current: "2024-01-08 to 2024-01-14",
          previous: "2024-01-01 to 2024-01-07",
        },
        high_level: [
          { label: "Spend", current: 1000, previous: 900, pct_change: 11.11 },
          { label: "CTR", current: 0.025, previous: 0.022, pct_change: 13.64 },
        ],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.client_name).toBe("Test Client");
      expect(result.period_label).toBe("Week 1 vs Week 2");
      expect(result.high_level.length).toBe(2);
      expect(result.high_level[0].label).toBe("Spend");
      expect(result.high_level[1].label).toBe("CTR");
    });

    it("should handle camelCase and snake_case field names", () => {
      const rawReport = {
        clientName: "Test Client", // camelCase
        periodLabel: "Week 1 vs Week 2",
        periodDates: {
          current: "2024-01-08",
          previous: "2024-01-01",
        },
        highLevel: [{ label: "Spend", current: 1000, previous: 900 }],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.client_name).toBe("Test Client");
      expect(result.period_label).toBe("Week 1 vs Week 2");
      expect(result.high_level.length).toBe(1);
    });

    it("should generate client_slug from client_name", () => {
      const rawReport = {
        client_name: "Acme Corp & Associates!",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.client_slug).toBe("acme-corp-associates");
    });
  });

  it("maps zero_lead_guidance to zeroLeadGuidance", () => {
    const rawReport = {
      client_name: "Guidance Co.",
      period_label: "Week 1",
      period_dates: { current: "", previous: "" },
      high_level: [],
      zero_lead_guidance: {
        headline: "Gathering data",
        bullets: ["No leads yet"],
        actions: ["Verify tracking"],
        variant: "gathering" as const,
      },
    };

    const result = adaptReportToV2(rawReport);
    expect(result.zeroLeadGuidance).toEqual({
      headline: "Gathering data",
      bullets: ["No leads yet"],
      actions: ["Verify tracking"],
      readinessState: "gathering",
      variant: "gathering",
    });
  });

  describe("Reliability features integration", () => {
    it("should map metric_reliability to individual metrics", () => {
      const ctrReliability: MetricReliability = {
        isReliable: false,
        reasons: [
          {
            code: "LOW_CLICKS",
            level: "caution",
            message:
              "Only 150 clicks — wait for ≥200 for reliable conversion data.",
            details: { clicks: 150, minClicks: 200 },
          },
        ],
        minSampleNote: "Wait for ≥200 clicks for stable CVR.",
      };

      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [
          { label: "CTR", current: 0.025, previous: 0.022 },
          { label: "CVR", current: 0.04, previous: 0.035 },
        ],
        metric_reliability: {
          CTR: ctrReliability,
        },
      };

      const result = adaptReportToV2(rawReport);

      expect(result.high_level[0].reliability).toEqual(ctrReliability);
      expect(result.high_level[0].reliability?.isReliable).toBe(false);
      expect(result.high_level[0].reliability?.reasons.length).toBe(1);
      expect(result.high_level[0].reliability?.reasons[0].code).toBe(
        "LOW_CLICKS"
      );
    });

    it("should handle nested reliability object structure", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [{ label: "CPL", current: 50, previous: 45 }],
        reliability: {
          metrics: {
            CPL: {
              isReliable: false,
              reasons: [
                {
                  code: "NO_LEADS",
                  level: "critical",
                  message: "No leads recorded",
                },
              ],
            },
          },
        },
      };

      const result = adaptReportToV2(rawReport);

      expect(result.high_level[0].reliability).toBeDefined();
      expect(result.high_level[0].reliability?.isReliable).toBe(false);
      expect(result.high_level[0].reliability?.reasons[0].code).toBe(
        "NO_LEADS"
      );
    });

    it("should map globalWarnings correctly", () => {
      const globalWarnings: ReliabilityWarning[] = [
        {
          code: "SHORT_WINDOW",
          level: "info",
          message: "Short analysis window — results may be noisy.",
          details: { lookbackDays: 5 },
        },
        {
          code: "DATA_GAP",
          level: "caution",
          message: "Missing 3 day(s) — trend may be distorted.",
          details: { missingDays: 3 },
        },
      ];

      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
        globalWarnings,
      };

      const result = adaptReportToV2(rawReport);

      expect(result.globalWarnings).toEqual(globalWarnings);
      expect(result.globalWarnings?.length).toBe(2);
      expect(result.globalWarnings?.[0].code).toBe("SHORT_WINDOW");
      expect(result.globalWarnings?.[1].code).toBe("DATA_GAP");
    });

    it("should map global_warnings with snake_case", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
        global_warnings: [
          {
            code: "TRACKING_SUSPECT",
            level: "critical",
            message: "Tracking anomaly detected",
          },
        ],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.globalWarnings).toBeDefined();
      expect(result.globalWarnings?.length).toBe(1);
      expect(result.globalWarnings?.[0].code).toBe("TRACKING_SUSPECT");
    });

    it("should map reliabilityConfig correctly", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
        reliabilityConfig: {
          minClicks: 200,
          minConversions: 5,
          minWindowDays: 7,
        },
      };

      const result = adaptReportToV2(rawReport);

      expect(result.reliabilityConfig).toEqual({
        minClicks: 200,
        minConversions: 5,
        minWindowDays: 7,
      });
    });

    it("should map reliability_config with snake_case", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
        reliability_config: {
          minClicks: 150,
          minConversions: 10,
          minWindowDays: 14,
        },
      };

      const result = adaptReportToV2(rawReport);

      expect(result.reliabilityConfig).toEqual({
        minClicks: 150,
        minConversions: 10,
        minWindowDays: 14,
      });
    });

    it("should map branding settings", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
        branding: {
          logo_url: "https://example.com/logo.png",
          brand_primary_color: "#FF0000",
        },
      };

      const result = adaptReportToV2(rawReport);

      expect(result.branding).toEqual({
        logo_url: "https://example.com/logo.png",
        brand_primary_color: "#FF0000",
      });
    });
  });

  describe("Comprehensive reliability integration", () => {
    it("should handle complete reliability data structure", () => {
      const rawReport = {
        report_id: "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
        client_name: "Test Client",
        period_label: "Week 1 vs Week 2",
        period_dates: {
          current: "2024-01-08 to 2024-01-14",
          previous: "2024-01-01 to 2024-01-07",
        },
        high_level: [
          { label: "CTR", current: 0.025, previous: 0.022, pct_change: 13.64 },
          { label: "CVR", current: 0.04, previous: 0.035, pct_change: 14.29 },
          { label: "CPL", current: 50, previous: 45, pct_change: 11.11 },
        ],
        metric_reliability: {
          CTR: {
            isReliable: false,
            reasons: [
              {
                code: "LOW_CLICKS",
                level: "caution",
                message: "Only 150 clicks",
                details: { clicks: 150, minClicks: 200 },
              },
            ],
          },
          CVR: {
            isReliable: false,
            reasons: [
              {
                code: "LOW_CLICKS",
                level: "caution",
                message: "Only 150 clicks",
              },
              {
                code: "LOW_CONVERSIONS",
                level: "caution",
                message: "Only 3 conversions",
              },
            ],
            minSampleNote: "Wait for ≥200 clicks for stable CVR.",
          },
          CPL: {
            isReliable: false,
            reasons: [
              {
                code: "NO_LEADS",
                level: "critical",
                message: "No leads recorded yet",
              },
            ],
            minSampleNote: "Capture at least one lead to unlock CPL.",
          },
        },
        global_warnings: [
          {
            code: "SHORT_WINDOW",
            level: "info",
            message: "Short analysis window",
            details: { lookbackDays: 5 },
          },
        ],
        reliability_config: {
          minClicks: 200,
          minConversions: 5,
          minWindowDays: 7,
        },
      };

      const result = adaptReportToV2(rawReport);

      // Verify report structure
      expect(result.report_id).toBe("3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2");
      expect(result.client_name).toBe("Test Client");

      // Verify metric reliability mapping
      expect(result.high_level[0].reliability).toBeDefined();
      expect(result.high_level[0].reliability?.isReliable).toBe(false);
      expect(result.high_level[1].reliability?.reasons.length).toBe(2);
      expect(result.high_level[2].reliability?.reasons[0].code).toBe(
        "NO_LEADS"
      );

      // Verify global warnings
      expect(result.globalWarnings?.length).toBe(1);
      expect(result.globalWarnings?.[0].code).toBe("SHORT_WINDOW");

      // Verify reliability config
      expect(result.reliabilityConfig?.minClicks).toBe(200);
    });

    it("should handle all reliability warning codes", () => {
      const allWarningCodes: ReliabilityWarning[] = [
        { code: "LOW_CLICKS", level: "caution", message: "Low clicks" },
        {
          code: "LOW_CONVERSIONS",
          level: "caution",
          message: "Low conversions",
        },
        { code: "NO_LEADS", level: "critical", message: "No leads" },
        { code: "DATA_GAP", level: "caution", message: "Data gap" },
        {
          code: "OUTLIER_VARIANCE",
          level: "caution",
          message: "Outlier variance",
        },
        { code: "EXTERNAL_EVENT", level: "info", message: "External event" },
        {
          code: "TRACKING_SUSPECT",
          level: "critical",
          message: "Tracking suspect",
        },
        { code: "SHORT_WINDOW", level: "info", message: "Short window" },
      ];

      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [{ label: "CVR", current: 0.04, previous: 0.035 }],
        metric_reliability: {
          CVR: {
            isReliable: false,
            reasons: allWarningCodes,
          },
        },
      };

      const result = adaptReportToV2(rawReport);

      expect(result.high_level[0].reliability?.reasons.length).toBe(8);
      expect(
        result.high_level[0].reliability?.reasons.map(w => w.code)
      ).toEqual([
        "LOW_CLICKS",
        "LOW_CONVERSIONS",
        "NO_LEADS",
        "DATA_GAP",
        "OUTLIER_VARIANCE",
        "EXTERNAL_EVENT",
        "TRACKING_SUSPECT",
        "SHORT_WINDOW",
      ]);
    });
  });

  describe("Confidence and methodology integration", () => {
    it("should preserve confidence data with reliability", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [
          {
            label: "CTR",
            current: 0.025,
            previous: 0.022,
            confidence: "medium",
            confidence_score: 65,
            confidence_factors: [
              "Volume factor: 500 clicks",
              "Stability factor: 12.5%",
            ],
          },
        ],
        metric_reliability: {
          CTR: {
            isReliable: true,
            reasons: [],
          },
        },
      };

      const result = adaptReportToV2(rawReport);

      const ctrMetric = result.high_level[0];
      expect(ctrMetric.confidence).toBe("medium");
      expect(ctrMetric.confidence_score).toBe(65);
      expect(ctrMetric.confidence_factors).toEqual([
        "Volume factor: 500 clicks",
        "Stability factor: 12.5%",
      ]);
      expect(ctrMetric.reliability?.isReliable).toBe(true);
    });
  });

  describe("Forecasting integration with reliability", () => {
    it("should include reliability data in forecast DTOs", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [{ label: "CTR", current: 0.025, previous: 0.022 }],
        forecasting_data: {
          trend_projections: [
            {
              metric_name: "CTR",
              period: "30_days",
              trend_direction: "up" as const,
              growth_rate: 15.5,
              confidence: 0.75,
              projected_values: [0.026, 0.027, 0.028],
            },
          ],
          forecast_insights: [
            {
              title: "CTR Improvement",
              description: "CTR showing upward trend",
              metrics_involved: ["CTR"],
              confidence: 0.75,
            },
          ],
          overall_trend: "positive" as const,
          trend_summary: "Performance improving",
          industry_benchmarks: [],
          growth_opportunities: [],
          danger_zones: [],
        },
        metric_reliability: {
          CTR: {
            isReliable: false,
            reasons: [
              {
                code: "SHORT_WINDOW",
                level: "info",
                message: "Short analysis window",
              },
            ],
          },
        },
      };

      const result = adaptReportToV2(rawReport);

      expect(result.forecasts).toBeDefined();
      expect(result.forecasts?.length).toBe(1);
      expect(result.forecasts?.[0].metric).toBe("CTR");
      expect(result.forecasts?.[0].reliability).toBeDefined();
      expect(result.forecasts?.[0].reliability?.isReliable).toBe(false);
      expect(result.forecasts?.[0].reliability?.reasons[0].code).toBe(
        "SHORT_WINDOW"
      );
    });
  });

  describe("Edge cases", () => {
    it("should handle empty high_level array", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.high_level).toEqual([]);
      expect(result.confidence).toEqual({});
    });

    it("should handle missing metric_reliability", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [{ label: "CTR", current: 0.025, previous: 0.022 }],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.high_level[0].reliability).toBeUndefined();
    });

    it("should handle undefined globalWarnings", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.globalWarnings).toBeUndefined();
    });

    it("should handle undefined reliabilityConfig", () => {
      const rawReport = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
      };

      const result = adaptReportToV2(rawReport);

      expect(result.reliabilityConfig).toBeUndefined();
    });
  });
});
