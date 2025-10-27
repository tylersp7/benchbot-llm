import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/forecast/summary";
import type { TrendProjection } from "../../../lib/forecasting";

const projection: TrendProjection = {
  metric_name: "Spend",
  period: "7_day",
  method: "foundation_model_timegpt",
  projected_values: [100, 110],
  confidence: 0.8,
  trend_direction: "increasing",
  growth_rate: 5.2,
  quantiles: {
    p10: [90, 95],
    p50: [100, 108],
    p90: [110, 121],
  },
  diagnostics: {
    foundationModel: {
      provider: "timegpt",
      modelVersion: "timegpt-1",
      latencyMs: 200,
      costUsd: 0.02,
      cacheHit: false,
    },
  },
};

describe("POST /api/forecast/summary", () => {
  it("returns summaries for valid projections", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: { projections: [projection] },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(Array.isArray(data.summaries)).toBe(true);
    expect(data.summaries[0].metric).toBe("Spend");
  });

  it("rejects requests without projections", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {},
    });

    await handler(req, res);
    expect(res._getStatusCode()).toBe(400);
  });
});
