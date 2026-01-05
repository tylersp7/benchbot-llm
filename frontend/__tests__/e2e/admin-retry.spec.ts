import { test, expect } from "@playwright/test";

test.describe("Admin job retry flow", () => {
  test("Admin can retry a failed job and see status updates", async ({
    page,
  }) => {
    const jobId = "job_e2e";
    const jobKind = "report_export";
    const jobStates = ["error", "queued", "success"];
    let fetchCount = 0;

    await page.route(/\/api\/admin\/jobs/, async route => {
      const state = jobStates[Math.min(fetchCount, jobStates.length - 1)];
      fetchCount += 1;

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jobs: [
            {
              id: jobId,
              kind: jobKind,
              status: state,
              refId: "report:123",
              errorMessage: state === "error" ? "PDF generation failed" : null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    await page.route(
      new RegExp(`/api/admin/jobs/${jobId}/retry`),
      async route => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true, jobId }),
        });
      }
    );

    await page.goto("/admin");

    await expect(page.getByText(`${jobKind} • error`)).toBeVisible();
    await expect(page.getByRole("button", { name: /Retry/ })).toBeVisible();

    const retryPromise = page.waitForResponse(
      resp =>
        resp.url().includes(`/api/admin/jobs/${jobId}/retry`) &&
        resp.request().method() === "POST"
    );
    await page.getByRole("button", { name: /Retry/ }).click();
    await retryPromise;

    await expect(page.getByText(`${jobKind} • queued`)).toBeVisible();

    // Trigger another revalidation to reach success state
    await page.getByRole("button", { name: /Refresh/ }).click();

    await expect(page.getByText(`${jobKind} • success`)).toBeVisible();
  });

  test("Artifact links are clickable and functional", async ({ page }) => {
    const jobId = "job_artifact_test";
    const reportId = "report:456";

    // Mock job with artifact links
    await page.route(/\/api\/admin\/jobs/, async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jobs: [
            {
              id: jobId,
              kind: "report_export",
              status: "success",
              refId: reportId,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              payload: {
                format: "pdf",
                artifactUrl: `/api/reports/${reportId}/download`,
              },
            },
          ],
        }),
      });
    });

    // Mock artifact download endpoint
    let downloadRequested = false;
    await page.route(/\/api\/reports\/.*\/download/, async route => {
      downloadRequested = true;
      await route.fulfill({
        status: 200,
        contentType: "application/pdf",
        body: Buffer.from("mock-pdf-content"),
        headers: {
          "Content-Disposition": `attachment; filename="report-${reportId}.pdf"`,
        },
      });
    });

    await page.goto("/admin");

    // Look for artifact link (could be a download button, link, etc.)
    const artifactLink = page
      .locator(`a[href*="${reportId}"], button:has-text("Download")`)
      .first();
    await expect(artifactLink).toBeVisible({ timeout: 5000 });

    // Click the artifact link
    await artifactLink.click();

    // Verify download was requested
    await page.waitForTimeout(500); // Give time for route to be called
    expect(downloadRequested).toBe(true);
  });

  test("Job status polling updates UI automatically", async ({ page }) => {
    const jobId = "job_polling_test";
    let pollCount = 0;
    const statusProgression = ["queued", "running", "success"];

    await page.route(/\/api\/admin\/jobs/, async route => {
      const currentStatus =
        statusProgression[Math.min(pollCount, statusProgression.length - 1)];
      pollCount += 1;

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jobs: [
            {
              id: jobId,
              kind: "ingest",
              status: currentStatus,
              refId: "upload:789",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    await page.goto("/admin");

    // Should start with queued status
    await expect(page.getByText(/ingest • queued/i)).toBeVisible();

    // Wait for auto-refresh to show running status
    await expect(page.getByText(/ingest • running/i)).toBeVisible({
      timeout: 10000,
    });

    // Wait for auto-refresh to show success status
    await expect(page.getByText(/ingest • success/i)).toBeVisible({
      timeout: 10000,
    });

    // Verify polling happened multiple times
    expect(pollCount).toBeGreaterThanOrEqual(3);
  });
});
