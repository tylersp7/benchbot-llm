// Unit test specific setup
const { jest } = require("@jest/globals");

// Mock Next.js modules
jest.mock("next/server", () => ({
  NextRequest: jest.fn(),
  NextResponse: {
    json: jest.fn(),
    redirect: jest.fn(),
  },
}));

// Mock crypto for consistent UUID generation in tests
jest.mock("crypto", () => ({
  randomUUID: jest.fn(() => "test-uuid-12345"),
}));

// Mock external services
jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: jest.fn().mockResolvedValue({ id: "test-email-id" }),
    },
  })),
}));

jest.mock("openai", () => ({
  OpenAI: jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn().mockResolvedValue({
          choices: [{ message: { content: "Mock AI response" } }],
        }),
      },
    },
  })),
}));

// Mock jsPDF
jest.mock("jspdf", () => {
  return jest.fn().mockImplementation(() => ({
    setFontSize: jest.fn(),
    setFont: jest.fn(),
    text: jest.fn(),
    setFillColor: jest.fn(),
    rect: jest.fn(),
    setTextColor: jest.fn(),
    setDrawColor: jest.fn(),
    addPage: jest.fn(),
    splitTextToSize: jest.fn().mockReturnValue(["Line 1", "Line 2"]),
    output: jest.fn().mockReturnValue(Buffer.from("mock-pdf-data")),
  }));
});

// Custom matchers for unit tests
expect.extend({
  toBeValidLogEntry(received) {
    const required = ["level", "message", "correlationId", "timestamp"];
    const missing = required.filter(field => !(field in received));

    if (missing.length > 0) {
      return {
        message: () =>
          `Expected valid log entry, missing fields: ${missing.join(", ")}`,
        pass: false,
      };
    }

    return {
      message: () => "Expected invalid log entry",
      pass: true,
    };
  },

  toBeWithinPerformanceThreshold(received, threshold) {
    const pass = received <= threshold;
    return {
      message: () =>
        `Expected ${received}ms to be ${pass ? "above" : "within"} ${threshold}ms threshold`,
      pass,
    };
  },
});

beforeEach(() => {
  // Reset all mocks before each test
  jest.clearAllMocks();

  // Reset process.memoryUsage for consistent testing
  process.memoryUsage = jest.fn().mockReturnValue({
    heapUsed: 50000000,
    heapTotal: 60000000,
    external: 10000000,
    rss: 70000000,
    arrayBuffers: 5000000,
  });
});
