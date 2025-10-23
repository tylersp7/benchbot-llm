/**
 * Playwright Global Teardown
 *
 * Runs once after all test workers complete.
 * Used for:
 * - Cleaning up test data
 * - Closing database connections
 * - Shutting down external services
 * - Generating final reports
 */

async function globalTeardown() {
  console.log("[Playwright] Running global teardown...");

  // Cleanup test environment
  console.log("[Playwright] Cleaning up test environment");

  // Close any persistent connections
  // (Database connections, external service connections, etc.)

  // Generate final test summary if needed
  const totalTests = process.env.PLAYWRIGHT_TEST_COUNT || "unknown";
  console.log(`[Playwright] Completed ${totalTests} tests`);

  // Teardown complete
  console.log("[Playwright] Global teardown complete");
}

export default globalTeardown;
