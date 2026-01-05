/**
 * @jest-environment jsdom
 */

/**
 * Tests for useLlmStream Hook
 *
 * Verifies:
 * - Streaming state management
 * - SSE event parsing
 * - Error handling
 * - Abort functionality
 */

import { renderHook, act } from "@testing-library/react";
import { useLlmStream } from "../../../hooks/useLlmStream";

// Polyfill ReadableStream for jsdom
import {
  ReadableStream as NodeReadableStream,
  TextEncoder as NodeTextEncoder,
} from "stream/web";
if (typeof globalThis.ReadableStream === "undefined") {
  (globalThis as unknown as { ReadableStream: unknown }).ReadableStream =
    NodeReadableStream;
}
if (typeof globalThis.TextEncoder === "undefined") {
  (globalThis as unknown as { TextEncoder: unknown }).TextEncoder =
    NodeTextEncoder;
}

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Helper to create a mock ReadableStream
function createMockStream(chunks: string[]) {
  let index = 0;
  return new globalThis.ReadableStream({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(new globalThis.TextEncoder().encode(chunks[index]));
        index++;
      } else {
        controller.close();
      }
    },
  });
}

describe("useLlmStream", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("initializes with default state", () => {
    const { result } = renderHook(() => useLlmStream());

    expect(result.current.streamingContent).toBe("");
    expect(result.current.isStreaming).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.finalResponse).toBeNull();
  });

  it("sets isStreaming to true when starting", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      body: createMockStream([
        'event: start\ndata: {"timestamp":"2024-01-01"}\n\n',
        'event: done\ndata: {"fullContent":"test","timestamp":"2024-01-01"}\n\n',
      ]),
    });

    const { result } = renderHook(() => useLlmStream());

    act(() => {
      result.current.streamPrompt({ prompt: "test" });
    });

    expect(result.current.isStreaming).toBe(true);
  });

  it("accumulates streaming content from chunks", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      body: createMockStream([
        'event: start\ndata: {"timestamp":"2024-01-01"}\n\n',
        'event: chunk\ndata: {"content":"Hello"}\n\n',
        'event: chunk\ndata: {"content":" World"}\n\n',
        'event: done\ndata: {"fullContent":"Hello World","timestamp":"2024-01-01"}\n\n',
      ]),
    });

    const { result } = renderHook(() => useLlmStream());

    await act(async () => {
      await result.current.streamPrompt({ prompt: "test" });
    });

    expect(result.current.streamingContent).toBe("Hello World");
    expect(result.current.isStreaming).toBe(false);
  });

  it("sets finalResponse on completion", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      body: createMockStream([
        'event: done\ndata: {"fullContent":"Complete response","timestamp":"2024-01-01T00:00:00Z"}\n\n',
      ]),
    });

    const { result } = renderHook(() => useLlmStream());

    await act(async () => {
      await result.current.streamPrompt({ prompt: "test" });
    });

    expect(result.current.finalResponse).toEqual({
      content: "Complete response",
      timestamp: "2024-01-01T00:00:00Z",
    });
  });

  it("handles HTTP errors", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: "Server error" }),
    });

    const { result } = renderHook(() => useLlmStream());

    await act(async () => {
      await result.current.streamPrompt({ prompt: "test" });
    });

    expect(result.current.error).toBe("Server error");
    expect(result.current.isStreaming).toBe(false);
  });

  it("handles stream errors", async () => {
    // The hook treats 'error' event data as an Error thrown
    mockFetch.mockResolvedValueOnce({
      ok: true,
      body: createMockStream([
        'event: error\ndata: {"error":"Something went wrong"}\n\n',
      ]),
    });

    const { result } = renderHook(() => useLlmStream());

    await act(async () => {
      await result.current.streamPrompt({ prompt: "test" });
    });

    // Error events set the error state
    expect(result.current.error).toBe("Something went wrong");
    expect(result.current.isStreaming).toBe(false);
  });

  it("handles network errors", async () => {
    mockFetch.mockRejectedValueOnce(new Error("Network failure"));

    const { result } = renderHook(() => useLlmStream());

    await act(async () => {
      await result.current.streamPrompt({ prompt: "test" });
    });

    expect(result.current.error).toBe("Network failure");
    expect(result.current.isStreaming).toBe(false);
  });

  it("resets state correctly", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      body: createMockStream([
        'event: chunk\ndata: {"content":"test"}\n\n',
        'event: done\ndata: {"fullContent":"test","timestamp":"2024-01-01"}\n\n',
      ]),
    });

    const { result } = renderHook(() => useLlmStream());

    await act(async () => {
      await result.current.streamPrompt({ prompt: "test" });
    });

    expect(result.current.streamingContent).toBe("test");

    act(() => {
      result.current.reset();
    });

    expect(result.current.streamingContent).toBe("");
    expect(result.current.finalResponse).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("sends correct request body", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      body: createMockStream([
        'event: done\ndata: {"fullContent":"test","timestamp":"2024-01-01"}\n\n',
      ]),
    });

    const { result } = renderHook(() => useLlmStream());

    await act(async () => {
      await result.current.streamPrompt({
        prompt: "test prompt",
        mode: "simple",
        conversationHistory: [{ role: "user", content: "previous" }],
      });
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "/api/ai/ask-analyst-stream",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "test prompt",
          mode: "simple",
          context: undefined,
          conversationHistory: [{ role: "user", content: "previous" }],
        }),
      })
    );
  });

  it("aborts previous stream when starting new one", async () => {
    const abortSpy = jest.spyOn(AbortController.prototype, "abort");

    mockFetch.mockResolvedValue({
      ok: true,
      body: createMockStream([
        'event: done\ndata: {"fullContent":"test","timestamp":"2024-01-01"}\n\n',
      ]),
    });

    const { result } = renderHook(() => useLlmStream());

    // Start first stream
    act(() => {
      result.current.streamPrompt({ prompt: "first" });
    });

    // Start second stream (should abort first)
    act(() => {
      result.current.streamPrompt({ prompt: "second" });
    });

    expect(abortSpy).toHaveBeenCalled();
    abortSpy.mockRestore();
  });
});
