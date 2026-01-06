/**
 * Tests for CSV export with reliability features
 *
 * Tests the CSV export functions including reliability columns
 */

import {
  toCsvArtifacts,
  toCsv,
  formatRaw,
  CsvArtifact,
} from "../../lib/csv-export";
import {
  ClientReportV2,
  MetricEntry,
  MetricReliability,
  ReliabilityWarning,
} from "../../lib/report-dto";

describe("CSV Export with Reliability Features", () => {
  describe("buildMetaRows with reliability config", () => {
    it("should include reliability config columns in meta CSV", () => {
      const report: ClientReportV2 = {
        report_id: "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
        client_name: "Test Client",
        client_slug: "test-client",
        period_label: "Week 1 vs Week 2",
        period_dates: {
          current: "2024-01-08 to 2024-01-14",
          previous: "2024-01-01 to 2024-01-07",
        },
        high_level: [],
        methodology: [],
        confidence: {},
        reliabilityConfig: {
          minClicks: 200,
          minConversions: 5,
          minWindowDays: 7,
        },
      };

      const artifacts = toCsvArtifacts(report);
      const metaCsv = artifacts.find(a => a.name === "report_meta.csv");

      expect(metaCsv).toBeDefined();
      expect(metaCsv?.rows[0]).toContain("reliability_min_clicks");
      expect(metaCsv?.rows[0]).toContain("reliability_min_conversions");
      expect(metaCsv?.rows[0]).toContain("reliability_min_window_days");

      // Check values in data row
      expect(metaCsv?.rows[1]).toContain(200);
      expect(metaCsv?.rows[1]).toContain(5);
      expect(metaCsv?.rows[1]).toContain(7);
    });

    it("should handle missing reliability config gracefully", () => {
      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const metaCsv = artifacts.find(a => a.name === "report_meta.csv");

      expect(metaCsv).toBeDefined();
      expect(metaCsv?.rows[0]).toContain("reliability_min_clicks");

      // Values should be empty strings when config is missing
      const clicksIndex = metaCsv?.rows[0].indexOf("reliability_min_clicks");
      if (clicksIndex !== undefined && clicksIndex !== -1) {
        expect(metaCsv?.rows[1][clicksIndex]).toBe("");
      }
    });
  });

  describe("buildKpiRows with reliability data", () => {
    it("should include reliability columns in KPI CSV", () => {
      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [
          {
            label: "CTR",
            current: 0.025,
            previous: 0.022,
            pct_change: 13.64,
          },
        ],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");

      expect(kpiCsv).toBeDefined();
      expect(kpiCsv?.rows[0]).toContain("reliability_flag");
      expect(kpiCsv?.rows[0]).toContain("reliability_codes");
      expect(kpiCsv?.rows[0]).toContain("reliability_levels");
      expect(kpiCsv?.rows[0]).toContain("reliability_note");
    });

    it("should export reliability flag as true/false string", () => {
      const reliableMetric: MetricEntry = {
        label: "CTR",
        current: 0.025,
        previous: 0.022,
        reliability: {
          isReliable: true,
          reasons: [],
        },
      };

      const unreliableMetric: MetricEntry = {
        label: "CVR",
        current: 0.04,
        previous: 0.035,
        reliability: {
          isReliable: false,
          reasons: [
            {
              code: "LOW_CLICKS",
              level: "caution",
              message: "Only 150 clicks",
            },
          ],
        },
      };

      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [reliableMetric, unreliableMetric],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");

      expect(kpiCsv).toBeDefined();
      const ctrRow = kpiCsv?.rows.find(row => row[1] === "CTR");
      const cvrRow = kpiCsv?.rows.find(row => row[1] === "CVR");

      const reliabilityFlagIndex = kpiCsv?.rows[0].indexOf("reliability_flag");

      if (reliabilityFlagIndex !== undefined && reliabilityFlagIndex !== -1) {
        expect(ctrRow?.[reliabilityFlagIndex]).toBe("true");
        expect(cvrRow?.[reliabilityFlagIndex]).toBe("false");
      }
    });

    it("should export reliability codes and levels with pipe delimiter", () => {
      const metric: MetricEntry = {
        label: "CVR",
        current: 0.04,
        previous: 0.035,
        reliability: {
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
            {
              code: "SHORT_WINDOW",
              level: "info",
              message: "Short analysis window",
            },
          ],
        },
      };

      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [metric],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");

      expect(kpiCsv).toBeDefined();
      const cvrRow = kpiCsv?.rows.find(row => row[1] === "CVR");

      const codesIndex = kpiCsv?.rows[0].indexOf("reliability_codes");
      const levelsIndex = kpiCsv?.rows[0].indexOf("reliability_levels");

      if (codesIndex !== undefined && codesIndex !== -1) {
        expect(cvrRow?.[codesIndex]).toBe(
          "LOW_CLICKS|LOW_CONVERSIONS|SHORT_WINDOW"
        );
      }

      if (levelsIndex !== undefined && levelsIndex !== -1) {
        expect(cvrRow?.[levelsIndex]).toBe("caution|caution|info");
      }
    });

    it("should export reliability minSampleNote", () => {
      const metric: MetricEntry = {
        label: "CVR",
        current: 0.04,
        previous: 0.035,
        reliability: {
          isReliable: false,
          reasons: [
            {
              code: "LOW_CLICKS",
              level: "caution",
              message: "Only 150 clicks",
            },
          ],
          minSampleNote: "Wait for ≥200 clicks for stable CVR.",
        },
      };

      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [metric],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");

      expect(kpiCsv).toBeDefined();
      const cvrRow = kpiCsv?.rows.find(row => row[1] === "CVR");

      const noteIndex = kpiCsv?.rows[0].indexOf("reliability_note");

      if (noteIndex !== undefined && noteIndex !== -1) {
        expect(cvrRow?.[noteIndex]).toBe(
          "Wait for ≥200 clicks for stable CVR."
        );
      }
    });

    it("should handle metrics without reliability data", () => {
      const metric: MetricEntry = {
        label: "Spend",
        current: 1000,
        previous: 900,
        // No reliability data
      };

      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [metric],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");

      expect(kpiCsv).toBeDefined();
      const spendRow = kpiCsv?.rows.find(row => row[1] === "Spend");

      const reliabilityFlagIndex = kpiCsv?.rows[0].indexOf("reliability_flag");
      const codesIndex = kpiCsv?.rows[0].indexOf("reliability_codes");
      const levelsIndex = kpiCsv?.rows[0].indexOf("reliability_levels");
      const noteIndex = kpiCsv?.rows[0].indexOf("reliability_note");

      if (reliabilityFlagIndex !== undefined && reliabilityFlagIndex !== -1) {
        expect(spendRow?.[reliabilityFlagIndex]).toBe("");
      }
      if (codesIndex !== undefined && codesIndex !== -1) {
        expect(spendRow?.[codesIndex]).toBe("");
      }
      if (levelsIndex !== undefined && levelsIndex !== -1) {
        expect(spendRow?.[levelsIndex]).toBe("");
      }
      if (noteIndex !== undefined && noteIndex !== -1) {
        expect(spendRow?.[noteIndex]).toBe("");
      }
    });
  });

  describe("buildForecastRows with reliability data", () => {
    it("should include reliability columns in forecast CSV", () => {
      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: {
          current: "2024-01-08 to 2024-01-14",
          previous: "2024-01-01 to 2024-01-07",
        },
        high_level: [],
        methodology: [],
        confidence: {},
        forecasting_data: {
          trend_projections: [
            {
              metric_name: "CTR",
              period: "30_days",
              trend_direction: "up",
              growth_rate: 15.5,
              confidence: 0.75,
              projected_values: [0.026, 0.027, 0.028],
            },
          ],
          overall_trend: "positive",
          trend_summary: "Performance improving",
          forecast_insights: [],
          industry_benchmarks: [],
          growth_opportunities: [],
          danger_zones: [],
        },
      };

      const artifacts = toCsvArtifacts(report);
      const forecastCsv = artifacts.find(a => a.name === "forecasts.csv");

      expect(forecastCsv).toBeDefined();
      expect(forecastCsv?.rows[0]).toContain("reliability_flag");
      expect(forecastCsv?.rows[0]).toContain("reliability_codes");
      expect(forecastCsv?.rows[0]).toContain("reliability_levels");
    });

    it("should export forecast reliability data correctly", () => {
      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: {
          current: "2024-01-08 to 2024-01-14",
          previous: "2024-01-01 to 2024-01-07",
        },
        high_level: [],
        methodology: [],
        confidence: {},
        forecasting_data: {
          trend_projections: [
            {
              metric_name: "CTR",
              period: "30_days",
              trend_direction: "up",
              growth_rate: 15.5,
              confidence: 0.75,
              projected_values: [0.026, 0.027],
            },
          ],
          overall_trend: "positive",
          trend_summary: "Performance improving",
          forecast_insights: [],
          industry_benchmarks: [],
          growth_opportunities: [],
          danger_zones: [],
        },
        forecasts: [
          {
            metric: "CTR",
            horizon_days: 30,
            dates: ["2024-01-15", "2024-01-16"],
            blocks: [],
            reliability: {
              isReliable: false,
              reasons: [
                {
                  code: "SHORT_WINDOW",
                  level: "info",
                  message: "Short analysis window",
                },
                {
                  code: "DATA_GAP",
                  level: "caution",
                  message: "Missing 2 days",
                },
              ],
            },
          },
        ],
      };

      const artifacts = toCsvArtifacts(report);
      const forecastCsv = artifacts.find(a => a.name === "forecasts.csv");

      expect(forecastCsv).toBeDefined();

      // Find rows for CTR forecast
      const ctrRows = forecastCsv?.rows.filter(row => row[1] === "ctr");
      expect(ctrRows?.length).toBe(2); // Two forecast points

      const reliabilityFlagIndex =
        forecastCsv?.rows[0].indexOf("reliability_flag");
      const codesIndex = forecastCsv?.rows[0].indexOf("reliability_codes");
      const levelsIndex = forecastCsv?.rows[0].indexOf("reliability_levels");

      if (reliabilityFlagIndex !== undefined && reliabilityFlagIndex !== -1) {
        expect(ctrRows?.[0][reliabilityFlagIndex]).toBe("false");
        expect(ctrRows?.[1][reliabilityFlagIndex]).toBe("false"); // All rows should have same reliability
      }

      if (codesIndex !== undefined && codesIndex !== -1) {
        expect(ctrRows?.[0][codesIndex]).toBe("SHORT_WINDOW|DATA_GAP");
      }

      if (levelsIndex !== undefined && levelsIndex !== -1) {
        expect(ctrRows?.[0][levelsIndex]).toBe("info|caution");
      }
    });

    it("should handle forecasts without reliability data", () => {
      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: {
          current: "2024-01-08 to 2024-01-14",
          previous: "2024-01-01 to 2024-01-07",
        },
        high_level: [],
        methodology: [],
        confidence: {},
        forecasting_data: {
          trend_projections: [
            {
              metric_name: "CPL",
              period: "30_days",
              trend_direction: "down",
              growth_rate: -5.0,
              confidence: 0.8,
              projected_values: [48, 47],
            },
          ],
          overall_trend: "improving",
          trend_summary: "CPL decreasing",
          forecast_insights: [],
          industry_benchmarks: [],
          growth_opportunities: [],
          danger_zones: [],
        },
        // No forecasts array with reliability data
      };

      const artifacts = toCsvArtifacts(report);
      const forecastCsv = artifacts.find(a => a.name === "forecasts.csv");

      expect(forecastCsv).toBeDefined();

      const cplRows = forecastCsv?.rows.filter(row => row[1] === "cpl");
      expect(cplRows?.length).toBe(2);

      const reliabilityFlagIndex =
        forecastCsv?.rows[0].indexOf("reliability_flag");

      if (reliabilityFlagIndex !== undefined && reliabilityFlagIndex !== -1) {
        expect(cplRows?.[0][reliabilityFlagIndex]).toBe("");
      }
    });
  });

  describe("All reliability warning codes in CSV", () => {
    it("should handle all 8 reliability warning codes", () => {
      const allWarnings: ReliabilityWarning[] = [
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

      const metric: MetricEntry = {
        label: "CVR",
        current: 0.04,
        previous: 0.035,
        reliability: {
          isReliable: false,
          reasons: allWarnings,
        },
      };

      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [metric],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");

      const cvrRow = kpiCsv?.rows.find(row => row[1] === "CVR");
      const codesIndex = kpiCsv?.rows[0].indexOf("reliability_codes");
      const levelsIndex = kpiCsv?.rows[0].indexOf("reliability_levels");

      if (codesIndex !== undefined && codesIndex !== -1) {
        const codes = String(cvrRow?.[codesIndex]);
        expect(codes).toContain("LOW_CLICKS");
        expect(codes).toContain("LOW_CONVERSIONS");
        expect(codes).toContain("NO_LEADS");
        expect(codes).toContain("DATA_GAP");
        expect(codes).toContain("OUTLIER_VARIANCE");
        expect(codes).toContain("EXTERNAL_EVENT");
        expect(codes).toContain("TRACKING_SUSPECT");
        expect(codes).toContain("SHORT_WINDOW");
      }

      if (levelsIndex !== undefined && levelsIndex !== -1) {
        const levels = String(cvrRow?.[levelsIndex]);
        expect(levels).toContain("caution");
        expect(levels).toContain("critical");
        expect(levels).toContain("info");
      }
    });
  });

  describe("CSV formatting with special characters", () => {
    it("should properly escape reliability messages with special characters", () => {
      const metric: MetricEntry = {
        label: "CVR",
        current: 0.04,
        previous: 0.035,
        reliability: {
          isReliable: false,
          reasons: [],
          minSampleNote: "Wait for ≥200 clicks — then review CVR stability.",
        },
      };

      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [metric],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");
      const csvString = toCsv(kpiCsv?.rows ?? []);

      // Verify special characters are properly preserved
      expect(csvString).toContain("—");
      expect(csvString).toContain("≥");
      expect(csvString).toBeDefined();
    });

    it("should properly escape pipe characters if present", () => {
      const metric: MetricEntry = {
        label: "CVR",
        current: 0.04,
        previous: 0.035,
        reliability: {
          isReliable: false,
          reasons: [
            { code: "LOW_CLICKS", level: "caution", message: "Message 1" },
            { code: "LOW_CONVERSIONS", level: "caution", message: "Message 2" },
          ],
        },
      };

      const report: ClientReportV2 = {
        client_name: "Test Client",
        period_label: "Week 1",
        period_dates: { current: "", previous: "" },
        high_level: [metric],
        methodology: [],
        confidence: {},
      };

      const artifacts = toCsvArtifacts(report);
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");
      const csvString = toCsv(kpiCsv?.rows ?? []);

      // Verify pipe delimiter is present in codes
      expect(csvString).toContain("LOW_CLICKS|LOW_CONVERSIONS");
      expect(csvString).toContain("caution|caution");
    });
  });

  describe("Integration tests", () => {
    it("should export complete report with all reliability features", () => {
      const report: ClientReportV2 = {
        report_id: "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
        client_name: "Complete Test Client",
        client_slug: "complete-test-client",
        period_label: "Week 1 vs Week 2",
        period_dates: {
          current: "2024-01-08 to 2024-01-14",
          previous: "2024-01-01 to 2024-01-07",
        },
        high_level: [
          {
            label: "CTR",
            current: 0.025,
            previous: 0.022,
            pct_change: 13.64,
            reliability: {
              isReliable: true,
              reasons: [],
            },
          },
          {
            label: "CVR",
            current: 0.04,
            previous: 0.035,
            pct_change: 14.29,
            reliability: {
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
          },
          {
            label: "CPL",
            current: 50,
            previous: 45,
            pct_change: 11.11,
            reliability: {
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
        ],
        methodology: [],
        confidence: {},
        reliabilityConfig: {
          minClicks: 200,
          minConversions: 5,
          minWindowDays: 7,
        },
        globalWarnings: [
          {
            code: "SHORT_WINDOW",
            level: "info",
            message: "Short analysis window",
          },
          { code: "DATA_GAP", level: "caution", message: "Missing 2 days" },
        ],
      };

      const artifacts = toCsvArtifacts(report);

      // Verify all artifacts are created
      expect(artifacts.length).toBe(5);
      expect(artifacts.find(a => a.name === "report_meta.csv")).toBeDefined();
      expect(artifacts.find(a => a.name === "kpis.csv")).toBeDefined();
      expect(artifacts.find(a => a.name === "forecasts.csv")).toBeDefined();
      expect(
        artifacts.find(a => a.name === "recommendations.csv")
      ).toBeDefined();
      expect(
        artifacts.find(a => a.name === "quality_and_methodology.csv")
      ).toBeDefined();

      // Verify meta CSV has reliability config
      const metaCsv = artifacts.find(a => a.name === "report_meta.csv");
      expect(metaCsv?.rows[1]).toContain(200);
      expect(metaCsv?.rows[1]).toContain(5);
      expect(metaCsv?.rows[1]).toContain(7);

      // Verify KPI CSV has all reliability data
      const kpiCsv = artifacts.find(a => a.name === "kpis.csv");
      const ctrRow = kpiCsv?.rows.find(row => row[1] === "CTR");
      const cvrRow = kpiCsv?.rows.find(row => row[1] === "CVR");
      const cplRow = kpiCsv?.rows.find(row => row[1] === "CPL");

      expect(ctrRow).toBeDefined();
      expect(cvrRow).toBeDefined();
      expect(cplRow).toBeDefined();

      const reliabilityFlagIndex = kpiCsv?.rows[0].indexOf("reliability_flag");
      if (reliabilityFlagIndex !== undefined && reliabilityFlagIndex !== -1) {
        expect(ctrRow?.[reliabilityFlagIndex]).toBe("true");
        expect(cvrRow?.[reliabilityFlagIndex]).toBe("false");
        expect(cplRow?.[reliabilityFlagIndex]).toBe("false");
      }
    });
  });
});
