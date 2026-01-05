import { test, expect } from "@playwright/test";

/**
 * Visual Regression Tests for Dashboard Widgets
 *
 * Uses Playwright's built-in screenshot comparison to detect
 * visual regressions across critical UI components.
 *
 * Run: npx playwright test visual-regression
 * Update snapshots: npx playwright test visual-regression --update-snapshots
 */

test.describe("Visual Regression - Geo Insights Widget", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("geo-insights card with data", async ({ page }) => {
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
                  summary: "Strong economy",
                },
                economicSignals: [
                  { type: "unemployment", value: 4.2, trend: "improving" },
                ],
              },
              {
                geoCode: "TX",
                geoName: "Texas",
                spend: 18000,
                conversions: 320,
                roi: 15.2,
                trend: "stable",
                economicContext: {
                  overall: "moderate",
                  summary: "Mixed signals",
                },
                economicSignals: [],
              },
            ],
            summary: {
              regionsWithSignals: 2,
              totalRegions: 3,
              dominantTrend: "improving",
              keyInsight:
                "Strong performance in California driven by favorable economics",
            },
            topInsights: [
              {
                region: "California",
                type: "opportunity",
                headline: "California showing strong growth",
                detail: "Economic indicators support expansion",
                confidence: 0.88,
              },
              {
                region: "Texas",
                type: "risk",
                headline: "Texas underperforming",
                detail: "ROI declining despite stability",
                confidence: 0.72,
              },
            ],
            _meta: {
              hasGeoData: true,
              hasExternalSignals: true,
              signalCount: 3,
            },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="geo-insights-card"]')
      .waitFor({ state: "visible" });

    // Wait for content to fully render
    await page.waitForTimeout(500);

    await expect(
      page.locator('[data-testid="geo-insights-card"]')
    ).toHaveScreenshot("geo-insights-with-data.png", {
      maxDiffPixelRatio: 0.05,
    });
  });

  test("geo-insights card empty state", async ({ page }) => {
    await page.route("/api/dashboard/geo-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            regions: [],
            summary: {
              regionsWithSignals: 0,
              totalRegions: 0,
              dominantTrend: "stable",
              keyInsight: "No geographic data available yet",
            },
            topInsights: [],
            _meta: { hasGeoData: false, hasExternalSignals: false },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="geo-insights-card"]')
      .waitFor({ state: "visible" });
    await page.waitForTimeout(500);

    await expect(
      page.locator('[data-testid="geo-insights-card"]')
    ).toHaveScreenshot("geo-insights-empty.png", { maxDiffPixelRatio: 0.05 });
  });

  test("geo-insights card expanded regional breakdown", async ({ page }) => {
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
                economicContext: { overall: "strong", summary: "Strong" },
                economicSignals: [],
              },
              {
                geoCode: "TX",
                geoName: "Texas",
                spend: 18000,
                conversions: 320,
                roi: -5.3,
                economicContext: { overall: "weak", summary: "Weak" },
                economicSignals: [],
              },
            ],
            summary: {
              regionsWithSignals: 2,
              totalRegions: 2,
              dominantTrend: "stable",
              keyInsight: "Performance varies by region",
            },
            topInsights: [],
            _meta: { hasGeoData: true, hasExternalSignals: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="geo-insights-card"]')
      .waitFor({ state: "visible" });

    // Click to expand regional breakdown
    await page
      .getByRole("button", { name: /View \d+ regional breakdowns/ })
      .click();
    await page.waitForTimeout(300);

    await expect(
      page.locator('[data-testid="geo-insights-card"]')
    ).toHaveScreenshot("geo-insights-expanded.png", {
      maxDiffPixelRatio: 0.05,
    });
  });
});

