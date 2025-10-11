import { toCsvArtifacts, toCsv, toZip } from "../../lib/csv-export";
import { ClientReportV2 } from "../../lib/report-dto";

describe("csv-export helpers", () => {
  const sampleReport: ClientReportV2 = {
    report_id: "rpt_1728662400_XYZ",
    client_name: "Acme Inc.",
    client_slug: "acme-inc",
    created_at: "2025-10-11T15:00:00Z",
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
      {
        label: "CTR",
        current: 0.0284,
        previous: 0.0286,
        pct_change: -0.7,
        trend_direction: "flat",
        confidence: "medium",
        confidence_score: 70,
        confidence_volume_factor: 0.8,
        confidence_stability_factor: 0.66,
        confidence_recency_factor: 0.55,
        confidence_anomaly_penalty: 0.05,
      },
    ],
    recommendations: [
      {
        horizon: "immediate",
        title: "Increase budget +10% on Campaign A",
        actions: [
          "Raise daily cap by $150",
          "Maintain current bids",
          "Monitor CPL daily",
        ],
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
      CTR: {
        score: 70,
        band: "medium",
        factors: ["Moderate variability"],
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
            sMAPE: 0.12,
            mae: 1.5,
            coverage: 0.82,
          },
          diagnostics: {
            residualStd: 1.2,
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

  it("builds all CSV artifacts with expected headers", () => {
    const artifacts = toCsvArtifacts(sampleReport);
    const artifactNames = artifacts.map(artifact => artifact.name);
    expect(artifactNames).toEqual([
      "report_meta.csv",
      "kpis.csv",
      "forecasts.csv",
      "recommendations.csv",
      "quality_and_methodology.csv",
    ]);

    const meta = artifacts[0];
    expect(meta.rows[0]).toEqual([
      "report_id",
      "client_name",
      "client_slug",
      "created_at",
      "timezone",
      "period_label",
      "week_start",
      "week_end",
      "has_forecasts",
      "notes_present",
    ]);
    expect(meta.rows[1][0]).toBe("rpt_1728662400_XYZ");
    expect(meta.rows[1][8]).toBe("true");

    const kpis = artifacts[1];
    expect(kpis.rows[1][1]).toBe("Spend");
    expect(kpis.rows[1][4]).toBeCloseTo(0.121, 3);

    const forecasts = artifacts[2];
    expect(forecasts.rows[0][0]).toBe("report_id");
    expect(forecasts.rows[1][1]).toBe("leads");
    expect(forecasts.rows[1][4]).toBe(18);
    expect(forecasts.rows[1][5]).toBe(20);
    expect(forecasts.rows[1][6]).toBe(22);
    expect(forecasts.rows[1][7]).toBeCloseTo(0.12, 4);
    expect(forecasts.rows[1][9]).toBeCloseTo(0.82, 3);
    expect(forecasts.rows[1][10]).toBe(true);
    expect(forecasts.rows[1][11]).toBe(false);

    const recommendations = artifacts[3];
    expect(recommendations.rows[1][2]).toContain("Increase budget");

    const quality = artifacts[4];
    expect(quality.rows.length).toBeGreaterThan(1);
  });

  it("serializes rows to CSV text", () => {
    const csv = toCsv([
      ["metric", "value"],
      ["Spend", 1200.5],
      ["Notes", 'Quoted "value"'],
    ]);
    expect(csv).toContain('Notes,"Quoted ""value"""');
    expect(csv.endsWith("\n")).toBe(true);
  });

  it("creates a zip buffer containing all artifacts", async () => {
    const artifacts = toCsvArtifacts(sampleReport);
    const zipBuffer = await toZip(artifacts);
    expect(Buffer.isBuffer(zipBuffer)).toBe(true);
    expect(zipBuffer.length).toBeGreaterThan(0);
  });
});
