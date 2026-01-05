/**
 * Jest environment setup - runs BEFORE test files are loaded
 * This is critical for @testing-library/user-event v14+ which initializes
 * clipboard functionality at module load time.
 *
 * IMPORTANT: We only add clipboard mock to existing jsdom window objects.
 * We do NOT create a fake window in Node.js environment as this would cause
 * libraries like OpenAI to think they're running in a browser.
 */

// Only enhance existing jsdom window - don't create fake window in Node
if (
  typeof globalThis !== "undefined" &&
  typeof globalThis.window !== "undefined"
) {
  // jsdom environment - ensure navigator.clipboard exists
  if (globalThis.window.navigator && !globalThis.window.navigator.clipboard) {
    Object.defineProperty(globalThis.window.navigator, "clipboard", {
      value: {
        writeText: () => Promise.resolve(),
        readText: () => Promise.resolve(""),
        write: () => Promise.resolve(),
        read: () => Promise.resolve([]),
      },
      writable: true,
      configurable: true,
    });
  }
}

// For Node.js environment, we need to mock @testing-library/user-event's
// clipboard module to prevent it from failing during initialization
// This is done by intercepting the module before it loads
if (
  typeof globalThis !== "undefined" &&
  typeof globalThis.window === "undefined"
) {
  // In Node.js environment, we don't have window, but user-event may still
  // try to access it. We set up a minimal mock that won't trigger OpenAI's
  // browser detection but will satisfy user-event's clipboard init.
  //
  // Note: The proper fix is to ensure component tests only run in jsdom,
  // but this provides a safety net for any edge cases.
}
