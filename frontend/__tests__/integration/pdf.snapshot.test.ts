import path from "path";
import { createMocks } from "node-mocks-http";
import handler from "@/pages/api/generate-pdf-report";
import { getAuth } from "@clerk/nextjs/server";
import { assertPdfSnapshot } from "../../test/utils/pdfSnapshot";

jest.mock("@clerk/nextjs/server");

// Mock auth system
jest.mock("../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(async () => ({
    userId: "user_test_123",
    orgId: "org_test_456",
    role: "ADMIN",
  })),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("../../lib/server/authz", () => ({
  requireAccess: jest.fn(async () => undefined),
  logAudit: jest.fn(async () => undefined),
}));

const FIXTURES_DIR = path.join(process.cwd(), "__tests__", "fixtures", "pdf");

describe("PDF snapshot regression", () => {
  const baseReport = {
    client_name: "Snapshot Client",
    period_label: "Week 32, 2025",
    period_dates: {
      current: "2025-08-04 to 2025-08-10",
      previous: "2025-07-28 to 2025-08-03",
    },
    aiInsights: {
      executive_summary: {
        what_happened: [
          "Spend increased sharply week over week while leads remained steady.",
          "Creative CTR improved due to refreshed copy.",
        ],
        efficiency: "Efficiency remained within target range.",
        interpretation: "Maintain current budget allocation to sustain trend.",
      },
      channel_callouts: [
        {
          channel: "Google Ads",
          summary: "Smart campaigns drove 62% of net-new leads.",
          recommendation: "Shift 5% from branded search to performance max.",
        },
      ],
    },
    high_level: [
      {
        label: "Spend",
        current: 2450,
        previous: 1980,
        pct_change: 0.2374,
      },
      {
        label: "Leads",
        current: 118,
        previous: 116,
        pct_change: 0.0172,
      },
      {
        label: "CPL",
        current: 20.76,
        previous: 17.07,
        pct_change: 0.217,
      },
    ],
    forecasting_data: {
      trend_projections: [
        {
          metric_name: "Leads",
          period: "next_14_days",
          method: "holt_winters",
          projected_values: [120, 121, 124, 127, 129, 131, 133],
          confidence: 0.73,
          trend_direction: "increasing",
          growth_rate: 0.042,
          backtest: {
            residualStd: 3.4,
            mae: 2.1,
            sMAPE: 0.11,
            coverage: 0.82,
          },
        },
      ],
      industry_benchmarks: [
        {
          metric_name: "CPL",
          industry: "SaaS",
          percentile: 50,
          value: 21.5,
          change_vs_last_period: -0.03,
        },
      ],
      forecast_insights: [
        {
          type: "opportunity",
          title: "Discovery campaigns trending up",
          description: "Discovery CTR climbed 14% vs. last week.",
          metrics_involved: ["Leads", "Spend"],
          confidence: 0.68,
          recommended_actions: ["Increase discovery budget share by 5%"],
          time_horizon: "short_term",
        },
      ],
      danger_zones: ["Upsell audience fatigue; rotate creative weekly."],
      growth_opportunities: ["Pilot geo-targeted smart bidding in top 5 DMAs."],
      overall_trend: "positive",
    },
    recommendations: [
      {
        horizon: "Immediate",
        title: "Shift 5% of spend into Performance Max",
        actions: [
          "Reduce branded search daily caps by $150",
          "Enable automated creative suggestions for Performance Max",
        ],
        success_metric: "Hold CPL < $24 (7-day)",
        confidence: 0.72,
      },
      {
        horizon: "2 weeks",
        title: "Refresh remarketing creative",
        actions: [
          "Launch new creative set featuring AI messaging",
          "Use 3 audience variations to test copy resonance",
        ],
        confidence: 0.64,
      },
    ],
    reliability: {
      warnings: [
        {
          metric: "Spend",
          reason: "Spike detected outside 2σ range; verify promotions.",
        },
      ],
      data_sources: [
        {
          source: "Google Ads",
          status: "complete",
          coverage: 0.99,
          quality_note: "Conversion tracking verified 3 hours ago.",
        },
      ],
    },
    externals: {
      competitive_intel: [
        {
          competitor: "Contoso",
          trend: "New AI messaging in paid social",
          implication: "Evaluate AI-themed split test copy.",
        },
      ],
      macro_trends: [
        {
          region: "US",
          search_term: "lead automation",
          delta: 0.18,
        },
      ],
    },
    methodology: [
      {
        title: "Spend",
        description: "Aggregated across Google Ads + Meta Ads (USD).",
      },
      {
        title: "Leads",
        description: "Form fills tagged with `lead=true` event.",
      },
    ],
    analyst_notes:
      "Creative iteration is paying off; recommend doubling down on AI themes.",
  };

  let randomSpy: jest.SpyInstance<number, []>;

  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(new Date("2025-08-11T00:00:00Z"));
    const sequence = [
      0.123456789, 0.234567891, 0.345678912, 0.456789123, 0.567891234,
    ];
    let index = 0;
    randomSpy = jest.spyOn(Math, "random").mockImplementation(() => {
      const value = sequence[index % sequence.length] ?? 0;
      index += 1;
      return value;
    });
  });

  afterAll(() => {
    randomSpy?.mockRestore();
    jest.useRealTimers();
  });

  it("matches the stored PDF snapshot", async () => {
    (getAuth as jest.Mock).mockReturnValue({
      userId: "user_123",
      orgId: "org_test_456",
    });
    const { req, res } = createMocks({
      method: "POST",
      body: { report: baseReport },
    });

    await handler(req, res);

    if (res._getStatusCode() !== 200) {
      const errorCalls = (console.error as jest.Mock).mock.calls;
      const lastError = errorCalls.at(-1);
      const detail = lastError ? lastError.map(String).join(" ") : "unknown";
      const data = res._getData();
      throw new Error(
        `PDF snapshot baseline error: ${String(data)} • detail: ${detail}`
      );
    }

    const payload = res._getJSONData();
    const pdfBuffer = Buffer.from(payload.pdf, "base64");

    assertPdfSnapshot(pdfBuffer, "report-basic", {
      fixturesDir: FIXTURES_DIR,
      update: Boolean(process.env.UPDATE_PDF_SNAPSHOT),
    });

    expect(payload.filename).toBe("Snapshot_Client_Report_2025-08-11.pdf");
  });
});
