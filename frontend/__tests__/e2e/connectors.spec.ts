import { test, expect } from "@playwright/test";

test.describe("Connectors page", () => {
  test("shows provider cards", async ({ page }) => {
    await page.goto("/connectors");
    await expect(page.getByText("Connect Data Sources")).toBeVisible();
    await expect(page.getByText(/Google Analytics/)).toBeVisible();
    await expect(page.getByText(/Google Ads/)).toBeVisible();
    await expect(page.getByText(/Meta Ads/)).toBeVisible();
    await expect(page.getByText(/LinkedIn Ads/)).toBeVisible();
    await expect(page.getByText(/TikTok Ads/)).toBeVisible();
  });
});
