import { buildForecastSummaries } from "../../lib/forecast-summary";
import type { TrendProjection } from "../../lib/forecasting";

const makeProjection = (
  overrides: Partial<TrendProjection> = {}
): TrendProjection => ({
  metric_name: "Spend",
  period: "7_day",
  method: "foundation_model_timegpt",
  projected_values: [120, 130, 140],
  confidence: 0.82,
  trend_direction: "increasing",
  growth_rate: 8.4,
  quantiles: {
    p10: [110, 115, 118],
    p50: [120, 128, 135],
    p90: [130, 140, 150],
  },
  diagnostics: {
    foundationModel: {
      provider: "timegpt",
      modelVersion: "timegpt-1",
      latencyMs: 220,
      costUsd: 0.02,
      cacheHit: false,
    },
  },
  ...overrides,
});

describe("buildForecastSummaries", () => {
  it("creates summary entries for foundation model projections", () => {
    const summaries = buildForecastSummaries([makeProjection()]);
    expect(summaries).toHaveLength(1);

    const summary = summaries[0];
    expect(summary.metric).toBe("Spend");
    expect(summary.modelUsed).toBe("foundation:timegpt");
    expect(summary.confidenceInterval).toEqual({
      lower: 118,
      median: 135,
      upper: 150,
    });
    expect(summary.reason).toContain("Projected to grow");
    expect(summary.seasonality).toMatch(/No material seasonal pattern/i);
  });

  it("describes transfer learning diagnostics when present", () => {
    const projection: TrendProjection = makeProjection({
      method: "transfer_learning",
      diagnostics: {
        transferLearning: {
          globalContribution: 0.7,
          localContribution: 0.3,
          seasonalAdjustment: 0.05,
        },
      },
    });

    const [summary] = buildForecastSummaries([projection]);
    expect(summary.modelUsed).toBe("transfer_learning:70-30");
    expect(summary.reason).toContain("70% global signal");
    expect(summary.seasonality).toContain("adds roughly 5.0%");
  });
});
