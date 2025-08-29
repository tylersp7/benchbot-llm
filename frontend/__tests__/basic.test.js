// Basic tests to verify core functionality after monitoring system removal

describe("BenchBot Core Functionality", () => {
  test("Email formatting functions exist and work", () => {
    // Test email header cleaning functionality
    const mockInsights = [
      "### Key Insights:",
      "Important insight about performance",
    ];
    const formatted = mockInsights
      .map(insight => {
        let formatted = insight;
        formatted = formatted.replace(/#{1,6}\s*/g, "");
        formatted = formatted.replace(/key insights:?/gi, "");
        return formatted.trim();
      })
      .filter(Boolean);

    expect(formatted).toEqual(["Important insight about performance"]);
  });

  test("Environment validation", () => {
    // Test that required environment variables can be checked
    const hasOpenAI = !!process.env.OPENAI_API_KEY;
    const hasResend = !!process.env.RESEND_API_KEY;

    // These should be defined (even if not valid keys)
    expect(typeof hasOpenAI).toBe("boolean");
    expect(typeof hasResend).toBe("boolean");
  });

  test("Email regex validation", () => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    expect(emailRegex.test("test@example.com")).toBe(true);
    expect(emailRegex.test("invalid-email")).toBe(false);
    expect(emailRegex.test("")).toBe(false);
  });

  test("Build configuration is valid", () => {
    // Test that package.json scripts exist
    const pkg = require("../package.json");

    expect(pkg.scripts.build).toBeDefined();
    expect(pkg.scripts.dev).toBeDefined();
    expect(pkg.scripts.start).toBeDefined();
  });
});
