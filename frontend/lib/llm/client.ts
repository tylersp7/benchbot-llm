/**
 * LLM Client
 *
 * Unified client for LLM API calls (OpenAI, Anthropic).
 * Handles JSON mode, retries, and logging.
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type { Stream as _Stream } from "openai/streaming";
import type { ChatCompletionChunk as _ChatCompletionChunk } from "openai/resources/chat/completions";
import type { LlmCallPurpose } from "./contracts";

// ============================================================================
// Types
// ============================================================================

export interface LlmClientConfig {
  model: string;
  provider: "openai" | "anthropic";
  apiKey?: string;
  baseUrl?: string;
  maxRetries: number;
  defaultMaxTokens: number;
  temperature: number;
  enableLogging: boolean;
}

export interface LlmCallArgs {
  callType: LlmCallPurpose;
  promptVersion: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
}

export interface LlmCallResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  latencyMs: number;
  model: string;
  cached: boolean;
}

export interface LlmLogEntry {
  callType: string;
  promptVersion: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  success: boolean;
  error?: string;
  timestamp: string;
}

export interface LlmStreamCallArgs {
  callType: LlmCallPurpose;
  promptVersion: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
}

export interface StreamChunk {
  type: "content" | "done" | "error";
  content?: string;
  error?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

// ============================================================================
// Default Configuration
// ============================================================================

const DEFAULT_CONFIG: LlmClientConfig = {
  model: process.env.LLM_MODEL || "gpt-4o-mini",
  provider: (process.env.LLM_PROVIDER as "openai" | "anthropic") || "openai",
  apiKey: process.env.OPENAI_API_KEY,
  maxRetries: 1,
  defaultMaxTokens: 2000,
  temperature: 0.2, // Low temperature for consistent outputs
  enableLogging: process.env.NODE_ENV === "development",
};

// ============================================================================
// LLM Client Class
// ============================================================================

export class LlmClient {
  private config: LlmClientConfig;
  private openai: OpenAI | null = null;
  private logs: LlmLogEntry[] = [];

  constructor(config: Partial<LlmClientConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    if (this.config.provider === "openai" && this.config.apiKey) {
      this.openai = new OpenAI({
        apiKey: this.config.apiKey,
        baseURL: this.config.baseUrl,
      });
    }
  }

  /**
   * Generate a JSON response from the LLM.
   * Uses JSON mode for reliable structured output.
   */
  async generateJson<T>(args: LlmCallArgs): Promise<LlmCallResult<T>> {
    const startTime = Date.now();
    const maxTokens = args.maxTokens ?? this.config.defaultMaxTokens;
    const temperature = args.temperature ?? this.config.temperature;

    try {
      if (this.config.provider === "openai") {
        return await this.callOpenAI<T>(
          args,
          maxTokens,
          temperature,
          startTime
        );
      } else if (this.config.provider === "anthropic") {
        return await this.callAnthropic<T>(
          args,
          maxTokens,
          temperature,
          startTime
        );
      } else {
        throw new Error(`Unsupported provider: ${this.config.provider}`);
      }
    } catch (error) {
      const latencyMs = Date.now() - startTime;
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      this.log({
        callType: args.callType,
        promptVersion: args.promptVersion,
        model: this.config.model,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs,
        success: false,
        error: errorMessage,
        timestamp: new Date().toISOString(),
      });

      return {
        success: false,
        error: errorMessage,
        latencyMs,
        model: this.config.model,
        cached: false,
      };
    }
  }

  /**
   * Generate a streaming response from the LLM.
   * Yields chunks as they arrive for real-time display.
   *
   * @returns AsyncGenerator yielding StreamChunk objects
   */
  async *generateStream(args: LlmStreamCallArgs): AsyncGenerator<StreamChunk> {
    const startTime = Date.now();
    const maxTokens = args.maxTokens ?? this.config.defaultMaxTokens;
    const temperature = args.temperature ?? this.config.temperature;

    try {
      if (this.config.provider !== "openai") {
        // For non-OpenAI providers, fall back to non-streaming
        const result = await this.generateJson({
          ...args,
          maxTokens,
          temperature,
        });

        if (result.success && result.data) {
          yield { type: "content", content: JSON.stringify(result.data) };
          yield { type: "done", usage: result.usage };
        } else {
          yield { type: "error", error: result.error || "Unknown error" };
        }
        return;
      }

      if (!this.openai) {
        throw new Error("OpenAI client not initialized. Check OPENAI_API_KEY.");
      }

      const messages: ChatCompletionMessageParam[] = [
        { role: "system", content: args.systemPrompt },
        { role: "user", content: args.userPrompt },
      ];

      const stream = await this.openai.chat.completions.create({
        model: this.config.model,
        messages,
        max_tokens: maxTokens,
        temperature,
        stream: true,
      });

      // Track full content for potential future use (e.g., logging, caching)
      let _fullContent = "";
      let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          _fullContent += content;
          yield { type: "content", content };
        }

        // Capture usage from final chunk
        if (chunk.usage) {
          usage = {
            promptTokens: chunk.usage.prompt_tokens,
            completionTokens: chunk.usage.completion_tokens,
            totalTokens: chunk.usage.total_tokens,
          };
        }
      }

      const latencyMs = Date.now() - startTime;

      this.log({
        callType: args.callType,
        promptVersion: args.promptVersion,
        model: this.config.model,
        tokensIn: usage.promptTokens,
        tokensOut: usage.completionTokens,
        latencyMs,
        success: true,
        timestamp: new Date().toISOString(),
      });

      yield { type: "done", usage };
    } catch (error) {
      const latencyMs = Date.now() - startTime;
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      this.log({
        callType: args.callType,
        promptVersion: args.promptVersion,
        model: this.config.model,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs,
        success: false,
        error: errorMessage,
        timestamp: new Date().toISOString(),
      });

      yield { type: "error", error: errorMessage };
    }
  }

  /**
   * Call OpenAI API with JSON mode.
   */
  private async callOpenAI<T>(
    args: LlmCallArgs,
    maxTokens: number,
    temperature: number,
    startTime: number
  ): Promise<LlmCallResult<T>> {
    if (!this.openai) {
      throw new Error("OpenAI client not initialized. Check OPENAI_API_KEY.");
    }

    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: args.systemPrompt },
      { role: "user", content: args.userPrompt },
    ];

    let lastError: Error | null = null;
    let attempts = 0;

    while (attempts <= this.config.maxRetries) {
      try {
        const response = await this.openai.chat.completions.create({
          model: this.config.model,
          messages,
          max_tokens: maxTokens,
          temperature,
          response_format: { type: "json_object" },
        });

        const latencyMs = Date.now() - startTime;
        const content = response.choices[0]?.message?.content;

        if (!content) {
          throw new Error("Empty response from LLM");
        }

        const data = JSON.parse(content) as T;

        this.log({
          callType: args.callType,
          promptVersion: args.promptVersion,
          model: this.config.model,
          tokensIn: response.usage?.prompt_tokens ?? 0,
          tokensOut: response.usage?.completion_tokens ?? 0,
          latencyMs,
          success: true,
          timestamp: new Date().toISOString(),
        });

        return {
          success: true,
          data,
          usage: {
            promptTokens: response.usage?.prompt_tokens ?? 0,
            completionTokens: response.usage?.completion_tokens ?? 0,
            totalTokens: response.usage?.total_tokens ?? 0,
          },
          latencyMs,
          model: this.config.model,
          cached: false,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        attempts++;

        if (attempts <= this.config.maxRetries) {
          // Add repair prompt on retry
          messages.push({
            role: "assistant",
            content: "I apologize, my previous response was invalid.",
          });
          messages.push({
            role: "user",
            content: `Please try again. Ensure your response is valid JSON matching the expected schema. Error: ${lastError.message}`,
          });
        }
      }
    }

    throw lastError ?? new Error("LLM call failed after retries");
  }

  /**
   * Call Anthropic API.
   * Note: Anthropic doesn't have native JSON mode, so we use structured prompting.
   */
  private async callAnthropic<T>(
    args: LlmCallArgs,
    maxTokens: number,
    temperature: number,
    startTime: number
  ): Promise<LlmCallResult<T>> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY not set");
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.config.model,
        max_tokens: maxTokens,
        temperature,
        system:
          args.systemPrompt + "\n\nIMPORTANT: Respond with valid JSON only.",
        messages: [{ role: "user", content: args.userPrompt }],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Anthropic API error: ${response.status} - ${errorText}`);
    }

    const result = await response.json();
    const latencyMs = Date.now() - startTime;

    const content = result.content?.[0]?.text;
    if (!content) {
      throw new Error("Empty response from Anthropic");
    }

    // Extract JSON from response (Anthropic may include prose)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("No JSON found in Anthropic response");
    }

    const data = JSON.parse(jsonMatch[0]) as T;

    this.log({
      callType: args.callType,
      promptVersion: args.promptVersion,
      model: this.config.model,
      tokensIn: result.usage?.input_tokens ?? 0,
      tokensOut: result.usage?.output_tokens ?? 0,
      latencyMs,
      success: true,
      timestamp: new Date().toISOString(),
    });

    return {
      success: true,
      data,
      usage: {
        promptTokens: result.usage?.input_tokens ?? 0,
        completionTokens: result.usage?.output_tokens ?? 0,
        totalTokens:
          (result.usage?.input_tokens ?? 0) +
          (result.usage?.output_tokens ?? 0),
      },
      latencyMs,
      model: this.config.model,
      cached: false,
    };
  }

  /**
   * Log an LLM call for observability.
   */
  private log(entry: LlmLogEntry): void {
    this.logs.push(entry);

    // Keep only last 100 logs in memory
    if (this.logs.length > 100) {
      this.logs.shift();
    }

    if (this.config.enableLogging) {
      const icon = entry.success ? "✓" : "✗";
      const tokens = `${entry.tokensIn}→${entry.tokensOut}`;
      console.log(
        `[LLM ${icon}] ${entry.callType} v${entry.promptVersion} | ${tokens} tokens | ${entry.latencyMs}ms`
      );
    }
  }

  /**
   * Get recent logs for debugging.
   */
  getLogs(): LlmLogEntry[] {
    return [...this.logs];
  }

  /**
   * Get aggregate stats from logs.
   */
  getStats(): {
    totalCalls: number;
    successRate: number;
    avgLatencyMs: number;
    totalTokensUsed: number;
  } {
    if (this.logs.length === 0) {
      return {
        totalCalls: 0,
        successRate: 0,
        avgLatencyMs: 0,
        totalTokensUsed: 0,
      };
    }

    const successful = this.logs.filter(l => l.success).length;
    const totalLatency = this.logs.reduce((sum, l) => sum + l.latencyMs, 0);
    const totalTokens = this.logs.reduce(
      (sum, l) => sum + l.tokensIn + l.tokensOut,
      0
    );

    return {
      totalCalls: this.logs.length,
      successRate: successful / this.logs.length,
      avgLatencyMs: Math.round(totalLatency / this.logs.length),
      totalTokensUsed: totalTokens,
    };
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let clientInstance: LlmClient | null = null;

/**
 * Get the shared LLM client instance.
 */
export function getLlmClient(config?: Partial<LlmClientConfig>): LlmClient {
  if (!clientInstance || config) {
    clientInstance = new LlmClient(config);
  }
  return clientInstance;
}

/**
 * Reset the client instance (for testing).
 */
export function resetLlmClient(): void {
  clientInstance = null;
}

// ============================================================================
// Mock Client (for testing/development)
// ============================================================================

export class MockLlmClient extends LlmClient {
  private mockResponses: Map<string, unknown> = new Map();

  setMockResponse(callType: LlmCallPurpose, response: unknown): void {
    this.mockResponses.set(callType, response);
  }

  override async generateJson<T>(args: LlmCallArgs): Promise<LlmCallResult<T>> {
    const startTime = Date.now();
    const mockData = this.mockResponses.get(args.callType);

    if (mockData) {
      return {
        success: true,
        data: mockData as T,
        usage: { promptTokens: 100, completionTokens: 200, totalTokens: 300 },
        latencyMs: Date.now() - startTime,
        model: "mock",
        cached: false,
      };
    }

    return {
      success: false,
      error: `No mock response set for ${args.callType}`,
      latencyMs: Date.now() - startTime,
      model: "mock",
      cached: false,
    };
  }
}
