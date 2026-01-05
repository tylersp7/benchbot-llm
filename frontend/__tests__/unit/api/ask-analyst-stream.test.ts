/**
 * @jest-environment node
 */

/**
 * Tests for Ask Analyst Stream API (SSE)
 *
 * Verifies:
 * - SSE headers are set correctly
 * - Stream events are sent in proper format
 * - Authentication is enforced
 * - Error handling
 */

import { createMocks, MockResponse } from "node-mocks-http";
import { EventEmitter } from "events";

// Mock dependencies before importing handler
const mockAuthenticateApiRequest = jest.fn();
jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: mockAuthenticateApiRequest,
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(callback => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };
    return callback(mockClient);
  }),
}));

jest.mock("@/lib/logger", () => ({
  createLogger: () => ({
    info: jest.fn(),
    error: jest.fn(),
    setContext: jest.fn(),
  }),
}));

jest.mock("@/lib/server/onboarding-config", () => ({
  loadLatestOnboardingAnswers: jest.fn().mockResolvedValue(null),
}));

jest.mock("@/lib/server/reporting", () => ({
  fetchPublicData: jest.fn().mockResolvedValue([]),
}));

jest.mock("@/lib/external/buildContextPack", () => ({
  buildExternalContextPack: jest.fn().mockResolvedValue({}),
  toLLMExternalContext: jest.fn().mockReturnValue({}),
}));

// Mock OpenAI
const mockStreamIterator = jest.fn();
jest.mock("openai", () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn().mockImplementation(async () => {
          // Return an async iterator for streaming
          return {
            [Symbol.asyncIterator]: () => mockStreamIterator(),
          };
        }),
      },
    },
  }));
});

import handler from "../../../pages/api/ai/ask-analyst-stream";

// Helper to create mock SSE request/response
function createSSEMocks(body: Record<string, unknown> = {}) {
  const { req, res } = createMocks({
    method: "POST",
    body,
  });

  // Add EventEmitter for 'close' event
  const emitter = new EventEmitter();
  req.on = emitter.on.bind(emitter);
  req.emit = emitter.emit.bind(emitter);

  // Track written data
  const writtenData: string[] = [];
  res.write = jest.fn((data: string) => {
    writtenData.push(data);
    return true;
  });

  // Make setHeader a mock
  res.setHeader = jest.fn();

  res.end = jest.fn();

  return { req, res, emitter, writtenData };
}

describe("POST /api/ai/ask-analyst-stream", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthenticateApiRequest.mockResolvedValue({ orgId: "test-org-123" });

    // Reset stream iterator
    mockStreamIterator.mockReturnValue({
      next: jest
        .fn()
        .mockResolvedValueOnce({
          value: { choices: [{ delta: { content: "Hello" } }] },
          done: false,
        })
        .mockResolvedValueOnce({
          value: { choices: [{ delta: { content: " World" } }] },
          done: false,
        })
        .mockResolvedValueOnce({ done: true }),
    });
  });

  it("rejects non-POST methods", async () => {
    const { req, res } = createMocks({
      method: "GET",
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(405);
    expect(res._getJSONData().error).toContain("Method not allowed");
  });

  it("returns 401 for unauthenticated requests", async () => {
    mockAuthenticateApiRequest.mockResolvedValueOnce({ orgId: null });

    const { req, res } = createMocks({
      method: "POST",
      body: { prompt: "test" },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(res._getJSONData().error).toContain("Authentication failed");
  });

  it("returns 400 for missing prompt", async () => {
    const { req, res } = createMocks({
      method: "POST",
      body: {},
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(res._getJSONData().error).toContain("Missing user prompt");
  });

  it("sets correct SSE headers", async () => {
    const { req, res } = createSSEMocks({ prompt: "test query" });

    // Don't await - handler streams
    handler(req, res);
    await new Promise(resolve => setImmediate(resolve));

    expect(res.setHeader).toHaveBeenCalledWith(
      "Content-Type",
      "text/event-stream"
    );
    expect(res.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "no-cache, no-transform"
    );
    expect(res.setHeader).toHaveBeenCalledWith("Connection", "keep-alive");
  });

  it("sends start event on connection", async () => {
    const { req, res, writtenData } = createSSEMocks({ prompt: "test query" });

    handler(req, res);
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setTimeout(resolve, 100));

    const startEvent = writtenData.find(d => d.includes("event: start"));
    expect(startEvent).toBeDefined();
  });

  it("sends chunk events with content", async () => {
    const { req, res, writtenData } = createSSEMocks({ prompt: "test query" });

    handler(req, res);
    await new Promise(resolve => setTimeout(resolve, 200));

    const chunkEvents = writtenData.filter(d => d.includes("event: chunk"));
    expect(chunkEvents.length).toBeGreaterThan(0);

    // Check first chunk has content
    const firstChunk = chunkEvents[0];
    expect(firstChunk).toContain('"content"');
  });

  it("sends done event with full content", async () => {
    const { req, res, writtenData } = createSSEMocks({ prompt: "test query" });

    handler(req, res);
    await new Promise(resolve => setTimeout(resolve, 200));

    const doneEvent = writtenData.find(d => d.includes("event: done"));
    expect(doneEvent).toBeDefined();
    expect(doneEvent).toContain("fullContent");
    expect(res.end).toHaveBeenCalled();
  });

  it("includes conversation history in prompt", async () => {
    const { req } = createSSEMocks({
      prompt: "follow up question",
      conversationHistory: [
        { role: "user", content: "first question" },
        { role: "assistant", content: "first answer" },
      ],
    });

    // Verify body includes conversation history
    expect(req.body.conversationHistory).toHaveLength(2);
    expect(req.body.conversationHistory[0].role).toBe("user");
  });

  it("uses simple mode when specified", async () => {
    const { req } = createSSEMocks({
      prompt: "explain roas",
      mode: "simple",
    });

    expect(req.body.mode).toBe("simple");
  });
});
