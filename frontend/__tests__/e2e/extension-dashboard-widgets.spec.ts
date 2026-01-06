import { test, expect } from "@playwright/test";

const simplifiedData = {
  performanceSummary: {
    focusToday: "Focus today on improving ad spend efficiency.",
    traffic: {
      value: "12,340",
      change: "+4.2",
      changeType: "increase",
    },
    roiForecast: {
      value: "3.1x",
      period: "next 30 days",
    },
    costEfficiency: {
      status: "Good",
      details: "Cost per conversion is below the benchmark.",
    },
  },
  forecastBlock: {
    isReady: true,
    sevenDay: {
      trend: "up",
      metric: "Conversions",
      projection: "1,180",
    },
    thirtyDay: {
      trend: "up",
      metric: "Conversions",
      projection: "4,920",
    },
    explanation: "Based on recent performance and industry seasonality.",
  },
  recommendations: [
    {
      id: "rec-1",
      title: "Shift budget to high-ROAS campaigns",
      description: "Reallocate spend toward top-performing ad groups.",
      category: "Budget",
      impact: "High",
      action: {
        label: "View campaign",
        url: "/campaigns/123",
      },
    },
  ],
  weeklyTips: [
    {
      title: "Refresh top creatives",
      description: "Rotate in new ad variations to reduce fatigue.",
    },
  ],
  turboRecommendation: {
    id: "turbo-1",
    title: "Scale your best-performing campaign",
    reason: "Your Google Ads campaigns are outperforming peer benchmarks.",
    category: "Budget",
    estimatedImpact: "High",
    urgency: "medium",
    riskLevel: "low",
    action: { label: "View campaign", url: "/campaigns/123" },
  },
};

const selection = [
  "ad_performance_overview",
  "simplified_forecast",
  "simplified_recommendations",
  "advanced_metrics",
];

