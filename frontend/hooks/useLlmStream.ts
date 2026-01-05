/**
 * useLlmStream Hook - Stream LLM Responses via SSE
 *
 * Provides real-time streaming of LLM responses using Server-Sent Events.
 * Shows content incrementally as it's generated, reducing perceived latency.
 *
 * @example
 * ```tsx
 * const { streamingContent, isStreaming, error, streamPrompt } = useLlmStream();
 *
 * const handleSubmit = async () => {
 *   await streamPrompt({
 *     prompt: "What's my ROAS looking like?",
 *     mode: 'simple',
 *   });
 * };
 *
 * return (
 *   <div>
 *     {isStreaming && <LoadingSpinner />}
 *     <p>{streamingContent}</p>
 *     {error && <ErrorMessage error={error} />}
 *   </div>
 * );
 * ```
 */

import { useState, useCallback, useRef } from "react";

interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

interface StreamPromptArgs {
  prompt: string;
  mode?: "simple" | "advanced";
  context?: Record<string, unknown>;
  conversationHistory?: ConversationMessage[];
}

interface StreamResult {
  content: string;
  timestamp: string;
}

interface UseLlmStreamReturn {
  /** Current streaming content (updates as chunks arrive) */
  streamingContent: string;
  /** Whether streaming is currently in progress */
  isStreaming: boolean;
  /** Error message if streaming failed */
  error: string | null;
  /** Final complete response after streaming finishes */
  finalResponse: StreamResult | null;
  /** Start streaming a prompt */
  streamPrompt: (args: StreamPromptArgs) => Promise<StreamResult | null>;
  /** Abort current stream */
  abort: () => void;
  /** Reset state for a new prompt */
  reset: () => void;
}

export function useLlmStream(): UseLlmStreamReturn {
  const [streamingContent, setStreamingContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finalResponse, setFinalResponse] = useState<StreamResult | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    setStreamingContent("");
    setError(null);
    setFinalResponse(null);
  }, []);

  const abort = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const streamPrompt = useCallback(
    async (args: StreamPromptArgs): Promise<StreamResult | null> => {
      // Abort any existing stream
      abort();
      reset();
      setIsStreaming(true);

      // Create new abort controller
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      try {
        const response = await fetch("/api/ai/ask-analyst-stream", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            prompt: args.prompt,
            mode: args.mode || "advanced",
            context: args.context,
            conversationHistory: args.conversationHistory || [],
          }),
          signal: abortController.signal,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || `HTTP error: ${response.status}`);
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error("No response body");
        }

        const decoder = new TextDecoder();
        let buffer = "";
        let accumulatedContent = "";
        let result: StreamResult | null = null;

        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });

          // Parse SSE events from buffer
          const lines = buffer.split("\n");
          buffer = lines.pop() || ""; // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.startsWith("event: ")) {
              // Skip event lines, we'll parse data on the next line
              continue;
            }

            if (line.startsWith("data: ")) {
              const jsonStr = line.slice(6);
              try {
                const data = JSON.parse(jsonStr);

                // Handle different event types based on data structure
                if (data.content !== undefined) {
                  // Chunk event
                  accumulatedContent += data.content;
                  setStreamingContent(accumulatedContent);
                } else if (data.fullContent !== undefined) {
                  // Done event
                  result = {
                    content: data.fullContent,
                    timestamp: data.timestamp,
                  };
                  setFinalResponse(result);
                } else if (data.error !== undefined) {
                  // Error event - throw to outer catch block
                  const streamError = new Error(data.error);
                  streamError.name = "StreamError";
                  throw streamError;
                }
              } catch (parseError) {
                // Re-throw intentional stream errors
                if ((parseError as Error).name === "StreamError") {
                  throw parseError;
                }
                // Ignore non-JSON lines (like 'ping')
                if (jsonStr.trim() && !jsonStr.includes("ping")) {
                  console.warn("Failed to parse SSE data:", jsonStr);
                }
              }
            }
          }
        }

        setIsStreaming(false);
        abortControllerRef.current = null;
        return result;
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          // User aborted, not an error
          setIsStreaming(false);
          return null;
        }

        const errorMessage =
          err instanceof Error ? err.message : "Failed to stream response";
        setError(errorMessage);
        setIsStreaming(false);
        abortControllerRef.current = null;
        return null;
      }
    },
    [abort, reset]
  );

  return {
    streamingContent,
    isStreaming,
    error,
    finalResponse,
    streamPrompt,
    abort,
    reset,
  };
}

export default useLlmStream;
