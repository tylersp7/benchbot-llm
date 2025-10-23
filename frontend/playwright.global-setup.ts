/**
 * Playwright Global Setup
 *
 * Runs once before all test workers start.
 * Used for:
 * - Creating test database schemas
 * - Setting up test data
 * - Initializing external services
 * - Creating auth directories
 */

import { mkdir } from "fs/promises";
import path from "path";

async function globalSetup() {
  console.log("[Playwright] Running global setup...");

  // Create auth directory for storing authentication state
  const authDir = path.join(__dirname, "playwright", ".auth");
  await mkdir(authDir, { recursive: true });

  // Initialize test environment
  const testEnv = process.env.NODE_ENV || "test";
  console.log(`[Playwright] Test environment: ${testEnv}`);

  // Setup complete
  console.log("[Playwright] Global setup complete");
}

export default globalSetup;