const stubDashboardBase = async (page: any) => {
  await page.route("/api/auth/**", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
    });
  });

  await page.route("/api/org/profile", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ planTier: "essentials" }),
    });
  });

  await page.route(/\/api\/org\/.*\/settings\/branding/, async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, data: { name: "FunnelLIFT AI" } }),
    });
  });

  await page.route("/api/dashboard/config", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        config: {
          mode: "essentials",
          selection,
          order: selection,
          layout: "stack",
        },
      }),
    });
  });

  await page.route("/api/dashboard/config/save", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.route("/api/dashboard/simplified-data", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: simplifiedData }),
    });
  });

  await page.route("/api/forecast/recommendations", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          platforms: [
            {
              name: "google_ads",
              score: 0.86,
              forecast: { conversions: 1240, roas: 3.4, spend: 28000 },
              confidence: 0.74,
              industry_delta: "Top 15%",
              reason: "Highest ROAS and conversion volume this month.",
              flags: ["validated"],
              action: "scale",
              forecastTrend: "increasing",
              trendMagnitude: 12,
            },
            {
              name: "meta_ads",
              score: 0.64,
              forecast: { conversions: 820, roas: 2.1, spend: 19000 },
              confidence: 0.58,
              industry_delta: "Average",
              reason: "Stable performance with moderate growth.",
              flags: ["industry_only"],
              action: "maintain",
              forecastTrend: "stable",
              trendMagnitude: 2,
            },
          ],
        },
      }),
    });
  });

  await page.route("/api/dashboard/goal-progress", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: {
          periodLabel: "Last 30 days",
          goals: [
            {
              goal: "leads",
              goalLabel: "Lead Generation",
              currentValue: 75,
              previousValue: 60,
              targetValue: 100,
              progressPercent: 75,
              changePercent: 25,
              trend: "improving",
              status: "on_track",
              statusMessage: "On track with steady lead growth.",
              milestones: [
                { id: "leads_25", label: "25%", threshold: 25, achieved: true },
                { id: "leads_50", label: "50%", threshold: 50, achieved: true },
                { id: "leads_75", label: "75%", threshold: 75, achieved: true },
                { id: "leads_100", label: "100%", threshold: 100, achieved: false },
              ],
              format: "number",
              unit: "leads",
            },
          ],
          summary: {
            totalGoals: 1,
            achieved: 0,
            onTrack: 1,
            atRisk: 0,
            offTrack: 0,
            overallStatus: "good",
            summary: "Making progress on your goals.",
          },
        },
      }),
    });
  });

  await page.route("/api/dashboard/smart-alerts", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: {
          alerts: [
            {
              id: "alert-1",
              category: "goal",
              severity: "warning",
              title: "Lead volume slowing",
              message: "Leads are 12% below target this week.",
              createdAt: new Date("2025-01-10").toISOString(),
              action: {
                type: "link",
                label: "View Goal Progress",
                href: "#goals",
              },
              context: {
                currentValue: 88,
                changePercent: -12,
                threshold: 100,
              },
            },
          ],
          summary: {
            total: 1,
            critical: 0,
            warnings: 1,
            opportunities: 0,
            overallStatus: "attention",
            headline: "1 alert needs your attention.",
          },
        },
      }),
    });
  });

  await page.route("/api/dashboard/cohort-benchmarks", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: {
          industry: "ecommerce",
          industryLabel: "Ecommerce",
          sampleSize: 1280,
          metrics: [
            {
              metric: "ctr",
              label: "Click-Through Rate",
              userValue: 2.5,
              industryMedian: 1.8,
              industryP25: 1.2,
              industryP75: 2.5,
              industryP90: 3.5,
              percentile: 75,
              deltaPercent: 38.9,
              trend: "above",
              format: "percent",
            },
            {
              metric: "cpc",
              label: "Cost Per Click",
              userValue: 0.5,
              industryMedian: 0.75,
              industryP25: 0.45,
              industryP75: 1.2,
              industryP90: 1.8,
              percentile: 80,
              deltaPercent: -33.3,
              trend: "above",
              format: "currency",
            },
            {
              metric: "roas",
              label: "Return on Ad Spend",
              userValue: 4.2,
              industryMedian: 3.2,
              industryP25: 1.8,
              industryP75: 5.0,
              industryP90: 8.0,
              percentile: 65,
              deltaPercent: 31.3,
              trend: "above",
              format: "ratio",
            },
            {
              metric: "cvr",
              label: "Conversion Rate",
              userValue: 3.1,
              industryMedian: 2.4,
              industryP25: 1.6,
              industryP75: 3.4,
              industryP90: 4.2,
              percentile: 70,
              deltaPercent: 29.2,
              trend: "above",
              format: "percent",
            },
            {
              metric: "cpl",
              label: "Cost Per Lead",
              userValue: 42,
              industryMedian: 55,
              industryP25: 38,
              industryP75: 72,
              industryP90: 90,
              percentile: 72,
              deltaPercent: -23.6,
              trend: "above",
              format: "currency",
            },
          ],
          overallPerformance: {
            score: 72,
            label: "Above Average",
          },
          strengths: ["Click-Through Rate is in the top 25%"],
          opportunities: ["Improve Cost Per Lead to reach top 10%"],
        },
      }),
    });
  });

  await page.route("/api/dashboard/geo-insights", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: {
          regions: [
            {
              geoCode: "CA",
              geoName: "California",
              spend: 25000,
              conversions: 450,
              roi: 28.5,
              trend: "up",
              economicContext: {
                overall: "strong",
                summary: "Strong consumer spending.",
              },
              economicSignals: [
                { type: "unemployment", value: 4.2, trend: "improving" },
              ],
            },
          ],
          summary: {
            regionsWithSignals: 1,
            totalRegions: 1,
            dominantTrend: "improving",
            keyInsight: "Strong performance in California",
          },
          topInsights: [
            {
              region: "California",
              type: "opportunity",
              headline: "California showing strong growth",
              detail: "Economic indicators support expansion.",
              confidence: 0.88,
            },
          ],
          _meta: {
            hasGeoData: true,
            hasExternalSignals: true,
            signalCount: 1,
          },
        },
      }),
    });
  });

  await page.route("/api/dashboard/predictive-insights", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: {
          summary: {
            headline: "Conversion momentum remains strong",
            supporting: "Seasonality signals favorable growth.",
          },
          trendDrivers: [
            {
              signal: "Search interest",
              impact: "positive",
              change: 12,
            },
          ],
          opportunities: [
            {
              headline: "Scale branded campaigns",
              detail: "Branded search interest is trending upward.",
              confidence: 0.79,
            },
          ],
        },
      }),
    });
  });

  await page.route(/\/api\/accuracy\/summary.*/, async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        metric: "leads",
        window: 8,
        count: 2,
        points: [
          { computedAt: "2025-01-01", smape: 12.4, coverage: 0.9 },
          { computedAt: "2025-01-08", smape: 10.1, coverage: 0.92 },
        ],
        badge: "good",
        averageSmape: 11.2,
        averageCoverage: 0.91,
      }),
    });
  });

  await page.route("/api/attribution", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        result: {
          totalConversions: 1280,
          totalRevenue: 84250,
          platforms: [
            {
              platform: "google_ads",
              attributedConversions: 520,
              attributionShare: 0.41,
              spend: 24000,
              cpa: 46.15,
              confidence: 0.82,
            },
            {
              platform: "meta_ads",
              attributedConversions: 380,
              attributionShare: 0.3,
              spend: 18000,
              cpa: 47.37,
              confidence: 0.78,
            },
          ],
          methodology: "proportional_spend",
          warnings: [],
        },
      }),
    });
  });
};

