import { test, expect } from "@playwright/test";

test.describe("Admin job retry flow", () => {
  test("Admin can retry a failed job and see status updates", async ({ page }) => {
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

    await page.route(new RegExp(`/api/admin/jobs/${jobId}/retry`), async route => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, jobId }),
      });
    });

    await page.goto("/admin");

    await expect(page.getByText(`${jobKind} • error`)).toBeVisible();
    await expect(page.getByRole("button", { name: /Retry/ })).toBeVisible();

    const retryPromise = page.waitForResponse(resp =>
      resp.url().includes(`/api/admin/jobs/${jobId}/retry`) && resp.request().method() === "POST"
    );
    await page.getByRole("button", { name: /Retry/ }).click();
    await retryPromise;

    await expect(page.getByText(`${jobKind} • queued`)).toBeVisible();

    // Trigger another revalidation to reach success state
    await page.getByRole("button", { name: /Refresh/ }).click();

    await expect(page.getByText(`${jobKind} • success`)).toBeVisible();
  });
});
