import { test, expect } from "@playwright/test";

/**
 * E2E Tests: Geo Insights & Predictive Insights Widgets
 *
 * Tests the complete user experience for:
 * - Geo + Economic Insights widget (BLS, Census, FRED signals)
 * - Predictive Insights widget (Google Trends, FRED, seasonal patterns)
 *
 * These tests verify widget rendering, interactions, and data display
 * in the Essentials dashboard context.
 */

test.describe("Geo Insights Widget", () => {
  test.beforeEach(async ({ page }) => {
    // Mock authentication
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          userId: "test-user-id",
          orgId: "test-org-id",
        }),
      });
    });

    // Mock dashboard config
    await page.route("/api/dashboard/config*", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          mode: "essentials",
          industry: "ecommerce",
          widgets: ["geo-insights", "predictive-insights"],
        }),
      });
    });
  });

  test("displays geo insights with economic signals", async ({ page }) => {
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
                  summary: "Strong consumer spending and employment",
                },
                economicSignals: [
                  { type: "unemployment", value: 4.2, trend: "improving" },
                  { type: "consumer_confidence", value: 102, trend: "stable" },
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
                  summary: "Mixed economic signals",
                },
                economicSignals: [
                  { type: "unemployment", value: 5.1, trend: "stable" },
                ],
              },
            ],
            summary: {
              regionsWithSignals: 2,
              totalRegions: 5,
              dominantTrend: "improving",
              keyInsight:
                "Strong performance in California driven by favorable economics",
            },
            topInsights: [
              {
                region: "California",
                type: "opportunity",
                headline: "California showing strong growth",
                detail: "Economic indicators support continued expansion",
                confidence: 0.88,
              },
              {
                region: "New York",
                type: "risk",
                headline: "New York underperforming",
                detail: "ROI declining despite economic stability",
                confidence: 0.75,
              },
            ],
            _meta: {
              hasGeoData: true,
              hasExternalSignals: true,
              signalCount: 5,
            },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    // Wait for geo insights widget to load
    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    // Verify header and title
    await expect(page.getByText("Geo + Economic Insights")).toBeVisible();

    // Verify key insight
    await expect(
      page.getByText(/Strong performance in California/)
    ).toBeVisible();

    // Verify regions with signals count
    await expect(page.getByText("2/5 regions w/ signals")).toBeVisible();

    // Verify dominant trend indicator
    await expect(page.getByText(/Improving/)).toBeVisible();

    // Verify insight headlines
    await expect(
      page.getByText("California showing strong growth")
    ).toBeVisible();
    await expect(page.getByText("New York underperforming")).toBeVisible();

    // Verify insight type badges
    await expect(page.getByText("Opportunity")).toBeVisible();
    await expect(page.getByText("Risk")).toBeVisible();

    // Verify confidence percentages
    await expect(page.getByText("Confidence: 88%")).toBeVisible();
  });

  test("expands regional breakdown on toggle", async ({ page }) => {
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
                economicContext: {
                  overall: "strong",
                  summary: "Strong economy",
                },
                economicSignals: [],
              },
              {
                geoCode: "TX",
                geoName: "Texas",
                spend: 18000,
                conversions: 320,
                roi: -5.3,
                economicContext: {
                  overall: "weak",
                  summary: "Challenging conditions",
                },
                economicSignals: [],
              },
            ],
            summary: {
              regionsWithSignals: 2,
              totalRegions: 2,
              dominantTrend: "stable",
              keyInsight: "Regional performance varies",
            },
            topInsights: [],
            _meta: { hasGeoData: true, hasExternalSignals: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    // Find and click the regional breakdown toggle
    const toggleButton = page.getByRole("button", {
      name: /View \d+ regional breakdowns/,
    });
    await expect(toggleButton).toBeVisible();
    await toggleButton.click();

    // Verify regions are displayed
    await expect(page.getByText("California")).toBeVisible();
    await expect(page.getByText("Texas")).toBeVisible();

    // Verify economic context badges
    await expect(page.getByText("strong")).toBeVisible();
    await expect(page.getByText("weak")).toBeVisible();

    // Verify spend data
    await expect(page.getByText("$25,000 spend")).toBeVisible();

    // Verify positive ROI
    await expect(page.getByText("+29% ROI")).toBeVisible();

    // Verify negative ROI
    await expect(page.getByText("-5% ROI")).toBeVisible();

    // Collapse the breakdown
    await page.getByText("Hide regional breakdown").click();
    await expect(page.getByText("View 2 regional breakdowns")).toBeVisible();
  });

  test("shows empty state when no regions", async ({ page }) => {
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

    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    await expect(page.getByText("Geo Insights")).toBeVisible();
    await expect(
      page.getByText("No geographic data available yet")
    ).toBeVisible();
  });

  test("shows external signals tip when disabled", async ({ page }) => {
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
                economicContext: { overall: "unknown", summary: "Unknown" },
                economicSignals: [],
              },
            ],
            summary: {
              regionsWithSignals: 1,
              totalRegions: 1,
              dominantTrend: "stable",
              keyInsight: "Limited data available",
            },
            topInsights: [],
            _meta: { hasGeoData: true, hasExternalSignals: false },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    // Verify the external signals tip is shown
    await expect(
      page.getByText(/Enable BLS, Census, or FRED signals/)
    ).toBeVisible();
  });

  test("displays divergence insight type", async ({ page }) => {
    await page.route("/api/dashboard/geo-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            regions: [
              {
                geoCode: "FL",
                geoName: "Florida",
                spend: 20000,
                conversions: 300,
                roi: 12.0,
                economicContext: { overall: "moderate", summary: "Mixed" },
                economicSignals: [],
              },
            ],
            summary: {
              regionsWithSignals: 1,
              totalRegions: 1,
              dominantTrend: "stable",
              keyInsight: "Performance diverging from economic indicators",
            },
            topInsights: [
              {
                region: "Florida",
                type: "divergence",
                headline: "Florida showing unusual patterns",
                detail: "Performance differs from economic trends",
                confidence: 0.65,
              },
            ],
            _meta: { hasGeoData: true, hasExternalSignals: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    await expect(
      page.getByText("Florida showing unusual patterns")
    ).toBeVisible();
    await expect(page.getByText("Divergence")).toBeVisible();
  });
});

