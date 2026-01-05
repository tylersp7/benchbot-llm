import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/generate-pdf-report";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../lib/server/authz";
import {
  canAccessFeature,
  getUpgradeCTA,
} from "../../../lib/server/tier-limits";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

jest.mock("../../../lib/server/tier-limits", () => ({
  canAccessFeature: jest.fn(),
  getUpgradeCTA: jest.fn(),
}));

jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(cb =>
    cb({ query: jest.fn().mockResolvedValue({ rows: [] }) })
  ),
}));

describe("API /generate-pdf-report", () => {
  const baseReport = {
    client_name: "Spec Client",
    period_label: "This Week vs Last Week",
    period_dates: {
      current: "2025-10-01 to 2025-10-07",
      previous: "2025-09-24 to 2025-09-30",
    },
    high_level: [
      {
        label: "Spend",
        current: 1200,
        previous: 1000,
        pct_change: 20,
        confidence: "high",
      },
    ],
    aiInsights: {
      executive_summary: {
        what_happened: ["Spend increased week over week"],
        efficiency: "Efficiency remained strong.",
        interpretation: "Positive trend driven by higher conversion volume.",
      },
    },
    forecasting_data: {
      trend_projections: [
        {
          metric_name: "Leads",
          period: "7_day",
          method: "moving_average",
          projected_values: [20, 21, 22],
          confidence: 0.7,
          trend_direction: "increasing",
          growth_rate: 12,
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
    (canAccessFeature as jest.Mock).mockResolvedValue({ allowed: true });
    (getUpgradeCTA as jest.Mock).mockReturnValue({
      title: "Upgrade",
      description: "Upgrade to access this feature",
      targetTier: "pro",
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("returns base64 PDF when valid report is provided", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: { report: baseReport },
    });

    await handler(req, res);
    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(data.success).toBe(true);
    expect(typeof data.pdf).toBe("string");
    expect(data.pdf.length).toBeGreaterThan(1000);
    expect(data.filename).toMatch(/Spec_Client_Report_/);
    expect(validateOrgScopedRequest).toHaveBeenCalledWith(
      baseReport,
      expect.objectContaining(authContext)
    );
    expect(logAudit).toHaveBeenCalledTimes(1);
    const auditPayload = (logAudit as jest.Mock).mock.calls[0][0];
    expect(auditPayload.orgId).toBe(authContext.orgId);
    expect(auditPayload.userId).toBe(authContext.userId);
    expect(auditPayload.meta?.format).toBe("pdf");
  });

  it("rejects requests without report payload", async () => {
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
