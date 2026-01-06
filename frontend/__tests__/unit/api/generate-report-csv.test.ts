import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/generate-report-csv";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../lib/server/authz";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

describe("API /generate-report-csv", () => {
  const baseReport = {
    report_id: "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
    client_name: "Acme Inc.",
    client_slug: "acme-inc",
    period_label: "Last 7 days",
    period_dates: {
      current: "2025-10-04 to 2025-10-11",
      previous: "2025-09-27 to 2025-10-03",
    },
    timezone: "America/Denver",
    high_level: [
      {
        label: "Spend",
        current: 3150.25,
        previous: 2810.1,
        pct_change: 12.1,
        trend_direction: "up",
        confidence: "high",
        confidence_score: 78,
        confidence_volume_factor: 0.85,
        confidence_stability_factor: 0.7,
        confidence_recency_factor: 0.6,
        confidence_anomaly_penalty: 0.05,
      },
    ],
    recommendations: [
      {
        horizon: "immediate",
        title: "Increase budget +10% on Campaign A",
        actions: ["Raise daily cap by $150"],
        success_metric: "Keep CPL ≤ $14 over next 14 days",
        confidence: 0.87,
      },
    ],
    data_warnings: [
      {
        type: "low_sample",
        severity: "medium",
        message: "Some ad sets < 50 clicks; CVR uses Bayesian smoothing",
        affected_metrics: ["CVR"],
      },
    ],
    methodology: [
      {
        title: "CVR_METHOD",
        description: "CVR = conversions/clicks; smoothed for low volume",
      },
    ],
    confidence: {
      Spend: {
        score: 78,
        band: "high",
        factors: ["Stable volume"],
      },
    },
    forecasting_data: {
      trend_projections: [
        {
          metric_name: "leads",
          period: "28_day",
          method: "moving_average",
          projected_values: [20, 21, 22],
          confidence: 0.8,
          trend_direction: "increasing",
          growth_rate: 4,
          quantiles: {
            p10: [18, 19, 20],
            p50: [20, 21, 22],
            p90: [22, 23, 24],
          },
          backtest: {
            sMAPE: 0.1,
            mae: 1.2,
            coverage: 0.84,
          },
          diagnostics: {
            residualStd: 1.1,
            changePoints: [0],
            anomalies: [],
          },
        },
      ],
      industry_benchmarks: [],
      forecast_insights: [],
      danger_zones: [],
      growth_opportunities: [],
      overall_trend: "positive",
    },
  };

  const authContext = {
    orgId: "org_123",
    userId: "user_123",
    role: "ADMIN",
  };

  beforeEach(() => {
    (authenticateApiRequest as jest.Mock).mockResolvedValue({ ...authContext });
    (requireAccess as jest.Mock).mockResolvedValue(undefined);
    (validateOrgScopedRequest as jest.Mock).mockReturnValue(undefined);
    (logAudit as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("returns a base64-encoded ZIP when report is provided", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: { report: baseReport },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(data.success).toBe(true);
    expect(typeof data.base64).toBe("string");
    expect(data.base64.length).toBeGreaterThan(100);
    expect(data.filename).toMatch(/FunnelLIFT_AI_Report\.zip$/);
    expect(data.contentType).toBe("application/zip");
    expect(validateOrgScopedRequest).toHaveBeenCalledWith(
      baseReport,
      expect.objectContaining(authContext)
    );
    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: authContext.orgId,
        userId: authContext.userId,
        action: "report.download",
      })
    );
  });

  it("rejects requests without a report payload", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {},
    });

    await handler(req, res);
    expect(res._getStatusCode()).toBe(400);
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("rejects requests without authentication", async () => {
    (authenticateApiRequest as jest.Mock).mockRejectedValue({
      status: 401,
      message: "Unauthorized",
    });

    const { req, res } = createMocks({
      method: "POST",
      body: { report: baseReport },
    });

    await handler(req, res);
    expect(res._getStatusCode()).toBe(401);
    expect(logAudit).not.toHaveBeenCalled();
  });
});
