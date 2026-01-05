import { test, expect } from "@playwright/test";

/**
 * E2E Tests: Upload Flow
 *
 * Tests the complete CSV upload workflow including:
 * - File selection and validation
 * - Organization selection
 * - Upload progress indication
 * - Success/error handling
 */

test.describe("CSV Upload Flow", () => {
  test("User can upload a valid CSV file and see success", async ({ page }) => {
    // Navigate to homepage
    await page.goto("/");

    // Wait for page to load
    await expect(page.locator("h1")).toContainText(/FunnelLIFT|Marketing/i);

    // Mock the upload API response
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_123",
            clientName: "Test Organization",
            metrics: {
              spend: 1000,
              impressions: 50000,
              clicks: 2500,
              leads: 100,
              conversions: 25,
            },
            forecasting: {
              predictions: [{ metric: "leads", value: 120, confidence: 0.85 }],
            },
          },
        }),
      });
    });

    // Create mock CSV file content
    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Test Campaign,100.00,5000,250,10,2
2025-01-02,Test Campaign,120.00,6000,300,12,3`;

    // Look for file input (may be hidden with drag-drop overlay)
    const fileInput = page.locator('input[type="file"]');

    // Create a temporary file-like object
    await fileInput.setInputFiles({
      name: "test-data.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    // Verify file was selected
    await expect(page.getByText(/test-data\.csv|Selected file/i)).toBeVisible({
      timeout: 5000,
    });

    // Check if organization selector is present (Clerk integration)
    const orgSelector = page.locator("text=/organization/i").first();
    if (await orgSelector.isVisible()) {
      // Organization should be pre-selected or allow selection
      await expect(
        page.locator("text=/Test Organization|No organization/i")
      ).toBeVisible();
    }

    // Click upload button
    const uploadButton = page.getByRole("button", {
      name: /Upload|Generate|Analyze/i,
    });
    await expect(uploadButton).toBeVisible();
    await uploadButton.click();

    // Wait for upload to complete
    await expect(
      page.getByText(/Success|Report generated|Analysis complete/i)
    ).toBeVisible({
      timeout: 30000,
    });

    // Verify results are displayed
    await expect(
      page.locator(
        '[data-testid="report-results"], .report-container, #results'
      )
    ).toBeVisible({
      timeout: 10000,
    });
  });

  test("Upload fails gracefully with invalid CSV format", async ({ page }) => {
    await page.goto("/");

    // Mock API to return validation error
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Invalid CSV format",
          message: "Missing required columns: Spend, Clicks",
        }),
      });
    });

    // Upload invalid CSV
    const invalidCsv = `Date,Campaign
2025-01-01,Test`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "invalid.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(invalidCsv),
    });

    // Click upload
    const uploadButton = page.getByRole("button", {
      name: /Upload|Generate|Analyze/i,
    });
    await uploadButton.click();

    // Verify error message is displayed
    await expect(
      page.getByText(/Invalid CSV|Missing required columns|Error/i)
    ).toBeVisible({
      timeout: 10000,
    });

    // Verify no results are shown
    await expect(
      page.locator('[data-testid="report-results"]')
    ).not.toBeVisible();
  });

  test("Upload fails with missing or extra columns", async ({ page }) => {
    await page.goto("/");

    // Mock API to return validation error
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Invalid CSV format",
          message: "Missing required columns: Spend, Clicks",
        }),
      });
    });

    // Upload invalid CSV
    const invalidCsv = `Date,Campaign,Impressions,Leads,Conversions,ExtraColumn
2025-01-01,Test,5000,10,2,extra`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "invalid-columns.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(invalidCsv),
    });

    // Click upload
    const uploadButton = page.getByRole("button", {
      name: /Upload|Generate|Analyze/i,
    });
    await uploadButton.click();

    // Verify error message is displayed
    await expect(
      page.getByText(/Invalid CSV|Missing required columns|Error/i)
    ).toBeVisible({
      timeout: 10000,
    });
  });

  test("Upload fails with invalid data types", async ({ page }) => {
    await page.goto("/");

    // Mock API to return validation error
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Invalid data type",
          message: "Spend column must be a number",
        }),
      });
    });

    // Upload invalid CSV
    const invalidCsv = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Test,not-a-number,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "invalid-types.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(invalidCsv),
    });

    // Click upload
    const uploadButton = page.getByRole("button", {
      name: /Upload|Generate|Analyze/i,
    });
    await uploadButton.click();

    // Verify error message is displayed
    await expect(
      page.getByText(/Invalid data type|Spend column must be a number|Error/i)
    ).toBeVisible({
      timeout: 10000,
    });
  });

  test("Upload requires organization selection", async ({ page }) => {
    await page.goto("/");

    // Create valid CSV
    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Test,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    // Upload button should be disabled if no organization selected
    const uploadButton = page.getByRole("button", {
      name: /Upload|Generate|Analyze/i,
    });

    // Check if organization is required
    const noOrgWarning = page.getByText(
      /select an organization|organization required/i
    );
    if (await noOrgWarning.isVisible()) {
      // Verify button is disabled
      await expect(uploadButton).toBeDisabled();
    }
  });

  test("Drag and drop upload works", async ({ page }) => {
    await page.goto("/");

    // Mock successful upload
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: { id: "report_456", clientName: "Drag Drop Org" },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Drag Test,200,10000,500,20,5`;

    // Find drag-drop zone
    const dropZone = page
      .locator('[data-testid="file-drop-zone"], .drop-zone, .file-upload-area')
      .first();

    // If drop zone exists, simulate drag and drop
    if (await dropZone.isVisible()) {
      // Create DataTransfer with file
      const dataTransfer = await page.evaluateHandle(content => {
        const dt = new DataTransfer();
        const file = new File([content], "drag-drop.csv", { type: "text/csv" });
        dt.items.add(file);
        return dt;
      }, csvContent);

      // Trigger drop event
      await dropZone.dispatchEvent("drop", { dataTransfer });

      // Verify file was added
      await expect(page.getByText(/drag-drop\.csv|File added/i)).toBeVisible({
        timeout: 5000,
      });
    }
  });

  test("Upload shows progress indicator", async ({ page }) => {
    await page.goto("/");

    // Mock slow upload with delay
    await page.route("/api/generate-report", async route => {
      await new Promise(resolve => setTimeout(resolve, 2000));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: { id: "report_789" },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Progress Test,150,7500,375,15,4`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "progress-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    const uploadButton = page.getByRole("button", {
      name: /Upload|Generate|Analyze/i,
    });
    await uploadButton.click();

    // Verify progress/loading indicator appears
    await expect(
      page.locator(
        '[data-testid="upload-progress"], .loading, .spinner, button:has-text("Processing")'
      )
    ).toBeVisible({ timeout: 1000 });

    // Wait for completion
    await expect(page.getByText(/Success|complete/i)).toBeVisible({
      timeout: 10000,
    });
  });
});
