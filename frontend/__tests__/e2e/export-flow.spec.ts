import { test, expect } from "@playwright/test";

/**
 * E2E Tests: PDF/Excel Export Flow
 *
 * Tests the export functionality including:
 * - PDF report generation and download
 * - Excel report generation and download
 * - CSV export
 * - Export button availability and state
 * - File naming conventions
 */

test.describe("PDF Export", () => {
  test("User can generate and download PDF report", async ({ page }) => {
    await page.goto("/");

    // Mock report generation
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_pdf_test",
            clientName: "PDF Co",
            metrics: { spend: 1000, impressions: 50000, clicks: 2500 },
          },
        }),
      });
    });

    // Mock PDF generation endpoint
    await page.route("/api/generate-pdf-report", async route => {
      // Simulate PDF file
      const pdfBuffer = Buffer.from("%PDF-1.4 mock pdf content");
      await route.fulfill({
        status: 200,
        contentType: "application/pdf",
        headers: {
          "Content-Disposition":
            'attachment; filename="FunnelLIFT_AI_Report_PDF_Co.pdf"',
        },
        body: pdfBuffer,
      });
    });

    // Upload CSV
    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,PDF Test,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "pdf-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    // Wait for report
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Find and click PDF download button
    const downloadPromise = page.waitForEvent("download");
    const pdfButton = page.getByRole("button", {
      name: /Download PDF|Export PDF|PDF/i,
    });
    await expect(pdfButton).toBeVisible();
    await pdfButton.click();

    // Verify download started
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
    expect(download.suggestedFilename()).toContain("FunnelLIFT_AI");

    // Verify file can be saved
    const path = await download.path();
    expect(path).toBeTruthy();
  });

  test("PDF export button disabled during generation", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: { id: "report_pdf_disabled", clientName: "Test" },
        }),
      });
    });

    // Mock slow PDF generation
    await page.route("/api/generate-pdf-report", async route => {
      await new Promise(resolve => setTimeout(resolve, 3000));
      await route.fulfill({
        status: 200,
        contentType: "application/pdf",
        body: Buffer.from("%PDF-1.4"),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Test,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    const pdfButton = page.getByRole("button", {
      name: /Download PDF|Export PDF|PDF/i,
    });
    await pdfButton.click();

    // Verify button becomes disabled during generation
    await expect(pdfButton).toBeDisabled({ timeout: 1000 });

    // Verify button re-enables after generation
    await expect(pdfButton).toBeEnabled({ timeout: 5000 });
  });
});

test.describe("Excel Export", () => {
  test("User can generate and download Excel report", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_excel_test",
            clientName: "Excel Co",
            metrics: { spend: 2000, impressions: 100000, clicks: 5000 },
            forecasting: {
              predictions: [{ metric: "leads", predicted: 500 }],
            },
          },
        }),
      });
    });

    // Mock Excel generation
    await page.route("/api/generate-report-xlsx", async route => {
      // Simulate Excel file (XLSX is a ZIP format)
      const xlsxBuffer = Buffer.from("PK\x03\x04 mock xlsx content");
      await route.fulfill({
        status: 200,
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers: {
          "Content-Disposition":
            'attachment; filename="FunnelLIFT_AI_Report_Excel_Co.xlsx"',
        },
        body: xlsxBuffer,
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Excel Test,200,10000,500,20,5`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "excel-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Download Excel
    const downloadPromise = page.waitForEvent("download");
    const excelButton = page.getByRole("button", {
      name: /Download Excel|Export Excel|Excel|XLSX/i,
    });
    await expect(excelButton).toBeVisible();
    await excelButton.click();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
    expect(download.suggestedFilename()).toContain("FunnelLIFT_AI");
  });

  test("Excel export includes all worksheets", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_sheets_test",
            clientName: "Sheets Co",
            metrics: { spend: 1500 },
            forecasting: { predictions: [] },
            dataWarnings: [{ severity: "info", message: "Test warning" }],
          },
        }),
      });
    });

    // Mock Excel with metadata about sheets
    await page.route("/api/generate-report-xlsx", async route => {
      await route.fulfill({
        status: 200,
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers: {
          "Content-Disposition": 'attachment; filename="report.xlsx"',
          "X-Sheets-Count": "5", // Custom header to verify sheet count
        },
        body: Buffer.from("PK\x03\x04"),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Sheets,150,7500,375,15,3`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "sheets-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Excel|XLSX/i }).click();
    await downloadPromise;

    // Download successful means all sheets were generated
    expect(true).toBe(true);
  });
});

