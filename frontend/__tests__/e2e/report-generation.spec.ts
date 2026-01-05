import { test, expect } from "@playwright/test";

/**
 * E2E Tests: Report Generation
 *
 * Tests the complete report generation workflow including:
 * - Metric calculations and display
 * - Forecasting insights
 * - Data quality warnings
 * - Growth opportunities
 * - Industry benchmarking
 */

test.describe("Report Generation", () => {
  test("Generated report displays all key metrics", async ({ page }) => {
    await page.goto("/");

    // Mock comprehensive report response
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_metrics_test",
            clientName: "Metrics Co",
            periodStart: "2025-01-01",
            periodEnd: "2025-01-31",
            metrics: {
              spend: 10000,
              impressions: 500000,
              clicks: 25000,
              leads: 1000,
              conversions: 250,
              ctr: 5.0,
              cvr: 25.0,
              cpl: 10.0,
              cpa: 40.0,
              cpc: 0.4,
              cpm: 20.0,
            },
            deltas: {
              spend: { value: 15, direction: "up" },
              clicks: { value: 10, direction: "up" },
              leads: { value: -5, direction: "down" },
            },
          },
        }),
      });
    });

    // Upload CSV
    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Test,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "metrics-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    // Wait for report to load
    await expect(
      page.locator('[data-testid="report-results"], .report-container')
    ).toBeVisible({
      timeout: 30000,
    });

    // Verify primary metrics are displayed
    await expect(page.getByText(/Spend.*10,000|10000/i)).toBeVisible();
    await expect(page.getByText(/Impressions.*500,000|500000/i)).toBeVisible();
    await expect(page.getByText(/Clicks.*25,000|25000/i)).toBeVisible();
    await expect(page.getByText(/Leads.*1,000|1000/i)).toBeVisible();
    await expect(page.getByText(/Conversions.*250/i)).toBeVisible();

    // Verify efficiency metrics
    await expect(page.getByText(/CTR.*5\.0%|CTR.*5/i)).toBeVisible();
    await expect(page.getByText(/CVR.*25%|CVR.*25/i)).toBeVisible();
    await expect(page.getByText(/CPL.*\$10|\$10/i)).toBeVisible();

    // Verify deltas/changes are shown
    await expect(page.getByText(/\+15%|\+10%|↑/)).toBeVisible();
    await expect(page.getByText(/-5%|↓/)).toBeVisible();
  });

  test("Report shows forecasting insights", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_forecast_test",
            clientName: "Forecast Co",
            forecasting: {
              predictions: [
                {
                  metric: "leads",
                  current: 1000,
                  predicted: 1200,
                  confidence: 0.85,
                  trend: "increasing",
                },
                {
                  metric: "conversions",
                  current: 250,
                  predicted: 280,
                  confidence: 0.78,
                  trend: "stable",
                },
              ],
              accuracy: {
                mape: 12.5,
                coverage: 0.92,
              },
            },
          },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Forecast,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "forecast-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    // Wait for results
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Verify forecasting section exists
    await expect(
      page.locator('[data-testid="forecasting-insights"], .forecasting')
    ).toBeVisible();

    // Verify predictions are shown
    await expect(
      page.getByText(/Leads.*1,?200|predicted.*1200/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Conversions.*280|predicted.*280/i)
    ).toBeVisible();

    // Verify confidence scores
    await expect(page.getByText(/85%|confidence.*85/i)).toBeVisible();
    await expect(page.getByText(/78%|confidence.*78/i)).toBeVisible();
  });

  test("Report displays data quality warnings", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_warnings_test",
            clientName: "Warnings Co",
            dataWarnings: [
              {
                severity: "warn",
                metric: "CVR",
                reason: "Low sample size (<7 days)",
                impact: "Confidence capped at 60%",
              },
              {
                severity: "info",
                metric: "Spend",
                reason: "High outliers detected",
                impact: "Values winsorized to 95th percentile",
              },
            ],
            qualityFlags: [
              {
                flag: "low_sample",
                metrics: ["CVR", "CPA"],
                message: "Limited data available",
              },
            ],
          },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Warnings,100,5000,250,1,0`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "warnings-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    // Wait for results
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Verify warnings are displayed
    await expect(page.getByText(/Low sample size|Limited data/i)).toBeVisible();
    await expect(page.getByText(/High outliers|winsorized/i)).toBeVisible();

    // Verify warning severity indicators
    await expect(
      page.locator('.warning, [data-severity="warn"], .text-amber-600')
    ).toBeVisible();
    await expect(
      page.locator('.info, [data-severity="info"], .text-blue-600')
    ).toBeVisible();
  });

  test("Report displays different data quality warnings", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_warnings_variety_test",
            clientName: "Warnings Variety Co",
            dataWarnings: [
              {
                severity: "block",
                metric: "Conversions",
                reason: "Tracking issue detected",
                impact: "Conversions may be underreported",
              },
              {
                severity: "warn",
                metric: "CTR",
                reason: "High fluctuation in click-through rate",
                impact: "CTR may not be reliable",
              },
              {
                severity: "info",
                metric: "Impressions",
                reason: "Data source changed mid-period",
                impact: "Impressions data may not be comparable",
              },
            ],
          },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Warnings,100,5000,250,1,0`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "warnings-variety-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    // Wait for results
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Verify warnings are displayed
    await expect(page.getByText(/Tracking issue detected/i)).toBeVisible();
    await expect(
      page.getByText(/High fluctuation in click-through rate/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Data source changed mid-period/i)
    ).toBeVisible();

    // Verify warning severity indicators
    await expect(
      page.locator('[data-severity="block"], .text-red-600')
    ).toBeVisible();
    await expect(
      page.locator('[data-severity="warn"], .text-amber-600')
    ).toBeVisible();
    await expect(
      page.locator('[data-severity="info"], .text-blue-600')
    ).toBeVisible();
  });

  test("Report shows growth opportunities", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_opportunities_test",
            clientName: "Growth Co",
            growthOpportunities: [
              {
                area: "CTR Optimization",
                current: 3.5,
                benchmark: 5.0,
                potential: "43% improvement",
                recommendation: "Improve ad copy and targeting",
              },
              {
                area: "Conversion Rate",
                current: 15.0,
                benchmark: 25.0,
                potential: "67% improvement",
                recommendation: "Optimize landing pages",
              },
            ],
          },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Growth,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "growth-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Verify growth opportunities section
    await expect(
      page.locator('[data-testid="growth-opportunities"], .opportunities')
    ).toBeVisible();

    // Verify recommendations
    await expect(page.getByText(/CTR Optimization/i)).toBeVisible();
    await expect(page.getByText(/43% improvement/i)).toBeVisible();
    await expect(page.getByText(/Improve ad copy/i)).toBeVisible();
  });

  test("Report handles zero-lead scenarios gracefully", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_zero_leads",
            clientName: "Zero Leads Co",
            metrics: {
              spend: 1000,
              impressions: 50000,
              clicks: 2500,
              leads: 0,
              conversions: 0,
            },
            zeroLeadGuidance: {
              category: "Search",
              severity: "critical",
              recommendations: [
                "Check keyword relevance and match types",
                "Review ad quality score",
                "Verify tracking implementation",
              ],
            },
          },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Zero,100,5000,250,0,0`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "zero-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Verify zero-lead guidance is shown
    await expect(
      page.locator('[data-testid="zero-lead-guidance"], .zero-lead-banner')
    ).toBeVisible();

    // Verify recommendations
    await expect(
      page.getByText(/keyword relevance|tracking implementation/i)
    ).toBeVisible();

    // Verify severity indicator
    await expect(
      page.locator('[data-severity="critical"], .text-red-600')
    ).toBeVisible();
  });

  test("Report shows industry benchmarks", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_benchmark_test",
            clientName: "Benchmark Co",
            metrics: {
              ctr: 4.5,
              cvr: 20.0,
              cpl: 15.0,
            },
            benchmarks: {
              ctr: { value: 4.5, industry: 5.0, percentile: 45 },
              cvr: { value: 20.0, industry: 25.0, percentile: 60 },
              cpl: { value: 15.0, industry: 12.0, percentile: 75 },
            },
          },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Benchmark,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "benchmark-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Verify benchmark comparisons
    await expect(page.getByText(/Industry.*5\.0|benchmark.*5/i)).toBeVisible();
    await expect(page.getByText(/percentile.*45|45th/i)).toBeVisible();
  });
});