test.describe("Visual Regression - Predictive Insights Widget", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("predictive-insights card with recommendations", async ({ page }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [
              {
                type: "opportunity",
                horizon: "7d",
                signal: "Trending search interest increase",
                prediction: "Search volume expected to peak",
                suggestedAction: "Increase budget for high-volume keywords",
                confidence: 0.85,
                metadata: {
                  sources: ["Google Trends"],
                  signalStrength: "strong",
                  expiresAt: "2025-01-06T00:00:00Z",
                },
              },
              {
                type: "risk",
                horizon: "30d",
                signal: "Economic headwinds detected",
                prediction: "Consumer spending may decrease",
                suggestedAction: "Prepare contingency budget",
                confidence: 0.72,
                metadata: {
                  sources: ["FRED"],
                  signalStrength: "moderate",
                  expiresAt: "2025-01-30T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Mixed signals with near-term opportunity",
              opportunityCount: 1,
              riskCount: 1,
              preparationCount: 0,
              topHorizon: "7d",
            },
            seasonal: {
              currentPatterns: [
                { period: "Q1", effect: 1.15 },
                { period: "Holiday Season", effect: 0.92 },
              ],
              nextMajorEvent: "Valentine's Day",
            },
            _meta: { hasExternalSignals: true, hasForecasts: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="predictive-insights-card"]')
      .waitFor({ state: "visible" });
    await page.waitForTimeout(500);

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toHaveScreenshot("predictive-insights-with-data.png", {
      maxDiffPixelRatio: 0.05,
    });
  });

  test("predictive-insights card empty state", async ({ page }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [],
            summary: {
              outlook: "No significant market signals detected",
              opportunityCount: 0,
              riskCount: 0,
              preparationCount: 0,
              topHorizon: null,
            },
            seasonal: {
              currentPatterns: [{ period: "Q1", effect: 1.08 }],
              nextMajorEvent: null,
            },
            _meta: { hasExternalSignals: false, hasForecasts: false },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="predictive-insights-card"]')
      .waitFor({ state: "visible" });
    await page.waitForTimeout(500);

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toHaveScreenshot("predictive-insights-empty.png", {
      maxDiffPixelRatio: 0.05,
    });
  });

  test("predictive-insights card with expanded recommendation", async ({
    page,
  }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [
              {
                type: "opportunity",
                horizon: "7d",
                signal: "Black Friday approaching",
                prediction: "High conversion period expected",
                suggestedAction:
                  "Increase daily budget by 50% and focus on high-intent keywords",
                confidence: 0.92,
                metadata: {
                  sources: ["Google Trends", "Historical Data"],
                  signalStrength: "strong",
                  expiresAt: "2025-01-10T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Strong opportunity ahead",
              opportunityCount: 1,
              riskCount: 0,
              preparationCount: 0,
              topHorizon: "7d",
            },
            seasonal: { currentPatterns: [], nextMajorEvent: null },
            _meta: { hasExternalSignals: true, hasForecasts: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="predictive-insights-card"]')
      .waitFor({ state: "visible" });

    // Click to expand the recommendation
    await page.getByText("Black Friday approaching").click();
    await page.waitForTimeout(300);

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toHaveScreenshot("predictive-insights-expanded.png", {
      maxDiffPixelRatio: 0.05,
    });
  });
});

test.describe("Visual Regression - Mobile Breakpoints", () => {
  test.use({ viewport: { width: 375, height: 667 } }); // iPhone SE

  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("geo-insights card mobile view", async ({ page }) => {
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
                economicContext: { overall: "strong", summary: "Strong" },
                economicSignals: [],
              },
            ],
            summary: {
              regionsWithSignals: 1,
              totalRegions: 1,
              dominantTrend: "improving",
              keyInsight: "California leads performance",
            },
            topInsights: [
              {
                region: "California",
                type: "opportunity",
                headline: "Growth opportunity",
                detail: "Strong economics support scaling",
                confidence: 0.85,
              },
            ],
            _meta: { hasGeoData: true, hasExternalSignals: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="geo-insights-card"]')
      .waitFor({ state: "visible" });
    await page.waitForTimeout(500);

    await expect(
      page.locator('[data-testid="geo-insights-card"]')
    ).toHaveScreenshot("geo-insights-mobile.png", { maxDiffPixelRatio: 0.05 });
  });

  test("predictive-insights card mobile view", async ({ page }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [
              {
                type: "opportunity",
                horizon: "7d",
                signal: "Interest rising",
                prediction: "Peak expected soon",
                suggestedAction: "Increase budget",
                confidence: 0.8,
                metadata: {
                  sources: ["Trends"],
                  signalStrength: "strong",
                  expiresAt: "2025-01-06T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Positive outlook",
              opportunityCount: 1,
              riskCount: 0,
              preparationCount: 0,
              topHorizon: "7d",
            },
            seasonal: { currentPatterns: [], nextMajorEvent: null },
            _meta: { hasExternalSignals: true, hasForecasts: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="predictive-insights-card"]')
      .waitFor({ state: "visible" });
    await page.waitForTimeout(500);

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toHaveScreenshot("predictive-insights-mobile.png", {
      maxDiffPixelRatio: 0.05,
    });
  });
});

test.describe("Visual Regression - Error States", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("geo-insights error state", async ({ page }) => {
    await page.route("/api/dashboard/geo-insights", async route => {
      await route.fulfill({
        status: 500,
        body: JSON.stringify({ ok: false, error: "Server error" }),
      });
    });

    await page.goto("/dashboard");

    // Wait for error state to render
    await page
      .getByText("Unable to load geo insights")
      .waitFor({ state: "visible" });
    await page.waitForTimeout(300);

    await expect(
      page.locator('[data-testid="geo-insights-card"]')
    ).toHaveScreenshot("geo-insights-error.png", { maxDiffPixelRatio: 0.05 });
  });

  test("predictive-insights error state", async ({ page }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 500,
        body: JSON.stringify({ ok: false, error: "Server error" }),
      });
    });

    await page.goto("/dashboard");

    // Wait for error state to render
    await page
      .getByText("Unable to load predictive insights")
      .waitFor({ state: "visible" });
    await page.waitForTimeout(300);

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toHaveScreenshot("predictive-insights-error.png", {
      maxDiffPixelRatio: 0.05,
    });
  });
});

test.describe("Visual Regression - External Signals Tip", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("geo-insights with external signals tip visible", async ({ page }) => {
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
                economicContext: { overall: "unknown", summary: "No data" },
                economicSignals: [],
              },
            ],
            summary: {
              regionsWithSignals: 1,
              totalRegions: 1,
              dominantTrend: "stable",
              keyInsight: "Limited economic context",
            },
            topInsights: [],
            _meta: { hasGeoData: true, hasExternalSignals: false },
          },
        }),
      });
    });

    await page.goto("/dashboard");
    await page
      .locator('[data-testid="geo-insights-card"]')
      .waitFor({ state: "visible" });
    await page.waitForTimeout(500);

    await expect(
      page.locator('[data-testid="geo-insights-card"]')
    ).toHaveScreenshot("geo-insights-with-tip.png", {
      maxDiffPixelRatio: 0.05,
    });
  });
});
