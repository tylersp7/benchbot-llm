import { adaptReportToV2, formatMetricValue } from "../../lib/report-dto";

describe("report-dto adaptReportToV2", () => {
  const baseReport = {
    client_name: "Acme Corp",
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
        confidence_score: 88,
        confidence_factors: ["Consistent volume"],
      },
    ],
    confidence_summary: {
      average_score: 80,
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
      forecast_insights: [
        {
          type: "opportunity",
          title: "Growth Opportunity",
          description: "Potential to increase leads with budget expansion",
          metrics_involved: ["Leads"],
          confidence: 0.8,
          recommended_actions: ["Increase spend by 10%"],
          time_horizon: "short_term",
        },
      ],
      danger_zones: [],
      growth_opportunities: [],
      overall_trend: "positive",
    },
  };

  it("adapts raw report into ClientReportV2 structure", () => {
    const adapted = adaptReportToV2(baseReport);

    expect(adapted.client_name).toBe("Acme Corp");
    expect(adapted.period_label).toBe("This Week vs Last Week");
    expect(Array.isArray(adapted.high_level)).toBe(true);
    expect(Object.keys(adapted.confidence)).toContain("Spend");

    const spendConfidence = adapted.confidence["Spend"];
    expect(spendConfidence.score).toBeGreaterThan(0);
    expect(spendConfidence.factors).toContain("Consistent volume");

    expect(adapted.forecasts?.length).toBe(1);
    const forecast = adapted.forecasts?.[0];
    expect(forecast?.metric).toBe("Leads");
    expect(forecast?.blocks.length).toBeGreaterThan(0);

    const tableBlock = forecast?.blocks.find(block => block.table);
    expect(tableBlock?.table?.rows.length).toBeGreaterThan(0);
  });

  it("falls back gracefully when optional fields are missing", () => {
    const adapted = adaptReportToV2({ client_name: "Fallback Client", high_level: [] });
    expect(adapted.client_name).toBe("Fallback Client");
    expect(adapted.high_level).toEqual([]);
    expect(adapted.forecasts).toBeUndefined();
  });
});

describe("formatMetricValue", () => {
  it.each([
    ["Spend", 1200.5, "$1,200.50"],
    ["CPL", 45, "$45.00"],
    ["CTR", 0.054, "5.40%"],
    ["CVR", 0.1234, "12.34%"],
    ["Leads", 1500, "1,500"],
  ])("formats %s correctly", (label, value, expected) => {
    expect(formatMetricValue(label, value)).toBe(expected);
  });

  it("returns N/A for nullish values", () => {
    expect(formatMetricValue("Spend", undefined)).toBe("N/A");
    expect(formatMetricValue("CTR", null)).toBe("N/A");
  });
});