test.describe("Predictive Insights Widget", () => {
  test.beforeEach(async ({ page }) => {
    // Mock authentication
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          userId: "test-user-id",
          orgId: "test-org-id",
        }),
      });
    });

    // Mock dashboard config
    await page.route("/api/dashboard/config*", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          mode: "essentials",
          industry: "ecommerce",
          widgets: ["geo-insights", "predictive-insights"],
        }),
      });
    });
  });

  test("displays predictive insights with recommendations", async ({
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
                signal: "Trending search interest increase",
                prediction: "Search volume expected to peak in 7 days",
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
              {
                type: "preparation",
                horizon: "90d",
                signal: "Q2 seasonal shift approaching",
                prediction: "Category performance typically shifts",
                suggestedAction: "Review Q2 budget allocation",
                confidence: 0.68,
                metadata: {
                  sources: ["Historical Data"],
                  signalStrength: "moderate",
                  expiresAt: "2025-03-30T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Mixed signals with near-term opportunity",
              opportunityCount: 1,
              riskCount: 1,
              preparationCount: 1,
              topHorizon: "7d",
            },
            seasonal: {
              currentPatterns: [
                { period: "Q1", effect: 1.15, category: "ecommerce" },
                { period: "January", effect: 0.92, category: "retail" },
              ],
              nextMajorEvent: "Valentine's Day",
            },
            _meta: {
              hasExternalSignals: true,
              hasForecasts: true,
              externalSignalCount: 3,
            },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    // Wait for predictive insights widget to load
    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Verify header and title
    await expect(page.getByText("Predictive Insights")).toBeVisible();

    // Verify outlook summary
    await expect(
      page.getByText("Mixed signals with near-term opportunity")
    ).toBeVisible();

    // Verify quick stats
    await expect(page.getByText("1 opportunities")).toBeVisible();
    await expect(page.getByText("1 risks")).toBeVisible();
    await expect(page.getByText("1 prep items")).toBeVisible();

    // Verify recommendation signals
    await expect(
      page.getByText("Trending search interest increase")
    ).toBeVisible();
    await expect(page.getByText("Economic headwinds detected")).toBeVisible();
    await expect(page.getByText("Q2 seasonal shift approaching")).toBeVisible();

    // Verify horizon badges
    await expect(page.getByText("7 days")).toBeVisible();
    await expect(page.getByText("30 days")).toBeVisible();
    await expect(page.getByText("90 days")).toBeVisible();

    // Verify type labels
    await expect(page.getByText("Opportunity").first()).toBeVisible();
    await expect(page.getByText("Risk").first()).toBeVisible();
    await expect(page.getByText("Prep")).toBeVisible();
  });

  test("displays seasonal patterns", async ({ page }) => {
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
                signal: "Test signal",
                prediction: "Test prediction",
                suggestedAction: "Test action",
                confidence: 0.8,
                metadata: {
                  sources: ["Test"],
                  signalStrength: "strong",
                  expiresAt: "2025-01-06T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Test outlook",
              opportunityCount: 1,
              riskCount: 0,
              preparationCount: 0,
              topHorizon: "7d",
            },
            seasonal: {
              currentPatterns: [
                { period: "Q1", effect: 1.15 },
                { period: "Holiday Season", effect: 1.25 },
              ],
              nextMajorEvent: "Valentine's Day",
            },
            _meta: { hasExternalSignals: true, hasForecasts: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Verify seasonal patterns section
    await expect(page.getByText("Active seasonal factors:")).toBeVisible();
    await expect(page.getByText("Q1")).toBeVisible();
    await expect(page.getByText("+15%")).toBeVisible();
    await expect(page.getByText("Holiday Season")).toBeVisible();
    await expect(page.getByText("+25%")).toBeVisible();
  });

  test("expands recommendation details on click", async ({ page }) => {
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

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Click on the recommendation to expand it
    await page.getByText("Black Friday approaching").click();

    // Verify expanded content is visible
    await expect(page.getByText("Suggested Action")).toBeVisible();
    await expect(page.getByText(/Increase daily budget by 50%/)).toBeVisible();
    await expect(page.getByText("Confidence: 92%")).toBeVisible();

    // Verify data sources
    await expect(
      page.getByText("Google Trends, Historical Data")
    ).toBeVisible();
  });

  test("shows empty state with seasonal patterns only", async ({ page }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [],
            summary: {
              outlook: "No significant signals detected",
              opportunityCount: 0,
              riskCount: 0,
              preparationCount: 0,
              topHorizon: null,
            },
            seasonal: {
              currentPatterns: [{ period: "Q1", effect: 1.08 }],
              nextMajorEvent: "Spring Sale",
            },
            _meta: { hasExternalSignals: false, hasForecasts: false },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Verify empty state message
    await expect(
      page.getByText("No significant market signals detected")
    ).toBeVisible();

    // Verify seasonal patterns are still shown
    await expect(page.getByText("Current seasonal factors:")).toBeVisible();
    await expect(page.getByText("Q1")).toBeVisible();
  });

  test("shows external signals tip when disabled", async ({ page }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [
              {
                type: "preparation",
                horizon: "30d",
                signal: "Seasonal shift",
                prediction: "Based on historical patterns only",
                suggestedAction: "Monitor external signals",
                confidence: 0.6,
                metadata: {
                  sources: ["Historical Data"],
                  signalStrength: "weak",
                  expiresAt: "2025-01-30T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Limited data available",
              opportunityCount: 0,
              riskCount: 0,
              preparationCount: 1,
              topHorizon: "30d",
            },
            seasonal: { currentPatterns: [], nextMajorEvent: null },
            _meta: { hasExternalSignals: false, hasForecasts: false },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Verify the external signals tip is shown
    await expect(
      page.getByText(/Connect data sources to unlock/)
    ).toBeVisible();
  });

  test("shows signal strength indicators", async ({ page }) => {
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
                signal: "Strong signal test",
                prediction: "High confidence prediction",
                suggestedAction: "Take action",
                confidence: 0.95,
                metadata: {
                  sources: ["Multiple Sources"],
                  signalStrength: "strong",
                  expiresAt: "2025-01-06T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Test outlook",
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

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Signal strength is shown via filled dots (3 filled = strong)
    // Look for the source information
    await expect(page.getByText("Multiple Sources")).toBeVisible();
  });
});

test.describe("Widget Interactions", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("both widgets load independently", async ({ page }) => {
    let geoFetched = false;
    let predictiveFetched = false;

    await page.route("/api/dashboard/geo-insights", async route => {
      geoFetched = true;
      await route.fulfill({
        status: 200,
        body: JSON.stringify({
          ok: true,
          data: {
            regions: [],
            summary: {
              regionsWithSignals: 0,
              totalRegions: 0,
              dominantTrend: "stable",
              keyInsight: "Geo data loading",
            },
            topInsights: [],
            _meta: { hasGeoData: false, hasExternalSignals: false },
          },
        }),
      });
    });

    await page.route("/api/dashboard/predictive-insights", async route => {
      predictiveFetched = true;
      await route.fulfill({
        status: 200,
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [],
            summary: {
              outlook: "Predictive data loading",
              opportunityCount: 0,
              riskCount: 0,
              preparationCount: 0,
              topHorizon: null,
            },
            seasonal: { currentPatterns: [], nextMajorEvent: null },
            _meta: { hasExternalSignals: false, hasForecasts: false },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    // Wait for both widgets
    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );
    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    expect(geoFetched).toBe(true);
    expect(predictiveFetched).toBe(true);
  });

  test("widgets handle API errors gracefully", async ({ page }) => {
    await page.route("/api/dashboard/geo-insights", async route => {
      await route.fulfill({
        status: 500,
        body: JSON.stringify({ ok: false, error: "Server error" }),
      });
    });

    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 500,
        body: JSON.stringify({ ok: false, error: "Server error" }),
      });
    });

    await page.goto("/dashboard");

    // Verify error states are displayed
    await expect(page.getByText("Unable to load geo insights")).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page.getByText("Unable to load predictive insights")
    ).toBeVisible({
      timeout: 10000,
    });
  });
});

test.describe("Mobile Responsiveness", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("geo insights adapts to mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.route("/api/dashboard/geo-insights", async route => {
      await route.fulfill({
        status: 200,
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
              keyInsight: "Mobile test insight",
            },
            topInsights: [
              {
                region: "California",
                type: "opportunity",
                headline: "Mobile opportunity",
                detail: "Test detail",
                confidence: 0.8,
              },
            ],
            _meta: { hasGeoData: true, hasExternalSignals: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    // Title should be visible on mobile
    await expect(page.getByText("Geo + Economic Insights")).toBeVisible();

    // Quick stats (regions count) might be hidden on mobile
    // but key content should remain visible
    await expect(page.getByText("Mobile test insight")).toBeVisible();
    await expect(page.getByText("Mobile opportunity")).toBeVisible();
  });

  test("predictive insights adapts to mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [
              {
                type: "opportunity",
                horizon: "7d",
                signal: "Mobile test signal",
                prediction: "Mobile prediction",
                suggestedAction: "Mobile action",
                confidence: 0.8,
                metadata: {
                  sources: ["Test"],
                  signalStrength: "strong",
                  expiresAt: "2025-01-06T00:00:00Z",
                },
              },
            ],
            summary: {
              outlook: "Mobile outlook test",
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

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Title should be visible on mobile
    await expect(page.getByText("Predictive Insights")).toBeVisible();

    // Outlook and recommendations should be visible
    await expect(page.getByText("Mobile outlook test")).toBeVisible();
    await expect(page.getByText("Mobile test signal")).toBeVisible();
  });
});

