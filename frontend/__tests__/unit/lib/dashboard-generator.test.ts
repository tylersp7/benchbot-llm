import { buildDashboardConfig } from "@/lib/server/dashboard-generator";

describe("dashboard-generator", () => {
  it("adds widgets based on connected data sources", () => {
    const config = buildDashboardConfig({
      goals: ["revenue"],
      dataSources: ["google_ads", "ga4", "shopify", "hubspot", "mailchimp"],
      hasForecastData: true,
    });

    const widgetIds = config.widgets.map(w => w.id);
    expect(widgetIds).toEqual(
      expect.arrayContaining([
        "w_revenue_trend",
        "w_revenue_forecast",
        "w_channel_revenue",
        "w_aov",
        "w_forecast",
        "w_top_channels",
        "w_recommendations",
      ])
    );
  });

  it("caps widgets in essentials mode and uses goal-based widgets", () => {
    const config = buildDashboardConfig({
      goals: ["leads"],
      experienceLevel: "beginner",
      dataSources: [],
    });

    expect(config.mode).toBe("essentials");
    expect(config.widgets.length).toBeLessThanOrEqual(7);
    const widgetIds = config.widgets.map(w => w.id);
    // Leads goal prioritizes lead-focused widgets over defaults
    expect(widgetIds).toEqual(
      expect.arrayContaining(["w_leads", "w_top_channels"])
    );
    expect(widgetIds).toContain("w_forecast");
  });

  it("hides widgets without coverage when normalized metrics are missing", () => {
    const config = buildDashboardConfig({
      goals: ["revenue"],
      dataSources: ["google_ads", "ga4", "shopify"],
      normalizedCoverage: {
        channels: ["google_ads"],
        metrics: ["spend", "impressions", "clicks"],
      },
    });

    const widgetIds = config.widgets.map(w => w.id);
    expect(widgetIds).not.toContain("w_roas");
    expect(widgetIds).not.toContain("w_web_traffic");
    expect(widgetIds).not.toContain("w_revenue_trend");
  });

  it("skips the forecast widget when quality warnings block it", () => {
    const config = buildDashboardConfig({
      goals: ["revenue"],
      dataSources: ["google_ads"],
      hasForecastData: true,
      qualityWarnings: ["missing_date"],
    });

    const widgetIds = config.widgets.map(w => w.id);
    expect(widgetIds).not.toContain("w_forecast");
  });
});
