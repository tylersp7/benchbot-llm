/**
 * Custom Jest environment that extends jest-environment-jsdom
 * and adds clipboard mock before any modules are loaded.
 *
 * This is required because @testing-library/user-event v14+ runs
 * clipboard initialization at module load time.
 */

const JsdomEnvironment = require("jest-environment-jsdom").default;

class JsdomEnvironmentWithClipboard extends JsdomEnvironment {
  constructor(config, context) {
    super(config, context);

    // Add clipboard mock to navigator immediately after jsdom is created
    // This happens BEFORE any test modules are loaded
    if (this.global.window && this.global.window.navigator) {
      if (!this.global.window.navigator.clipboard) {
        Object.defineProperty(this.global.window.navigator, "clipboard", {
          value: {
            writeText: () => Promise.resolve(undefined),
            readText: () => Promise.resolve(""),
            write: () => Promise.resolve(undefined),
            read: () => Promise.resolve([]),
          },
          writable: true,
          configurable: true,
        });
      }
    }
  }
}

module.exports = JsdomEnvironmentWithClipboard;
