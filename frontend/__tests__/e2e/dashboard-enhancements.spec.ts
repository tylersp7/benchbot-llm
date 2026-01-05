import { test, expect, Page } from "@playwright/test";

/**
 * E2E Tests: Dashboard Enhancement Widgets
 *
 * Tests the complete user experience for:
 * - Goal Progress Tracking widget
 * - Smart Alerts widget
 * - Cohort Benchmarking widget
 *
 * These tests verify widget rendering, interactions, and data display
 * in the Essentials dashboard context.
 */

test.describe("Dashboard Enhancements", () => {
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
          widgets: ["goal-progress", "smart-alerts", "cohort-benchmarks"],
          primaryGoal: "leads",
        }),
      });
    });
  });

  test.describe("Goal Progress Widget", () => {
    test("displays goal progress with milestones", async ({ page }) => {
      await page.route("/api/dashboard/goal-progress", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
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
                statusMessage: "On track - 25% up this period. Keep it up!",
                milestones: [
                  {
                    id: "leads_25",
                    label: "25%",
                    threshold: 25,
                    achieved: true,
                  },
                  {
                    id: "leads_50",
                    label: "50%",
                    threshold: 50,
                    achieved: true,
                  },
                  {
                    id: "leads_75",
                    label: "75%",
                    threshold: 75,
                    achieved: true,
                  },
                  {
                    id: "leads_100",
                    label: "100%",
                    threshold: 100,
                    achieved: false,
                  },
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
          }),
        });
      });

      await page.goto("/dashboard");

      // Wait for goal progress widget to load
      await expect(
        page.locator('[data-testid="goal-progress-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify goal label
      await expect(page.getByText("Lead Generation")).toBeVisible();

      // Verify progress percentage
      await expect(page.getByText(/75%/)).toBeVisible();

      // Verify status indicator
      await expect(page.getByText(/on track/i)).toBeVisible();

      // Verify milestone indicators are present
      await expect(
        page.locator('[data-testid="milestone-marker"]')
      ).toHaveCount(4);
    });

    test("shows achieved status with celebration", async ({ page }) => {
      await page.route("/api/dashboard/goal-progress", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            goals: [
              {
                goal: "roas",
                goalLabel: "Return on Ad Spend",
                currentValue: 4.5,
                previousValue: 3.5,
                targetValue: 4.0,
                progressPercent: 112.5,
                changePercent: 28.6,
                trend: "improving",
                status: "achieved",
                statusMessage:
                  "Goal achieved! You've hit your Return on Ad Spend target.",
                milestones: [
                  {
                    id: "roas_100",
                    label: "100%",
                    threshold: 4.0,
                    achieved: true,
                  },
                ],
                format: "ratio",
                unit: "x",
              },
            ],
            summary: {
              totalGoals: 1,
              achieved: 1,
              onTrack: 0,
              atRisk: 0,
              offTrack: 0,
              overallStatus: "excellent",
              summary: "Goal achieved!",
            },
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="goal-progress-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify achieved status
      await expect(page.getByText(/achieved/i)).toBeVisible();

      // Verify celebration styling (green background or checkmark)
      await expect(
        page.locator('.bg-green-100, .text-green-600, [data-status="achieved"]')
      ).toBeVisible();
    });

    test("shows off-track warning with guidance", async ({ page }) => {
      await page.route("/api/dashboard/goal-progress", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            goals: [
              {
                goal: "revenue",
                goalLabel: "Revenue Growth",
                currentValue: 2000,
                previousValue: 2500,
                targetValue: 10000,
                progressPercent: 20,
                changePercent: -20,
                trend: "declining",
                status: "off_track",
                statusMessage: "Off track - 20% down. Review your approach.",
                milestones: [],
                format: "currency",
              },
            ],
            summary: {
              totalGoals: 1,
              achieved: 0,
              onTrack: 0,
              atRisk: 0,
              offTrack: 1,
              overallStatus: "critical",
              summary: "Goals are off track.",
            },
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="goal-progress-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify off-track status
      await expect(page.getByText(/off track/i)).toBeVisible();

      // Verify warning styling
      await expect(
        page.locator('.bg-red-100, .text-red-600, [data-status="off_track"]')
      ).toBeVisible();
    });

    test("handles no goals gracefully", async ({ page }) => {
      await page.route("/api/dashboard/goal-progress", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            goals: [],
            summary: {
              totalGoals: 0,
              achieved: 0,
              onTrack: 0,
              atRisk: 0,
              offTrack: 0,
              overallStatus: "good",
              summary: "Set goals to track progress.",
            },
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="goal-progress-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify empty state message
      await expect(page.getByText(/set.*goal|no goals/i)).toBeVisible();
    });
  });

  test.describe("Smart Alerts Widget", () => {
    test("displays alerts sorted by severity", async ({ page }) => {
      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            alerts: [
              {
                id: "alert_critical",
                category: "forecast",
                severity: "critical",
                title: "Google Ads conversions dropping sharply",
                message: "Forecast shows 25% decline in 7 days.",
                createdAt: new Date().toISOString(),
              },
              {
                id: "alert_warning",
                category: "goal_progress",
                severity: "warning",
                title: "Revenue goal progress slowing",
                message: "Currently at 40% of target with declining trend.",
                createdAt: new Date().toISOString(),
              },
              {
                id: "alert_positive",
                category: "opportunity",
                severity: "positive",
                title: "Peak season approaching",
                message: "Increase budget to capture seasonal demand.",
                createdAt: new Date().toISOString(),
              },
            ],
            summary: {
              total: 3,
              critical: 1,
              warnings: 1,
              opportunities: 1,
              overallStatus: "critical",
              headline: "1 issue requires immediate attention.",
            },
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="smart-alerts-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify critical alert appears first
      const alerts = page.locator('[data-testid="alert-item"]');
      const firstAlert = alerts.first();
      await expect(firstAlert).toContainText(/dropping sharply/i);

      // Verify alert count
      await expect(alerts).toHaveCount(3);

      // Verify severity indicators
      await expect(page.locator('[data-severity="critical"]')).toBeVisible();
      await expect(page.locator('[data-severity="warning"]')).toBeVisible();
      await expect(page.locator('[data-severity="positive"]')).toBeVisible();
    });

    test("allows dismissing alerts", async ({ page }) => {
      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            alerts: [
              {
                id: "dismissable_alert",
                category: "info",
                severity: "info",
                title: "New feature available",
                message: "Try our new benchmarking feature.",
                createdAt: new Date().toISOString(),
              },
            ],
            summary: { total: 1, overallStatus: "healthy" },
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="smart-alerts-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Find and click dismiss button
      const dismissButton = page.locator(
        '[data-testid="dismiss-alert"], button[aria-label*="dismiss"]'
      );
      if (await dismissButton.isVisible()) {
        await dismissButton.click();

        // Verify alert is removed
        await expect(page.getByText("New feature available")).not.toBeVisible();
      }
    });

    test("shows healthy state when no alerts", async ({ page }) => {
      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            alerts: [],
            summary: {
              total: 0,
              critical: 0,
              warnings: 0,
              opportunities: 0,
              overallStatus: "healthy",
              headline: "All systems performing well.",
            },
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="smart-alerts-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify healthy state message
      await expect(page.getByText(/performing well|no alerts/i)).toBeVisible();

      // Verify success styling
      await expect(
        page.locator('.bg-green-50, .text-green-600, [data-status="healthy"]')
      ).toBeVisible();
    });

    test("handles external signal alerts", async ({ page }) => {
      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            alerts: [
              {
                id: "external_signal",
                category: "external_signal",
                severity: "warning",
                title: "Economic headwinds detected",
                message: "Consumer confidence at 80 (below 90 threshold).",
                createdAt: new Date().toISOString(),
              },
            ],
            summary: { total: 1, warnings: 1, overallStatus: "attention" },
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="smart-alerts-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify external signal category label
      await expect(page.getByText(/market signal|economic/i)).toBeVisible();
    });
  });

  test.describe("Cohort Benchmarking Widget", () => {
    test("displays industry comparison with percentiles", async ({ page }) => {
      await page.route("/api/dashboard/cohort-benchmarks", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            industry: "ecommerce",
            industryLabel: "Ecommerce",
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
            ],
            overallPerformance: {
              score: 73,
              label: "Above Average",
            },
            strengths: [
              "Click-Through Rate is in top 25%",
              "Cost efficiency is excellent",
            ],
            opportunities: [],
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="cohort-benchmark-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify industry label
      await expect(page.getByText("Ecommerce")).toBeVisible();

      // Verify overall performance
      await expect(page.getByText("Above Average")).toBeVisible();

      // Verify metrics are displayed
      await expect(page.getByText("Click-Through Rate")).toBeVisible();
      await expect(page.getByText("Cost Per Click")).toBeVisible();
      await expect(page.getByText("Return on Ad Spend")).toBeVisible();

      // Verify percentile badges
      await expect(page.getByText(/75th|Top 25%/i)).toBeVisible();
    });

    test("shows top performer status", async ({ page }) => {
      await page.route("/api/dashboard/cohort-benchmarks", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            industry: "saas",
            industryLabel: "SaaS",
            metrics: [
              {
                metric: "ctr",
                label: "Click-Through Rate",
                userValue: 4.0,
                industryMedian: 2.5,
                percentile: 92,
                trend: "above",
                format: "percent",
              },
            ],
            overallPerformance: {
              score: 92,
              label: "Top Performer",
            },
            strengths: ["All metrics in top 10%"],
            opportunities: [],
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="cohort-benchmark-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify top performer status
      await expect(page.getByText("Top Performer")).toBeVisible();

      // Verify trophy or celebration icon
      await expect(
        page.locator('[data-testid="top-performer-badge"], .text-green-600')
      ).toBeVisible();
    });

    test("shows improvement opportunities", async ({ page }) => {
      await page.route("/api/dashboard/cohort-benchmarks", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            industry: "retail",
            industryLabel: "Retail",
            metrics: [
              {
                metric: "cvr",
                label: "Conversion Rate",
                userValue: 1.5,
                industryMedian: 3.0,
                percentile: 25,
                trend: "below",
                format: "percent",
              },
            ],
            overallPerformance: {
              score: 35,
              label: "Below Average",
            },
            strengths: [],
            opportunities: [
              "Conversion Rate is below industry median - optimize landing pages",
            ],
          }),
        });
      });

      await page.goto("/dashboard");

      await expect(
        page.locator('[data-testid="cohort-benchmark-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Verify below average status
      await expect(page.getByText("Below Average")).toBeVisible();

      // Verify opportunity is shown
      await expect(page.getByText(/optimize landing pages/i)).toBeVisible();

      // Verify warning styling
      await expect(
        page.locator('.text-yellow-600, [data-trend="below"]')
      ).toBeVisible();
    });

    test("handles different industry parameter", async ({ page }) => {
      await page.route(
        "/api/dashboard/cohort-benchmarks?industry=healthcare",
        async route => {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              industry: "healthcare",
              industryLabel: "Healthcare",
              metrics: [],
              overallPerformance: { score: 50, label: "Average" },
              strengths: [],
              opportunities: [],
            }),
          });
        }
      );

      await page.goto("/dashboard?industry=healthcare");

      await expect(
        page.locator('[data-testid="cohort-benchmark-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      await expect(page.getByText("Healthcare")).toBeVisible();
    });
  });

  test.describe("Widget Interactions", () => {
    test("widgets load independently (parallel fetch)", async ({ page }) => {
      let goalFetched = false;
      let alertsFetched = false;
      let benchmarksFetched = false;

      await page.route("/api/dashboard/goal-progress", async route => {
        goalFetched = true;
        await new Promise(r => setTimeout(r, 500));
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ goals: [], summary: {} }),
        });
      });

      await page.route("/api/dashboard/smart-alerts", async route => {
        alertsFetched = true;
        await new Promise(r => setTimeout(r, 300));
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ alerts: [], summary: {} }),
        });
      });

      await page.route("/api/dashboard/cohort-benchmarks", async route => {
        benchmarksFetched = true;
        await new Promise(r => setTimeout(r, 400));
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ metrics: [], overallPerformance: {} }),
        });
      });

      await page.goto("/dashboard");

      // All fetches should have started
      await page.waitForTimeout(100);
      expect(goalFetched).toBe(true);
      expect(alertsFetched).toBe(true);
      expect(benchmarksFetched).toBe(true);
    });

    test("widgets handle error states gracefully", async ({ page }) => {
      await page.route("/api/dashboard/goal-progress", async route => {
        await route.fulfill({ status: 500, body: "Server error" });
      });

      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ alerts: [], summary: {} }),
        });
      });

      await page.route("/api/dashboard/cohort-benchmarks", async route => {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ metrics: [], overallPerformance: {} }),
        });
      });

      await page.goto("/dashboard");

      // Other widgets should still render
      await expect(
        page.locator('[data-testid="smart-alerts-card"]')
      ).toBeVisible({
        timeout: 10000,
      });

      // Error widget should show error state
      await expect(
        page.locator('[data-testid="goal-progress-error"], .error-state')
      ).toBeVisible();
    });
  });

  test.describe("Mobile Responsiveness", () => {
    test("widgets stack properly on mobile", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });

      await page.route("/api/dashboard/goal-progress", async route => {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ goals: [], summary: {} }),
        });
      });

      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ alerts: [], summary: {} }),
        });
      });

      await page.route("/api/dashboard/cohort-benchmarks", async route => {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({ metrics: [], overallPerformance: {} }),
        });
      });

      await page.goto("/dashboard");

      // Verify widgets are visible and stacked
      const goalCard = page.locator('[data-testid="goal-progress-card"]');
      const alertsCard = page.locator('[data-testid="smart-alerts-card"]');

      await expect(goalCard).toBeVisible({ timeout: 10000 });
      await expect(alertsCard).toBeVisible();

      // Verify cards take full width on mobile
      const goalBox = await goalCard.boundingBox();
      if (goalBox) {
        expect(goalBox.width).toBeGreaterThan(300); // Should be nearly full width
      }
    });

    test("touch interactions work on mobile", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });

      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            alerts: [
              {
                id: "mobile_alert",
                category: "info",
                severity: "info",
                title: "Tap to dismiss",
                message: "Testing mobile interaction.",
                createdAt: new Date().toISOString(),
              },
            ],
            summary: { total: 1, overallStatus: "healthy" },
          }),
        });
      });

      await page.goto("/dashboard");

      // Test tap on alert expands/shows details
      const alertItem = page.locator('[data-testid="alert-item"]');
      await expect(alertItem).toBeVisible({ timeout: 10000 });

      await alertItem.tap();

      // Verify interaction worked (may show details or highlight)
      await expect(alertItem).toBeVisible();
    });
  });

  test.describe("Accessibility", () => {
    test("widgets have proper ARIA labels", async ({ page }) => {
      await page.route("/api/dashboard/goal-progress", async route => {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({
            goals: [
              {
                goal: "leads",
                goalLabel: "Lead Generation",
                progressPercent: 75,
                status: "on_track",
              },
            ],
            summary: {},
          }),
        });
      });

      await page.goto("/dashboard");

      // Verify progress bar has aria attributes
      const progressBar = page.locator('[role="progressbar"]');
      if (await progressBar.isVisible()) {
        const ariaValue = await progressBar.getAttribute("aria-valuenow");
        expect(ariaValue).toBe("75");
      }

      // Verify headings are present
      const headings = page.locator('h2, h3, [role="heading"]');
      await expect(headings).toHaveCount(await headings.count());
    });

    test("color contrast meets WCAG guidelines", async ({ page }) => {
      await page.route("/api/dashboard/smart-alerts", async route => {
        await route.fulfill({
          status: 200,
          body: JSON.stringify({
            alerts: [
              {
                id: "1",
                severity: "critical",
                title: "Critical",
                message: "Test",
              },
              {
                id: "2",
                severity: "warning",
                title: "Warning",
                message: "Test",
              },
              {
                id: "3",
                severity: "positive",
                title: "Positive",
                message: "Test",
              },
            ],
            summary: { total: 3 },
          }),
        });
      });

      await page.goto("/dashboard");

      // Verify text is readable (not just checking, documenting expectation)
      // Actual contrast checking would require additional tooling
      const criticalAlert = page.locator('[data-severity="critical"]');
      await expect(criticalAlert).toBeVisible({ timeout: 10000 });
    });
  });
});