const seedWidgetStorage = async (page: any) => {
  await page.addInitScript(
    ({ widgets }) => {
      window.localStorage.setItem(
        "benchbot.simplified.widgets",
        JSON.stringify(widgets)
      );
      window.localStorage.setItem(
        "benchbot.simplified.layout",
        JSON.stringify(widgets)
      );
    },
    { widgets: selection }
  );
};

test.describe("Extension dashboard widgets", () => {
  test("renders dashboard widgets with sample data", async ({ page }) => {
    await stubDashboardBase(page);
    await seedWidgetStorage(page);

    await page.goto("/dashboard");

    await expect(page.getByText("Performance at a glance")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Forecast" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Recommendations" }).first()
    ).toBeVisible();
    await expect(page.getByText("Smart Alerts")).toBeVisible();
    await expect(page.getByText("Goal Progress")).toBeVisible();
    await expect(page.getByText("Industry Benchmark")).toBeVisible();
    await expect(page.getByText("Geo Insights")).toBeVisible();
    await expect(page.getByText("Predictive Insights")).toBeVisible();
    await expect(page.getByText("Platform Recommendations")).toBeVisible();
    await expect(page.getByText("Platform Attribution")).toBeVisible();

    await expect(page.locator("text=/NaN|Infinity/")).toHaveCount(0);
    await expect(page.locator("text=/e\\+\\d{2,}/")).toHaveCount(0);
  });

  test("supports widget interactions", async ({ page }) => {
    await stubDashboardBase(page);
    await seedWidgetStorage(page);

    await page.goto("/dashboard");

    const whyButton = page.getByRole("button", { name: "Why?" }).first();
    await expect(whyButton).toBeVisible();
    await whyButton.click();
    await expect(page.getByText("Score:")).toBeVisible();

    const showMoreButton = page.getByRole("button", {
      name: /Show \d+ more metrics/,
    });
    await showMoreButton.click();
    await expect(
      page.getByRole("button", { name: "Show fewer metrics" })
    ).toBeVisible();
  });
});
