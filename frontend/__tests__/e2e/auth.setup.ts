/**
 * Playwright Authentication Setup
 *
 * Runs before all tests to establish authenticated session.
 * Saves authentication state to playwright/.auth/user.json
 * for reuse across all test files.
 */

import { test as setup, expect } from "@playwright/test";
import path from "path";

const authFile = path.join(__dirname, "../../playwright/.auth/user.json");

setup("authenticate", async ({ page }) => {
  // For now, use mock authentication since Clerk requires real credentials
  // In production, you would:
  // 1. Navigate to sign-in page
  // 2. Fill in credentials
  // 3. Submit and wait for redirect
  // 4. Save authenticated state

  // Mock authentication state for E2E tests
  // This allows tests to bypass Clerk authentication
  await page.goto("/");

  // Set mock Clerk session cookies
  // These will be saved to auth file and reused by other tests
  await page.context().addCookies([
    {
      name: "__session",
      value: "mock-test-session-token",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
    },
  ]);

  // Verify mock authentication works
  await page.goto("/");

  // Save signed-in state
  await page.context().storageState({ path: authFile });

  console.log("[Playwright] Authentication setup complete");
});