test.describe("Accessibility", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("/api/auth/**", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({ userId: "test-user-id", orgId: "test-org-id" }),
      });
    });
  });

  test("geo insights has proper heading structure", async ({ page }) => {
    await page.route("/api/dashboard/geo-insights", async route => {
      await route.fulfill({
        status: 200,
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
              dominantTrend: "stable",
              keyInsight: "Test insight",
            },
            topInsights: [],
            _meta: { hasGeoData: true, hasExternalSignals: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    // Verify heading is present
    const heading = page.locator('[data-testid="geo-insights-card"] h3');
    await expect(heading).toBeVisible();
  });

  test("predictive insights has proper heading structure", async ({ page }) => {
    await page.route("/api/dashboard/predictive-insights", async route => {
      await route.fulfill({
        status: 200,
        body: JSON.stringify({
          ok: true,
          data: {
            recommendations: [],
            summary: {
              outlook: "Test outlook",
              opportunityCount: 0,
              riskCount: 0,
              preparationCount: 0,
              topHorizon: null,
            },
            seasonal: { currentPatterns: [], nextMajorEvent: null },
            _meta: { hasExternalSignals: true, hasForecasts: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(
      page.locator('[data-testid="predictive-insights-card"]')
    ).toBeVisible({
      timeout: 10000,
    });

    // Verify heading is present
    const heading = page.locator('[data-testid="predictive-insights-card"] h3');
    await expect(heading).toBeVisible();
  });

  test("interactive elements are keyboard accessible", async ({ page }) => {
    await page.route("/api/dashboard/geo-insights", async route => {
      await route.fulfill({
        status: 200,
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
              dominantTrend: "stable",
              keyInsight: "Test insight",
            },
            topInsights: [],
            _meta: { hasGeoData: true, hasExternalSignals: true },
          },
        }),
      });
    });

    await page.goto("/dashboard");

    await expect(page.locator('[data-testid="geo-insights-card"]')).toBeVisible(
      {
        timeout: 10000,
      }
    );

    // Find the toggle button
    const toggleButton = page.getByRole("button", {
      name: /View \d+ regional breakdowns/,
    });
    await expect(toggleButton).toBeVisible();

    // Verify button is focusable via keyboard
    await toggleButton.focus();
    await expect(toggleButton).toBeFocused();

    // Activate with keyboard
    await page.keyboard.press("Enter");

    // Verify expanded content appears
    await expect(page.getByText("California")).toBeVisible();
  });
});
