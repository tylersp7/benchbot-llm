import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/generate-pdf-report";
import { getAuth } from "@clerk/nextjs/server";

jest.mock("@clerk/nextjs/server");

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

  it("returns base64 PDF when valid report is provided", async () => {
    (getAuth as jest.Mock).mockReturnValue({ userId: "user_123" });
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
  });

  it("rejects requests without report payload", async () => {
    (getAuth as jest.Mock).mockReturnValue({ userId: "user_123" });
    const { req, res } = createMocks({
      method: "POST",
      body: {},
    });

    await handler(req, res);
    expect(res._getStatusCode()).toBe(400);
  });

  it("rejects requests without authentication", async () => {
    (getAuth as jest.Mock).mockReturnValue({ userId: null });
    const { req, res } = createMocks({
      method: "POST",
      body: { report: baseReport },
    });

    await handler(req, res);
    expect(res._getStatusCode()).toBe(401);
  });
});