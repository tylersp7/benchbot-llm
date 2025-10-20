import type { ForecastingResult } from "../../../lib/forecasting";
import { applyIntervalTuningToForecast } from "../../../lib/forecasting-tuning";

describe("applyIntervalTuningToForecast", () => {
  it("adjusts quantiles and confidence using interval scale", () => {
    const forecasting: ForecastingResult = {
      trend_projections: [
        {
          metric_name: "leads",
          period: "7_day",
          method: "moving_average",
          projected_values: [100, 110, 120],
          confidence: 0.8,
          trend_direction: "increasing",
          growth_rate: 12,
          quantiles: {
            p10: [90, 95, 100],
            p50: [100, 110, 120],
            p90: [110, 125, 140],
          },
        },
      ],
      industry_benchmarks: [],
      forecast_insights: [],
      danger_zones: [],
      growth_opportunities: [],
      overall_trend: "positive",
    };

    applyIntervalTuningToForecast(forecasting, [
      {
        metric: "leads",
        horizonDays: 7,
        crps: 0.2,
        intervalScale: 1.2,
        computedAt: new Date().toISOString(),
      },
    ]);

    const projection = forecasting.trend_projections[0];
    expect(projection.quantiles?.p10).toEqual([88, 92, 96]);
    expect(projection.quantiles?.p90).toEqual([112, 128, 144]);
    expect(projection.confidence).toBeCloseTo(0.666, 2);
    expect(projection.diagnostics?.intervalScaleApplied).toBe(1.2);
  });

  it("ignores projections without matching tuning", () => {
    const forecasting: ForecastingResult = {
      trend_projections: [
        {
          metric_name: "spend",
          period: "30_day",
          method: "moving_average",
          projected_values: [50, 55],
          confidence: 0.5,
          trend_direction: "stable",
          growth_rate: 0,
        },
      ],
      industry_benchmarks: [],
      forecast_insights: [],
      danger_zones: [],
      growth_opportunities: [],
      overall_trend: "stable",
    };

    applyIntervalTuningToForecast(forecasting, []);
    expect(forecasting.trend_projections[0].confidence).toBe(0.5);
  });
});
