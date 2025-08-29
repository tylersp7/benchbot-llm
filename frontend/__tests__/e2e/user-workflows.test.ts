/**
 * End-to-End User Workflow Tests
 *
 * Tests complete user journeys from file upload through report generation
 * and forecasting analysis. Uses Playwright for browser automation.
 */

import { test, expect, Page, BrowserContext } from "@playwright/test";
import path from "path";

// Test configuration
test.describe.configure({ mode: "serial" });

test.describe("BenchBot User Workflows", () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({
      // Simulate a realistic user environment
      viewport: { width: 1280, height: 720 },
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    });
    page = await context.newPage();

    // Intercept API calls for consistent testing
    await page.route("/api/generate-report", async route => {
      const request = route.request();
      const method = request.method();

      if (method === "POST") {
        // Mock successful report generation
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            report: {
              client_name: "Test Client E2E",
              period_label: "This Week vs Prior Week",
              period_dates: {
                current: "2023-01-08 to 2023-01-14",
                previous: "2023-01-01 to 2023-01-07",
              },
              timezone: "UTC",
              data_freshness: "Last updated: 2023-01-15 10:30:00 UTC",
              high_level: [
                {
                  label: "Spend",
                  current: 7500,
                  previous: 7000,
                  pct_change: 7.1,
                  definition: "Total advertising spend",
                  confidence: "high",
                  trend_direction: "up",
                },
                {
                  label: "CTR",
                  current: 0.028,
                  previous: 0.025,
                  pct_change: 12.0,
                  definition: "Click-Through Rate (Clicks ÷ Impressions)",
                  confidence: "high",
                  trend_direction: "up",
                },
                {
                  label: "CVR",
                  current: 0.15,
                  previous: 0.14,
                  pct_change: 7.1,
                  definition: "Conversion Rate (Conversions ÷ Clicks)",
                  confidence: "medium",
                  trend_direction: "up",
                },
                {
                  label: "CPL",
                  current: 125.5,
                  previous: 135.25,
                  pct_change: -7.2,
                  definition: "Cost Per Lead (Spend ÷ Leads)",
                  confidence: "high",
                  trend_direction: "down",
                },
              ],
              interpretation:
                "**What happened**\n- Spend increased by 7.1% with strong performance improvements\n- CTR jumped 12% indicating better ad relevance\n- Cost per lead decreased by 7.2% showing improved efficiency\n\n**Efficiency**\nCampaign efficiency improved across key metrics with controlled spend increase.\n\n**Interpretation**\nSolid week with positive momentum - spend increase translated to proportional improvements in lead generation.",
              spend_change_analysis: [
                {
                  reason: "Budget increase or improved auction performance",
                  likelihood: "likely",
                  details:
                    "Spend increased by 7.1% with corresponding metric improvements",
                },
              ],
              data_warnings: [
                {
                  type: "low_sample",
                  severity: "medium",
                  message: "CVR confidence is medium due to sample size",
                  affected_metrics: ["CVR"],
                },
              ],
              analyst_notes: null,
              forecasting_data: {
                trend_projections: [
                  {
                    metric_name: "CTR",
                    period: "7_day",
                    method: "linear_regression",
                    projected_values: [
                      0.029, 0.03, 0.031, 0.032, 0.033, 0.034, 0.035,
                    ],
                    confidence: 0.85,
                    trend_direction: "increasing",
                    growth_rate: 15.2,
                  },
                  {
                    metric_name: "CPL",
                    period: "7_day",
                    method: "moving_average",
                    projected_values: [
                      120.25, 118.75, 117.5, 116.25, 115.0, 114.5, 114.0,
                    ],
                    confidence: 0.78,
                    trend_direction: "decreasing",
                    growth_rate: -8.5,
                  },
                ],
                industry_benchmarks: [
                  {
                    metric_name: "CTR",
                    industry: "b2b_saas",
                    current_value: 0.028,
                    percentile: 72,
                    benchmark_data: {
                      p25: 0.012,
                      p50: 0.018,
                      p75: 0.025,
                      p90: 0.035,
                    },
                    performance_assessment: "good",
                    recommendations: [
                      "Maintain current targeting strategy",
                      "Test scaling successful ad sets",
                    ],
                  },
                ],
                forecast_insights: [
                  {
                    type: "opportunity",
                    title: "Strong CTR Growth Trajectory",
                    description:
                      "CTR showing consistent upward trend with high confidence",
                    metrics_involved: ["CTR"],
                    confidence: 0.85,
                    recommended_actions: [
                      "Scale successful campaigns gradually",
                      "Document winning creative elements",
                      "Test similar audiences",
                    ],
                    time_horizon: "immediate",
                  },
                ],
                danger_zones: [],
                growth_opportunities: [
                  "CTR showing strong 15.2% growth potential over next 7 days",
                  "CPL optimization continuing with 8.5% projected improvement",
                ],
                overall_trend: "positive",
              },
            },
            rawData: [
              {
                Date: "2023-01-01",
                Spend: 1000,
                Impressions: 50000,
                Clicks: 1250,
                Leads: 60,
                Conversions: 12,
              },
              {
                Date: "2023-01-02",
                Spend: 1100,
                Impressions: 52000,
                Clicks: 1350,
                Leads: 65,
                Conversions: 13,
              },
              {
                Date: "2023-01-03",
                Spend: 950,
                Impressions: 48000,
                Clicks: 1200,
                Leads: 58,
                Conversions: 11,
              },
              {
                Date: "2023-01-04",
                Spend: 1050,
                Impressions: 51000,
                Clicks: 1275,
                Leads: 62,
                Conversions: 12,
              },
              {
                Date: "2023-01-05",
                Spend: 1200,
                Impressions: 55000,
                Clicks: 1400,
                Leads: 68,
                Conversions: 14,
              },
              {
                Date: "2023-01-06",
                Spend: 1150,
                Impressions: 53000,
                Clicks: 1325,
                Leads: 64,
                Conversions: 13,
              },
              {
                Date: "2023-01-07",
                Spend: 1050,
                Impressions: 50000,
                Clicks: 1250,
                Leads: 60,
                Conversions: 12,
              },
              {
                Date: "2023-01-08",
                Spend: 1100,
                Impressions: 52000,
                Clicks: 1450,
                Leads: 70,
                Conversions: 15,
              },
              {
                Date: "2023-01-09",
                Spend: 1250,
                Impressions: 56000,
                Clicks: 1580,
                Leads: 75,
                Conversions: 16,
              },
              {
                Date: "2023-01-10",
                Spend: 1150,
                Impressions: 54000,
                Clicks: 1520,
                Leads: 72,
                Conversions: 15,
              },
              {
                Date: "2023-01-11",
                Spend: 1200,
                Impressions: 55000,
                Clicks: 1540,
                Leads: 74,
                Conversions: 16,
              },
              {
                Date: "2023-01-12",
                Spend: 1300,
                Impressions: 58000,
                Clicks: 1620,
                Leads: 78,
                Conversions: 17,
              },
              {
                Date: "2023-01-13",
                Spend: 1100,
                Impressions: 52000,
                Clicks: 1460,
                Leads: 70,
                Conversions: 15,
              },
              {
                Date: "2023-01-14",
                Spend: 1150,
                Impressions: 53000,
                Clicks: 1500,
                Leads: 72,
                Conversions: 16,
              },
            ],
            message: "Enhanced report generated successfully",
          }),
        });
      } else {
        await route.continue();
      }
    });
  });

  test.afterAll(async () => {
    await context.close();
  });

  test.describe("Complete Report Generation Workflow", () => {
    test("user can upload CSV and generate comprehensive report", async () => {
      // Navigate to upload page
      await page.goto("/upload");

      // Verify page loaded correctly
      await expect(page.locator("h1")).toContainText("Upload CSV");

      // Fill in client information
      await page.fill('input[placeholder="Client name"]', "E2E Test Client");

      // Update configuration options
      await page.fill('input[type="number"]', "5");
      await page.selectOption("select", "conversions");

      // Add analyst notes
      await page.fill(
        'textarea[placeholder*="Add context about campaign changes"]',
        "E2E Test: Testing complete workflow with sample campaign data from January 2023. No significant changes during this period."
      );

      // Create a test CSV file
      const csvContent = `Date,Spend,Impressions,Clicks,Leads,Conversions,CTR,CVR
2023-01-01,1000,50000,1250,60,12,0.025,0.0096
2023-01-02,1100,52000,1350,65,13,0.0260,0.0096
2023-01-03,950,48000,1200,58,11,0.0250,0.0092
2023-01-04,1050,51000,1275,62,12,0.0250,0.0094
2023-01-05,1200,55000,1400,68,14,0.0255,0.0100
2023-01-06,1150,53000,1325,64,13,0.0250,0.0098
2023-01-07,1050,50000,1250,60,12,0.0250,0.0096
2023-01-08,1100,52000,1450,70,15,0.0279,0.0103
2023-01-09,1250,56000,1580,75,16,0.0282,0.0101
2023-01-10,1150,54000,1520,72,15,0.0281,0.0099
2023-01-11,1200,55000,1540,74,16,0.0280,0.0104
2023-01-12,1300,58000,1620,78,17,0.0279,0.0105
2023-01-13,1100,52000,1460,70,15,0.0281,0.0103
2023-01-14,1150,53000,1500,72,16,0.0283,0.0107`;

      // Upload file using file input
      await page.setInputFiles('input[type="file"]', {
        name: "test-data.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(csvContent),
      });

      // Wait for file to be processed and button to be enabled
      await page.waitForSelector(
        'button:has-text("🚀 Generate Report"):not([disabled])',
        {
          timeout: 5000,
        }
      );

      // Generate report
      await page.click('button:has-text("🚀 Generate Report")');

      // Wait for loading state
      await expect(
        page.locator('button:has-text("Processing...")')
      ).toBeVisible();

      // Wait for report to be generated
      await expect(page.locator('[data-testid="metric-table"]')).toBeVisible({
        timeout: 15000,
      });

      // Verify KPI metrics are displayed
      await expect(page.locator("text=Spend")).toBeVisible();
      await expect(page.locator("text=CTR")).toBeVisible();
      await expect(page.locator("text=CVR")).toBeVisible();
      await expect(page.locator("text=CPL")).toBeVisible();

      // Verify period information
      await expect(page.locator("text=This Week vs Prior Week")).toBeVisible();
      await expect(page.locator("text=2023-01-08 to 2023-01-14")).toBeVisible();

      // Verify executive summary section
      await expect(page.locator("text=📈 Full Report")).toBeVisible();
      await expect(page.locator("text=What happened")).toBeVisible();
      await expect(page.locator("text=Spend increased by 7.1%")).toBeVisible();

      // Verify action buttons are present
      await expect(
        page.locator('button:has-text("Generate PDF")')
      ).toBeVisible();
      await expect(page.locator('button:has-text("Export CSV")')).toBeVisible();

      // Verify data warnings section
      await expect(page.locator("text=CVR confidence is medium")).toBeVisible();

      // Verify charts section
      await expect(page.locator("text=📊 Performance Charts")).toBeVisible();
    });

    test("user can enable forecasting and see advanced insights", async () => {
      await page.goto("/upload");

      // Fill in basic information
      await page.fill(
        'input[placeholder="Client name"]',
        "Forecasting Test Client"
      );

      // Enable forecasting
      await page.check('input[type="checkbox"]');

      // Verify industry selector appears
      await expect(page.locator('select[value="b2b_saas"]')).toBeVisible();

      // Change industry
      await page.selectOption("select >> nth=1", "ecommerce");

      // Upload file
      await page.setInputFiles('input[type="file"]', {
        name: "forecasting-test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(`Date,Spend,CTR,CVR,CPA
2023-01-01,1000,0.025,0.10,250
2023-01-08,1100,0.028,0.15,180`),
      });

      // Generate report
      await page.waitForSelector(
        'button:has-text("🚀 Generate Report"):not([disabled])'
      );
      await page.click('button:has-text("🚀 Generate Report")');

      // Wait for forecasting section to appear
      await expect(
        page.locator('[data-testid="forecasting-insights"]')
      ).toBeVisible({ timeout: 15000 });

      // Verify forecasting content
      await expect(
        page.locator("text=Strong CTR Growth Trajectory")
      ).toBeVisible();
      await expect(page.locator("text=15.2% growth potential")).toBeVisible();
      await expect(
        page.locator("text=Scale successful campaigns")
      ).toBeVisible();

      // Verify industry benchmarking
      await expect(page.locator("text=72nd percentile")).toBeVisible();
      await expect(page.locator("text=good performance")).toBeVisible();
    });
  });

  test.describe("Error Handling and Edge Cases", () => {
    test("handles invalid CSV files gracefully", async () => {
      // Mock API error response
      await page.route("/api/generate-report", async route => {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            detail: {
              error_code: "INVALID_CSV",
              message: "Invalid CSV format - missing required columns",
              suggestions: [
                "Ensure CSV has Date, Spend, and Clicks columns",
                "Check for proper comma separation",
                "Verify data format is consistent",
              ],
            },
          }),
        });
      });

      await page.goto("/upload");

      // Upload invalid file
      await page.setInputFiles('input[type="file"]', {
        name: "invalid.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "Invalid CSV content\nNo proper headers\nJust text"
        ),
      });

      await page.waitForSelector(
        'button:has-text("🚀 Generate Report"):not([disabled])'
      );
      await page.click('button:has-text("🚀 Generate Report")');

      // Verify error display
      await expect(page.locator("text=⚠️ Issues Found")).toBeVisible({
        timeout: 10000,
      });
      await expect(page.locator("text=Invalid CSV format")).toBeVisible();
      await expect(
        page.locator("text=Ensure CSV has Date, Spend, and Clicks columns")
      ).toBeVisible();
    });

    test("handles network errors gracefully", async () => {
      // Mock network failure
      await page.route("/api/generate-report", async route => {
        await route.abort("failed");
      });

      await page.goto("/upload");

      await page.setInputFiles('input[type="file"]', {
        name: "test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("Date,Spend,Clicks\n2023-01-01,1000,500"),
      });

      await page.waitForSelector(
        'button:has-text("🚀 Generate Report"):not([disabled])'
      );
      await page.click('button:has-text("🚀 Generate Report")');

      // Verify network error handling
      await expect(
        page.locator("text=Network error generating report")
      ).toBeVisible({ timeout: 10000 });
    });
  });

  test.describe("User Interface and Experience", () => {
    test("provides clear visual feedback during upload process", async () => {
      await page.goto("/upload");

      // Test drag and drop visual states
      const dropzone = page.locator('[data-testid="file-dropzone"]');

      // Initial state
      await expect(dropzone).toContainText("Drag & drop a CSV file here");

      // File selected state - would need custom drag/drop simulation
      await page.setInputFiles('input[type="file"]', {
        name: "visual-test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("Date,Spend\n2023-01-01,1000"),
      });

      // Verify button state change
      const generateButton = page.locator(
        'button:has-text("🚀 Generate Report")'
      );
      await expect(generateButton).not.toBeDisabled();
    });

    test("maintains form state during report generation", async () => {
      await page.goto("/upload");

      // Fill form
      await page.fill('input[placeholder="Client name"]', "State Test Client");
      await page.fill('input[type="number"]', "8");
      await page.selectOption("select", "leads");

      // Upload file and generate report
      await page.setInputFiles('input[type="file"]', {
        name: "state-test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "Date,Spend,Clicks,Leads\n2023-01-01,1000,500,50\n2023-01-08,1100,550,55"
        ),
      });

      await page.click('button:has-text("🚀 Generate Report")');

      // Wait for report generation
      await expect(page.locator('[data-testid="metric-table"]')).toBeVisible({
        timeout: 15000,
      });

      // Verify form values are maintained
      await expect(
        page.locator('input[placeholder="Client name"]')
      ).toHaveValue("State Test Client");
      await expect(page.locator('input[type="number"]')).toHaveValue("8");
      await expect(page.locator("select")).toHaveValue("leads");
    });

    test("displays progress indicators during processing", async () => {
      // Mock slower API response to test progress
      await page.route("/api/generate-report", async route => {
        // Simulate processing delay
        await new Promise(resolve => setTimeout(resolve, 2000));

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            report: {
              client_name: "Progress Test",
              high_level: [],
              interpretation: "Test complete",
              spend_change_analysis: [],
              data_warnings: [],
            },
            rawData: [],
          }),
        });
      });

      await page.goto("/upload");

      await page.setInputFiles('input[type="file"]', {
        name: "progress-test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("Date,Spend\n2023-01-01,1000"),
      });

      await page.click('button:has-text("🚀 Generate Report")');

      // Verify loading indicators
      await expect(
        page.locator('button:has-text("Processing...")')
      ).toBeVisible();
      await expect(page.locator(".animate-spin")).toBeVisible();

      // Verify progress bar (if present)
      const progressBar = page.locator(".bg-blue-600");
      if (await progressBar.isVisible()) {
        // Progress bar should have some width
        const width = await progressBar.getAttribute("style");
        expect(width).toContain("width");
      }

      // Wait for completion
      await expect(
        page.locator('button:has-text("🚀 Generate Report")')
      ).toBeVisible({ timeout: 10000 });
    });
  });

  test.describe("Mobile Responsiveness", () => {
    test("works correctly on mobile viewport", async () => {
      // Switch to mobile viewport
      await page.setViewportSize({ width: 375, height: 667 });

      await page.goto("/upload");

      // Verify mobile layout
      await expect(page.locator('h1:has-text("Upload CSV")')).toBeVisible();

      // Form elements should be responsive
      const clientInput = page.locator('input[placeholder="Client name"]');
      await expect(clientInput).toBeVisible();

      // Upload area should be accessible on mobile
      const dropzone = page.locator("text=Drag & drop a CSV file here");
      await expect(dropzone).toBeVisible();

      // Test file upload on mobile
      await page.setInputFiles('input[type="file"]', {
        name: "mobile-test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "Date,Spend,Clicks\n2023-01-01,1000,500\n2023-01-08,1100,550"
        ),
      });

      await page.click('button:has-text("🚀 Generate Report")');

      // Verify report displays properly on mobile
      await expect(page.locator('[data-testid="metric-table"]')).toBeVisible({
        timeout: 15000,
      });

      // Action buttons should be accessible
      await expect(
        page.locator('button:has-text("Generate PDF")')
      ).toBeVisible();
    });
  });

  test.describe("Performance and Load Testing", () => {
    test("handles large CSV files efficiently", async () => {
      // Generate large CSV content
      const headers =
        "Date,Spend,Impressions,Clicks,Leads,Conversions,CTR,CVR,CPA";
      const rows = [];

      for (let i = 0; i < 100; i++) {
        const date = new Date(2023, 0, (i % 30) + 1)
          .toISOString()
          .split("T")[0];
        rows.push(
          `${date},${1000 + i * 10},${50000 + i * 500},${1250 + i * 12},${60 + i},${12 + Math.floor(i / 5)},0.025,0.01,250`
        );
      }

      const largeCsvContent = [headers, ...rows].join("\n");

      await page.goto("/upload");

      const startTime = Date.now();

      await page.setInputFiles('input[type="file"]', {
        name: "large-dataset.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(largeCsvContent),
      });

      await page.click('button:has-text("🚀 Generate Report")');

      await expect(page.locator('[data-testid="metric-table"]')).toBeVisible({
        timeout: 30000,
      });

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should process large files within reasonable time (30 seconds)
      expect(duration).toBeLessThan(30000);

      // Verify all metrics are still calculated correctly
      await expect(page.locator("text=Spend")).toBeVisible();
      await expect(page.locator("text=CTR")).toBeVisible();
    });
  });

  test.describe("Data Export Functionality", () => {
    test("PDF and CSV export buttons are functional", async () => {
      await page.goto("/upload");

      await page.setInputFiles('input[type="file"]', {
        name: "export-test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "Date,Spend,Clicks,Leads\n2023-01-01,1000,500,50\n2023-01-08,1100,550,55"
        ),
      });

      await page.click('button:has-text("🚀 Generate Report")');

      await expect(page.locator('[data-testid="metric-table"]')).toBeVisible({
        timeout: 15000,
      });

      // Test PDF export button
      const pdfButton = page.locator('button:has-text("Generate PDF")');
      await expect(pdfButton).toBeVisible();
      await expect(pdfButton).toBeEnabled();

      // Test CSV export button
      const csvButton = page.locator('button:has-text("Export CSV")');
      await expect(csvButton).toBeVisible();
      await expect(csvButton).toBeEnabled();

      // Click buttons to verify they respond (actual file download would need different testing)
      await pdfButton.click();
      await csvButton.click();

      // No errors should occur
      const errorMessages = page.locator("text=Error");
      await expect(errorMessages).toHaveCount(0);
    });
  });
});
