import { test, expect } from "@playwright/test";

const simplifiedData = {
  performanceSummary: {
    focusToday: "Focus today on improving ad spend efficiency.",
    traffic: {
      value: "12,340",
      change: "+4%",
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
};

const stubAuth = async (page: any) => {
  await page.route("/api/auth/**", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
    });
  });
};

const stubDashboardBase = async (page: any, selection: string[]) => {
  await page.route("/api/org/profile", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ planTier: "essentials" }),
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

  await page.route(/\/api\/dashboard\/predictive-insights.*/, async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        data: {
          recommendations: [
            {
              type: "opportunity",
              horizon: "30d",
              signal: "Search demand rising for core keywords",
              prediction: "Expect higher conversion volume in the next month.",
              suggestedAction: "Increase budgets on top-performing search ads.",
              confidence: 0.78,
              metadata: {
                sources: ["Google Trends"],
                signalStrength: "moderate",
                expiresAt: "2025-12-31",
              },
            },
          ],
          summary: {
            outlook: "Positive",
            opportunityCount: 1,
            riskCount: 0,
            preparationCount: 0,
            topHorizon: "30d",
          },
          seasonal: {
            currentPatterns: [],
            nextMajorEvent: null,
          },
          _meta: {
            hasExternalSignals: true,
            hasForecasts: true,
            externalSignalCount: 1,
            forecastCount: 1,
          },
        },
      }),
    });
  });
};

const seedWidgetStorage = async (page: any, selection: string[]) => {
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

test.describe("Dashboard data sources (mocked)", () => {
  test("shows dashboard widgets after CSV upload", async ({ page }) => {
    await stubAuth(page);
    const selection = [
      "ad_performance_overview",
      "simplified_forecast",
      "simplified_recommendations",
    ];
    await stubDashboardBase(page, selection);
    await seedWidgetStorage(page, selection);

    await page.route("/api/uploads/csv", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          uploadId: "upload_123",
          rowsStaged: 168,
        }),
      });
    });

    await page.goto("/dashboard");
    await expect(page.getByText("Your Dashboard")).toBeVisible();

    const uploadButton = page.getByRole("button", { name: "Upload CSV" }).first();
    await uploadButton.click();

    const csvContent = `Date,Spend,Impressions,Clicks,Leads,Conversions\n2023-01-01,1000,50000,1250,60,12\n2023-01-02,1100,52000,1350,65,13\n2023-01-03,950,48000,1200,58,11\n2023-01-04,1050,51000,1275,62,12\n2023-01-05,1200,55000,1400,68,14\n2023-01-06,1150,53000,1325,64,13\n2023-01-07,1050,50000,1250,60,12\n2023-01-08,1100,52000,1450,70,15\n2023-01-09,1250,56000,1580,75,16\n2023-01-10,1150,54000,1520,72,15\n2023-01-11,1200,55000,1540,74,16\n2023-01-12,1300,58000,1620,78,17\n2023-01-13,1100,52000,1460,70,15\n2023-01-14,1150,53000,1500,72,16`;

    await page.waitForSelector('input[type="file"]', { state: "attached" });
    await page.setInputFiles('input[type="file"]', {
      name: "test-data.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await expect(page.getByText("Your Dashboard")).toBeVisible();
    await expect(page.getByText("Performance at a glance")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Forecast" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Recommendations" }).first()
    ).toBeVisible();
    await expect(
      page.getByText("Focus today on improving ad spend efficiency.")
    ).toBeVisible();
  });

  test("renders connected-data widgets and integrations modal status", async ({
    page,
  }) => {
    await stubAuth(page);
    const selection = [
      "ad_performance_overview",
      "simplified_forecast",
      "simplified_recommendations",
      "geo-insights",
      "predictive-insights",
    ];
    await stubDashboardBase(page, selection);
    await seedWidgetStorage(page, selection);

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
                  summary: "Strong consumer spending",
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
                detail: "Economic indicators support expansion",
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

    await page.route("/api/integrations/providers", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          grouped: [
            {
              category: "advertising",
              label: "Advertising",
              providers: [
                {
                  id: "google_ads",
                  name: "Google Ads",
                  category: "advertising",
                  icon: "🔍",
                  description: "Import spend and conversions",
                  oauthPath: "google-ads",
                  dataSourceType: "google_ads",
                  isConnected: true,
                  status: "active",
                  lastSyncAt: "2025-01-05T12:00:00Z",
                },
              ],
            },
          ],
          summary: { total: 4, connected: 1, errors: 0 },
        }),
      });
    });

    await page.goto("/dashboard");
    await expect(page.getByText("Your Dashboard")).toBeVisible();

    await expect(page.getByTestId("geo-insights-card").first()).toBeVisible();
    await expect(
      page.getByTestId("predictive-insights-card").first()
    ).toBeVisible();

    await page.getByRole("button", { name: "Connect Data" }).click();

    await expect(page.getByText("Connect Data Sources")).toBeVisible();
    await expect(page.getByText("1 of 4 connected")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Google Ads" }).first()
    ).toBeVisible();
    await expect(page.getByText("Active").first()).toBeVisible();
  });
});
