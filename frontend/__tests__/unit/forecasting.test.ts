/**
 * Unit Tests for Forecasting Service
 *
 * Tests core forecasting algorithms, industry benchmarking,
 * trend detection, and prediction accuracy with various data scenarios
 */

import {
  ForecastingService,
  TrendProjection,
  IndustryBenchmark,
  ForecastingResult,
} from "../../lib/forecasting";

describe("ForecastingService", () => {
  let forecastingService: ForecastingService;

  beforeEach(() => {
    forecastingService = new ForecastingService();
  });

  describe("MovingAveragePredictor", () => {
    test("handles insufficient data gracefully", () => {
      const csvData = [
        { Date: "2023-01-01", CTR: "0.02", Spend: "1000" },
        { Date: "2023-01-02", CTR: "0.025", Spend: "1200" },
      ];

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.trend_projections).toHaveLength(4); // CTR, Spend, and any other metrics
      expect(result.trend_projections[0].confidence).toBeLessThan(0.5); // Low confidence due to limited data
    });

    test("predicts stable trends correctly", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: "0.025",
        Spend: "1000",
        CVR: "0.05",
        CPA: "200",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const ctrProjection = result.trend_projections.find(
        p => p.metric_name === "CTR"
      );
      expect(ctrProjection).toBeDefined();
      expect(ctrProjection!.trend_direction).toBe("stable");
      expect(ctrProjection!.projected_values).toHaveLength(7);

      // All projected values should be close to 0.025
      ctrProjection!.projected_values.forEach(value => {
        expect(value).toBeCloseTo(0.025, 3);
      });
    });

    test("detects increasing trends", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.02 + i * 0.002), // Increasing trend
        Spend: "1000",
        CVR: "0.05",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const ctrProjection = result.trend_projections.find(
        p => p.metric_name === "CTR"
      );
      expect(ctrProjection).toBeDefined();
      expect(ctrProjection!.trend_direction).toBe("increasing");
      expect(ctrProjection!.growth_rate).toBeGreaterThan(0);
    });

    test("detects decreasing trends", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.05 - i * 0.002), // Decreasing trend
        Spend: "1000",
        CVR: "0.05",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const ctrProjection = result.trend_projections.find(
        p => p.metric_name === "CTR"
      );
      expect(ctrProjection).toBeDefined();
      expect(ctrProjection!.trend_direction).toBe("decreasing");
      expect(ctrProjection!.growth_rate).toBeLessThan(0);
    });

    test("handles missing and invalid data", () => {
      const csvData = [
        { Date: "2023-01-01", CTR: "invalid", Spend: "1000", CVR: null },
        { Date: "2023-01-02", CTR: "0.025", Spend: "NaN", CVR: undefined },
        { Date: "2023-01-03", CTR: "0.03", Spend: "1200", CVR: "0.05" },
        { Date: "2023-01-04", CTR: "", Spend: "-500", CVR: "Infinity" },
      ];

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      // Should still generate projections for valid data points
      expect(result.trend_projections.length).toBeGreaterThan(0);

      // Should filter out invalid values
      const ctrProjection = result.trend_projections.find(
        p => p.metric_name === "CTR"
      );
      expect(ctrProjection).toBeDefined();
    });
  });

  describe("LinearRegressionPredictor", () => {
    test("calculates linear trends accurately", () => {
      // Perfect linear trend: y = 0.01 + 0.001*x
      const csvData = Array.from({ length: 20 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.01 + i * 0.001),
        Spend: String(1000 + i * 100),
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const ctrProjection = result.trend_projections.find(
        p => p.metric_name === "CTR" && p.method === "linear_regression"
      );

      if (ctrProjection) {
        expect(ctrProjection.confidence).toBeGreaterThan(0.9); // High confidence for perfect linear trend
        expect(ctrProjection.trend_direction).toBe("increasing");
      }
    });

    test("handles non-linear data appropriately", () => {
      // Random/volatile data
      const csvData = Array.from({ length: 20 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.02 + (Math.random() - 0.5) * 0.02),
        Spend: String(1000 + (Math.random() - 0.5) * 500),
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      // Should have lower confidence for volatile data
      result.trend_projections.forEach(projection => {
        expect(projection.confidence).toBeGreaterThan(0);
        expect(projection.confidence).toBeLessThan(1);
      });
    });
  });

  describe("Industry Benchmarking", () => {
    test("calculates percentiles correctly", () => {
      const csvData = [
        {
          Date: "2023-01-01",
          CTR: "0.025", // Should be around 75th percentile for B2B SaaS
          CVR: "0.015", // Should be around 25th percentile
          CPA: "250", // Should be around 50th percentile
        },
      ];

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const ctrBenchmark = result.industry_benchmarks.find(
        b => b.metric_name === "CTR"
      );
      const cvrBenchmark = result.industry_benchmarks.find(
        b => b.metric_name === "CVR"
      );
      const cpaBenchmark = result.industry_benchmarks.find(
        b => b.metric_name === "CPA"
      );

      expect(ctrBenchmark?.percentile).toBeGreaterThan(50);
      expect(cvrBenchmark?.percentile).toBeLessThan(50);
      expect(cpaBenchmark?.percentile).toBeCloseTo(50, 10);
    });

    test("provides appropriate performance assessments", () => {
      const excellentData = [
        {
          Date: "2023-01-01",
          CTR: "0.035", // 90th percentile - excellent
          CVR: "0.060", // 90th percentile - excellent
          CPA: "150", // Better than 25th percentile - excellent
        },
      ];

      const result = forecastingService.generateForecast(
        excellentData,
        "b2b_saas",
        ["7_day"]
      );

      result.industry_benchmarks.forEach(benchmark => {
        expect(benchmark.performance_assessment).toBeOneOf([
          "excellent",
          "good",
        ]);
        expect(benchmark.recommendations).toContain(
          expect.stringMatching(/maintain|scale|share/i)
        );
      });
    });

    test("handles different industries correctly", () => {
      const csvData = [
        {
          Date: "2023-01-01",
          CTR: "0.020",
          CVR: "0.030",
          CPA: "180",
        },
      ];

      const b2bResult = forecastingService.generateForecast(
        csvData,
        "b2b_saas",
        ["7_day"]
      );
      const ecomResult = forecastingService.generateForecast(
        csvData,
        "ecommerce",
        ["7_day"]
      );

      // Same values should have different percentiles in different industries
      const b2bCtrBenchmark = b2bResult.industry_benchmarks.find(
        b => b.metric_name === "CTR"
      );
      const ecomCtrBenchmark = ecomResult.industry_benchmarks.find(
        b => b.metric_name === "CTR"
      );

      expect(b2bCtrBenchmark?.percentile).not.toEqual(
        ecomCtrBenchmark?.percentile
      );
    });
  });

  describe("Forecast Insights Generation", () => {
    test("generates opportunity insights for positive trends", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.02 + i * 0.003), // Strong increasing trend
        CVR: String(0.03 + i * 0.002),
        Spend: "1000",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const opportunityInsights = result.forecast_insights.filter(
        insight => insight.type === "opportunity"
      );
      expect(opportunityInsights.length).toBeGreaterThan(0);

      const growthInsight = opportunityInsights.find(insight =>
        insight.title.includes("Positive Growth")
      );
      expect(growthInsight).toBeDefined();
      expect(growthInsight!.recommended_actions).toContain(
        expect.stringMatching(/monitor|investment|document/i)
      );
    });

    test("generates warning insights for declining trends", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.05 - i * 0.003), // Strong decreasing trend
        CVR: String(0.06 - i * 0.002),
        Spend: "1000",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const warningInsights = result.forecast_insights.filter(
        insight => insight.type === "warning"
      );
      expect(warningInsights.length).toBeGreaterThan(0);

      const declineInsight = warningInsights.find(insight =>
        insight.title.includes("Declining")
      );
      expect(declineInsight).toBeDefined();
      expect(declineInsight!.recommended_actions).toContain(
        expect.stringMatching(/investigate|review|consider/i)
      );
    });

    test("generates industry performance insights", () => {
      const csvData = [
        {
          Date: "2023-01-01",
          CTR: "0.035", // Excellent performance
          CVR: "0.060", // Excellent performance
          CPA: "150", // Excellent performance
        },
      ];

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      const industryInsight = result.forecast_insights.find(insight =>
        insight.title.includes("Industry-Leading")
      );
      expect(industryInsight).toBeDefined();
      expect(industryInsight!.type).toBe("opportunity");
      expect(industryInsight!.recommended_actions).toContain(
        expect.stringMatching(/share|scale|document/i)
      );
    });
  });

  describe("Danger Zone Detection", () => {
    test("identifies critical declining metrics", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.05 - i * 0.004), // 20%+ decline
        Spend: String(1000 - i * 100), // Massive decline
        CVR: "0.05", // Stable
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.danger_zones.length).toBeGreaterThan(0);
      expect(result.danger_zones.some(zone => zone.includes("CTR"))).toBe(true);
      expect(result.danger_zones.some(zone => zone.includes("decline"))).toBe(
        true
      );
    });

    test("ignores minor fluctuations", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.025 + (Math.random() - 0.5) * 0.002), // Minor fluctuations
        Spend: String(1000 + (Math.random() - 0.5) * 50),
        CVR: "0.05",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      // Should not generate danger zones for minor fluctuations
      expect(result.danger_zones.length).toBe(0);
    });
  });

  describe("Growth Opportunity Identification", () => {
    test("identifies high-growth potential metrics", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        Conversions: String(50 + i * 5), // Strong growth
        CTR: String(0.02 + i * 0.002), // Moderate growth
        Spend: "1000",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.growth_opportunities.length).toBeGreaterThan(0);
      expect(
        result.growth_opportunities.some(opp =>
          opp.includes("growth potential")
        )
      ).toBe(true);
    });

    test("identifies benchmark improvement opportunities", () => {
      const csvData = [
        {
          Date: "2023-01-01",
          CTR: "0.010", // Below 25th percentile
          CVR: "0.012", // Below 25th percentile
          CPA: "500", // Above 75th percentile (bad)
        },
      ];

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.growth_opportunities.length).toBeGreaterThan(0);
      expect(
        result.growth_opportunities.some(opp =>
          opp.includes("room for improvement")
        )
      ).toBe(true);
    });
  });

  describe("Overall Trend Assessment", () => {
    test("correctly identifies positive overall trend", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.02 + i * 0.001),
        CVR: String(0.03 + i * 0.002),
        CPA: String(250 - i * 5), // Decreasing CPA is good
        Spend: String(1000 + i * 50),
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.overall_trend).toBe("positive");
    });

    test("correctly identifies negative overall trend", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.05 - i * 0.002),
        CVR: String(0.06 - i * 0.003),
        CPA: String(200 + i * 10), // Increasing CPA is bad
        Spend: String(1000 - i * 30),
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.overall_trend).toBe("negative");
    });

    test("correctly identifies stable overall trend", () => {
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.025 + (Math.random() - 0.5) * 0.002), // Small random variations
        CVR: String(0.05 + (Math.random() - 0.5) * 0.003),
        CPA: "250",
        Spend: "1000",
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.overall_trend).toBe("stable");
    });
  });

  describe("Edge Cases and Error Handling", () => {
    test("handles empty CSV data", () => {
      const result = forecastingService.generateForecast([], "b2b_saas", [
        "7_day",
      ]);

      expect(result.trend_projections).toHaveLength(0);
      expect(result.industry_benchmarks).toHaveLength(0);
      expect(result.forecast_insights).toHaveLength(0);
      expect(result.overall_trend).toBe("stable");
    });

    test("handles CSV data without target metrics", () => {
      const csvData = [
        { Date: "2023-01-01", OtherMetric: "100" },
        { Date: "2023-01-02", AnotherMetric: "200" },
      ];

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result.trend_projections).toHaveLength(0);
      expect(result.industry_benchmarks).toHaveLength(0);
    });

    test("handles invalid industry parameter", () => {
      const csvData = [
        {
          Date: "2023-01-01",
          CTR: "0.025",
          CVR: "0.05",
        },
      ];

      const result = forecastingService.generateForecast(
        csvData,
        "invalid_industry",
        ["7_day"]
      );

      // Should default to b2b_saas benchmarks
      expect(result.industry_benchmarks.length).toBeGreaterThan(0);
      expect(result.industry_benchmarks[0].industry).toBe("invalid_industry");
    });

    test("handles multiple projection periods", () => {
      const csvData = Array.from({ length: 30 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(0.025 + i * 0.0001),
        Spend: String(1000 + i * 10),
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
        "14_day",
        "30_day",
      ]);

      // Should have projections for each metric and each period
      const ctrProjections = result.trend_projections.filter(
        p => p.metric_name === "CTR"
      );
      expect(ctrProjections).toHaveLength(3); // One for each period

      expect(ctrProjections.some(p => p.period === "7_day")).toBe(true);
      expect(ctrProjections.some(p => p.period === "14_day")).toBe(true);
      expect(ctrProjections.some(p => p.period === "30_day")).toBe(true);
    });

    test("ensures non-negative projected values", () => {
      // Create data with strong negative trend that could predict negative values
      const csvData = Array.from({ length: 14 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: String(Math.max(0.001, 0.1 - i * 0.01)), // Steep decline
        Spend: String(Math.max(1, 5000 - i * 500)),
      }));

      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "30_day",
      ]);

      // All projected values should be non-negative
      result.trend_projections.forEach(projection => {
        projection.projected_values.forEach(value => {
          expect(value).toBeGreaterThanOrEqual(0);
        });
      });
    });
  });

  describe("Performance and Accuracy", () => {
    test("completes forecasting within reasonable time", async () => {
      const csvData = Array.from({ length: 100 }, (_, i) => ({
        Date: `2023-01-${String((i % 30) + 1).padStart(2, "0")}`,
        CTR: String(0.025 + Math.sin(i / 10) * 0.01), // Cyclical pattern
        CVR: String(0.05 + Math.cos(i / 8) * 0.02),
        CPA: String(250 + Math.random() * 100),
        Spend: String(1000 + i * 10),
        Conversions: String(50 + Math.floor(Math.random() * 20)),
      }));

      const startTime = Date.now();
      const result = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
        "14_day",
        "30_day",
      ]);
      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(1000); // Should complete within 1 second
      expect(result.trend_projections.length).toBeGreaterThan(0);
    });

    test("provides consistent results for identical input", () => {
      const csvData = Array.from({ length: 20 }, (_, i) => ({
        Date: `2023-01-${String(i + 1).padStart(2, "0")}`,
        CTR: "0.025",
        CVR: "0.05",
        CPA: "250",
      }));

      const result1 = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);
      const result2 = forecastingService.generateForecast(csvData, "b2b_saas", [
        "7_day",
      ]);

      expect(result1.trend_projections).toEqual(result2.trend_projections);
      expect(result1.industry_benchmarks).toEqual(result2.industry_benchmarks);
      expect(result1.overall_trend).toBe(result2.overall_trend);
    });
  });
});
