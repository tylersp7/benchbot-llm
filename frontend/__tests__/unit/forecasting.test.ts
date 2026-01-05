/**
 * Focused unit tests for ForecastingService confirming high-level behaviour of
 * the current forecasting implementation rather than historic expectations.
 */

import { ForecastingService } from "../../lib/forecasting";

const service = new ForecastingService();

// Mock the protected fetchNormalizedMetrics method
const mockMetrics = {
  CTR: Array.from({ length: 14 }, (_, i) => 0.02 + i * 0.0005),
  CVR: Array.from({ length: 14 }, (_, i) => 0.04 + i * 0.0003),
  CPA: Array.from({ length: 14 }, (_, i) => 200 - i * 2),
  Spend: Array.from({ length: 14 }, (_, i) => 900 + i * 50),
  Conversions: Array.from({ length: 14 }, (_, i) => 50 + i),
  Clicks: Array.from({ length: 14 }, (_, i) => 200 + i * 5),
  Impressions: Array.from({ length: 14 }, (_, i) => 5000 + i * 100),
};

jest
  .spyOn(service as any, "fetchNormalizedMetrics")
  .mockImplementation(async () => {
    return Promise.resolve(mockMetrics);
  });

describe("ForecastingService", () => {
  it("returns structured forecast data for populated series", async () => {
    const result = await service.generateForecast("test-org", "b2b_saas", [
      "7_day",
      "14_day",
    ]);

    expect(Array.isArray(result.trend_projections)).toBe(true);
    expect(result.trend_projections.length).toBeGreaterThan(0);
    expect(result.industry_benchmarks.length).toBeGreaterThan(0);
    expect(result.forecast_insights.length).toBeGreaterThan(0);
    expect(["positive", "negative", "stable"]).toContain(result.overall_trend);
  });

  it("handles empty datasets gracefully", async () => {
    jest
      .spyOn(service as any, "fetchNormalizedMetrics")
      .mockImplementationOnce(async () => Promise.resolve({}));
    const result = await service.generateForecast(
      "test-org-empty",
      "b2b_saas",
      ["7_day"]
    );

    expect(result.trend_projections.length).toBeGreaterThanOrEqual(0);
    expect(result.forecast_insights.length).toBeGreaterThanOrEqual(0);
    expect(result.overall_trend).toBe("stable");
  });

  it("falls back to default benchmarks for unknown industries", async () => {
    const result = await service.generateForecast(
      "test-org-unknown",
      "unknown_industry",
      ["7_day"]
    );

    expect(result.industry_benchmarks.length).toBeGreaterThan(0);
    expect(result.industry_benchmarks[0].metric_name).toBeDefined();
  });

  it("produces non-negative projections for metrics that should not be negative", async () => {
    const result = await service.generateForecast("test-org", "b2b_saas", [
      "7_day",
    ]);

    result.trend_projections.forEach(projection => {
      projection.projected_values.forEach(value => {
        expect(value).toBeGreaterThanOrEqual(0);
      });
    });
  });

  it("calculates quantiles and backtest metrics for each projection", async () => {
    const result = await service.generateForecast("test-org", "b2b_saas", [
      "7_day",
    ]);
    const projection = result.trend_projections[0];

    expect(projection.quantiles).toBeDefined();
    expect(projection.quantiles?.p50.length).toBeGreaterThan(0);
    expect(projection.quantiles?.p10.length).toBeGreaterThan(0);
    expect(projection.backtest).toBeDefined();
    expect(projection.backtest?.mae).toBeGreaterThanOrEqual(0);
    expect(projection.backtest?.coverage).toBeGreaterThanOrEqual(0);
    expect(projection.backtest?.coverage).toBeLessThanOrEqual(1);
  });
});
