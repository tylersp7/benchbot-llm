/**
 * Audio Summary API Tests
 *
 * Tests for the TTS audio summary generation endpoint.
 * Note: Full TTS generation is integration-tested separately due to OpenAI API dependency.
 */

import { createMocks } from "node-mocks-http";

// Mock dependencies before importing handler
jest.mock("@/lib/server/auth", () => ({
  requireAuthOrg: jest.fn().mockResolvedValue({
    orgId: "test-org-123",
    userId: "test-user-456",
  }),
}));

const mockDbResults: unknown[] = [];
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(
    (callback: (client: { query: jest.Mock }) => Promise<unknown>) => {
      const mockClient = {
        query: jest.fn().mockImplementation(() => {
          return mockDbResults.shift() || { rows: [] };
        }),
      };
      return callback(mockClient);
    }
  ),
}));

jest.mock("@/lib/logger", () => ({
  createLogger: () => ({
    info: jest.fn(),
    error: jest.fn(),
    setContext: jest.fn(),
  }),
}));

// Mock OpenAI
jest.mock("openai", () => ({
  default: jest.fn().mockImplementation(() => ({
    audio: {
      speech: {
        create: jest.fn().mockResolvedValue({
          arrayBuffer: async () => new ArrayBuffer(1000),
        }),
      },
    },
  })),
}));

import handler from "../../../pages/api/audio-summary";

describe("POST /api/audio-summary validation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
    process.env.OPENAI_API_KEY = "test-key";
  });

  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  it("rejects invalid voice", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: { voice: "invalid-voice" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = res._getJSONData();
    expect(data.error).toContain("Invalid voice");
  });

  it("rejects speed below minimum", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: { speed: 0.1 }, // Min is 0.25
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = res._getJSONData();
    expect(data.error).toContain("Speed must be between");
  });

  it("rejects speed above maximum", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: { speed: 5.0 }, // Max is 4.0
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    const data = res._getJSONData();
    expect(data.error).toContain("Speed must be between");
  });

  it("returns 500 if OpenAI key not configured", async () => {
    delete process.env.OPENAI_API_KEY;

    const { req, res } = createMocks({
      method: "POST",
      body: {},
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(500);
    const data = res._getJSONData();
    expect(data.error).toContain("TTS service not configured");
  });
});

describe("GET /api/audio-summary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
  });

  it("returns recent audio summaries", async () => {
    mockDbResults.push({
      rows: [
        {
          id: "summary-001",
          summary_type: "dashboard",
          text_content: "Weekly summary...",
          voice: "nova",
          speed: 1.0,
          status: "ready",
          created_at: "2024-01-15T10:00:00Z",
          completed_at: "2024-01-15T10:00:05Z",
          audio_duration_seconds: 45,
        },
        {
          id: "summary-002",
          summary_type: "dashboard",
          text_content: "Another summary...",
          voice: "alloy",
          speed: 1.25,
          status: "ready",
          created_at: "2024-01-14T10:00:00Z",
          completed_at: "2024-01-14T10:00:04Z",
          audio_duration_seconds: 38,
        },
      ],
    });

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(data.ok).toBe(true);
    expect(data.summaries).toHaveLength(2);
    expect(data.summaries[0].voice).toBe("nova");
  });

  it("returns empty array when no summaries exist", async () => {
    mockDbResults.push({ rows: [] });

    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(data.ok).toBe(true);
    expect(data.summaries).toHaveLength(0);
  });
});

describe("Method handling", () => {
  it("rejects unsupported methods", async () => {
    const { req, res } = createMocks({
      method: "DELETE",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    const data = res._getJSONData();
    expect(data.error).toContain("Method not allowed");
  });
});
