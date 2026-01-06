import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright Configuration for BenchBot E2E Tests
 *
 * Comprehensive browser testing configuration with parallel execution,
 * visual regression testing, and mobile device simulation
 */
export default defineConfig({
  // Test directory
  testDir: "./__tests__/e2e",

  // Run tests in files in parallel
  fullyParallel: true,

  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,

  // Retry on CI only
  retries: process.env.CI ? 2 : 0,

  // Opt out of parallel tests on CI
  workers: process.env.CI ? "50%" : undefined,

  // Reporter to use
  reporter: [
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["json", { outputFile: "test-results/results.json" }],
    ["junit", { outputFile: "test-results/junit.xml" }],
    ...(process.env.CI ? [["github"] as const] : [["list"] as const]),
  ],

  // Shared settings for all tests
  use: {
    // Base URL to use in actions like `await page.goto('/')`
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",

    // Collect trace when retrying the failed test
    trace: "on-first-retry",

    // Take screenshot on failure
    screenshot: "only-on-failure",

    // Record video on failure
    video: "retain-on-failure",

    // Global timeout for each action
    actionTimeout: 10000,

    // Global timeout for navigation
    navigationTimeout: 30000,
  },

  // Global test timeout
  timeout: 60000,

  // Expect timeout
  expect: {
    // Maximum time expect() should wait for the condition to be met
    timeout: 10000,

    // Threshold for visual comparisons
    toHaveScreenshot: {
      threshold: 0.2,
    },

    toMatchSnapshot: {
      threshold: 0.2,
    },
  },

  // Test projects for different browsers and devices
  projects: [
    {
      name: "setup",
      testMatch: /.*\.setup\.ts/,
      teardown: "teardown",
    },
    {
      name: "teardown",
      testMatch: /.*\.teardown\.ts/,
    },

    // Desktop Browsers
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Use prepared auth state
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },

    // Mobile devices
    {
      name: "Mobile Chrome",
      use: {
        ...devices["Pixel 5"],
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },
    {
      name: "Mobile Safari",
      use: {
        ...devices["iPhone 12"],
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },

    // Tablet devices
    {
      name: "iPad",
      use: {
        ...devices["iPad Pro"],
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },

    // Performance testing project
    {
      name: "performance",
      testMatch: /.*performance.*\.test\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        // Specific settings for performance tests
        launchOptions: {
          args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--memory-pressure-off",
          ],
        },
      },
      timeout: 120000, // Longer timeout for performance tests
    },

    // Visual regression testing
    {
      name: "visual-regression",
      testMatch: /.*visual.*\.test\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        // Consistent settings for visual tests
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      },
    },
  ],

  // Web server configuration
  webServer: process.env.CI
    ? undefined
    : {
        command:
          "NEXT_PUBLIC_E2E_BYPASS_AUTH=true npm run dev -- --hostname 127.0.0.1 --port 3000",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
      },

  // Global setup and teardown
  globalSetup: require.resolve("./playwright.global-setup.ts"),
  globalTeardown: require.resolve("./playwright.global-teardown.ts"),

  // Output directory for test artifacts
  outputDir: "test-results/playwright-artifacts",
});