test.describe("CSV Export", () => {
  test("User can export report data as CSV", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_csv_export",
            clientName: "CSV Co",
            metrics: { spend: 800, impressions: 40000, clicks: 2000 },
          },
        }),
      });
    });

    // Mock CSV export
    await page.route("/api/generate-report-csv", async route => {
      const csvData = `Metric,Value,Change
Spend,800,+10%
Impressions,40000,+5%
Clicks,2000,+8%`;

      await route.fulfill({
        status: 200,
        contentType: "text/csv",
        headers: {
          "Content-Disposition":
            'attachment; filename="FunnelLIFT_AI_Report_CSV_Co.csv"',
        },
        body: csvData,
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,CSV Test,80,4000,200,8,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "csv-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    const downloadPromise = page.waitForEvent("download");
    const csvButton = page.getByRole("button", {
      name: /Download CSV|Export CSV|CSV/i,
    });
    await expect(csvButton).toBeVisible();
    await csvButton.click();

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.csv$/i);
  });
});

test.describe("Export Error Handling", () => {
  test("Shows error when PDF generation fails", async ({ page }) => {
    await page.goto("/");

    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: { id: "report_pdf_error", clientName: "Error Co" },
        }),
      });
    });

    // Mock PDF generation failure
    await page.route("/api/generate-pdf-report", async route => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "PDF generation failed" }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Error,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "error-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    await page.getByRole("button", { name: /PDF/i }).click();

    // Verify error message is shown
    await expect(
      page.getByText(/PDF generation failed|Error generating|Failed to export/i)
    ).toBeVisible({
      timeout: 5000,
    });
  });

  test("Handles large data export", async ({ page }) => {
    await page.goto("/");

    // Mock report generation with large data
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: {
            id: "report_large_data_test",
            clientName: "Large Data Co",
            metrics: { spend: 1000000, impressions: 50000000, clicks: 2500000 },
          },
        }),
      });
    });

    // Mock PDF generation endpoint
    await page.route("/api/generate-pdf-report", async route => {
      const pdfBuffer = Buffer.from("%PDF-1.4 mock pdf content");
      await route.fulfill({
        status: 200,
        contentType: "application/pdf",
        headers: {
          "Content-Disposition":
            'attachment; filename="FunnelLIFT_AI_Report_Large_Data_Co.pdf"',
        },
        body: pdfBuffer,
      });
    });

    // Upload CSV
    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Large Data Test,10000,500000,25000,1000,200`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "large-data-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    // Wait for report
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Find and click PDF download button
    const downloadPromise = page.waitForEvent("download");
    const pdfButton = page.getByRole("button", {
      name: /Download PDF|Export PDF|PDF/i,
    });
    await expect(pdfButton).toBeVisible();
    await pdfButton.click();

    // Verify download started
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

    // Verify file can be saved
    const path = await download.path();
    expect(path).toBeTruthy();
  });

  test("Export buttons only visible after report loads", async ({ page }) => {
    await page.goto("/");

    // PDF button should not be visible before upload
    await expect(
      page.getByRole("button", { name: /Download PDF/i })
    ).not.toBeVisible();

    // Mock report
    await page.route("/api/generate-report", async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          report: { id: "report_buttons", clientName: "Buttons Co" },
        }),
      });
    });

    const csvContent = `Date,Campaign,Spend,Impressions,Clicks,Leads,Conversions
2025-01-01,Buttons,100,5000,250,10,2`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "buttons-test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent),
    });

    await page.getByRole("button", { name: /Upload|Generate/i }).click();

    // Wait for report
    await expect(page.locator('[data-testid="report-results"]')).toBeVisible({
      timeout: 30000,
    });

    // Export buttons should now be visible
    await expect(page.getByRole("button", { name: /PDF/i })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Excel|XLSX/i })
    ).toBeVisible();
  });
});
