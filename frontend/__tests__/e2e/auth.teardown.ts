/**
 * Playwright Authentication Teardown
 *
 * Runs after all tests to clean up authentication state.
 * Removes saved session files and cookies.
 */

import { test as teardown } from "@playwright/test";
import { unlink } from "fs/promises";
import path from "path";

const authFile = path.join(__dirname, "../../playwright/.auth/user.json");

teardown("cleanup auth", async () => {
  try {
    // Remove saved auth file
    await unlink(authFile);
    console.log("[Playwright] Auth cleanup complete");
  } catch (error) {
    // File may not exist, which is fine
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("[Playwright] Auth cleanup warning:", error);
    }
  }
});
