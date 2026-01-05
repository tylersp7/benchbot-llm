/**
 * BenchBot Foundation Models - Chronos Client
 *
 * REASONING:
 * Chronos (Amazon) provides open-source time series foundation models.
 * Free alternative to TimeGPT when deployed via Hugging Face or SageMaker.
 *
 * DESIGN DECISIONS:
 * - Hugging Face Inference API integration (free tier available)
 * - Support for multiple model sizes (small, base, large)
 * - Chronos-Bolt support for faster inference
 * - Zero API costs (just infrastructure if self-hosted)
 */

import type {
  IFoundationModelProvider,
  ForecastInput,
  ForecastOutput,
  FoundationModelProvider,
} from "./base";
import {
  FoundationModelError,
  RateLimitError,
  InsufficientDataError,
  validateForecastInput,
  hashSeriesData,
  generateCacheKey,
} from "./base";
import { withPgClient } from "../db";
import { createLogger } from "@/lib/logger";

const createChronosLogger = () => {
  const logger = createLogger();
  logger.setContext("module", "foundation-models/chronos");
  return logger;
};

// ============================================================================
// Types
// ============================================================================

type ChronosModel =
  | "amazon/chronos-t5-small"
  | "amazon/chronos-t5-base"
  | "amazon/chronos-t5-large"
  | "amazon/chronos-bolt-small"
  | "amazon/chronos-bolt-base";

interface ChronosConfig {
  model: ChronosModel;
  endpoint: string;
  apiKey?: string; // Optional Hugging Face token
  timeoutMs: number;
  maxRetries: number;
}

interface HuggingFaceResponse {
  generated_text?: number[][];
  error?: string;
}

// ============================================================================
// Chronos Provider Implementation
// ============================================================================

export class ChronosProvider implements IFoundationModelProvider {
  readonly name: FoundationModelProvider = "chronos";
  private config: ChronosConfig;

  constructor() {
    const model = (process.env.CHRONOS_MODEL ||
      "amazon/chronos-t5-large") as ChronosModel;

    const apiKey =
      process.env.CHRONOS_API_KEY || process.env.HUGGINGFACE_API_KEY;
    const timeoutMs = Number.parseInt(
      process.env.CHRONOS_TIMEOUT_MS || "60000",
      10
    );
    const maxRetries = Number.parseInt(
      process.env.CHRONOS_MAX_RETRIES || "3",
      10
    );

    this.config = {
      model,
      endpoint:
        process.env.CHRONOS_ENDPOINT ||
        `https://api-inference.huggingface.co/models/${model}`,
      timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : 60000,
      maxRetries: Number.isFinite(maxRetries) ? maxRetries : 3,
      ...(apiKey ? { apiKey } : {}),
    };
  }

  /**
   * Generate forecast using Chronos via Hugging Face
   */
  async forecast(
    input: ForecastInput,
    orgId: string,
    campaignId: string,
    metric: string
  ): Promise<ForecastOutput> {
    const startTime = Date.now();
    const logger = createChronosLogger();

    // Validate input
    const validation = this.validateInput(input);
    if (!validation.valid) {
      throw new InsufficientDataError(this.name, validation.error!);
    }

    // Check cache first
    const cacheKey = generateCacheKey(
      orgId,
      campaignId,
      metric,
      input.horizon,
      hashSeriesData(input.series)
    );

    const cached = await this.getCachedForecast(cacheKey, orgId);
    if (cached) {
      return {
        ...cached,
        metadata: {
          ...cached.metadata,
          latencyMs: Date.now() - startTime,
          cacheHit: true,
        },
      };
    }

    // Prepare payload for Hugging Face Inference API
    const payload = {
      inputs: input.series,
      parameters: {
        prediction_length: input.horizon,
        num_samples: 100, // Generate 100 samples for quantile estimation
      },
    };

    // Make API request with retry logic
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < this.config.maxRetries; attempt++) {
      try {
        const response = await this.makeApiRequest(payload);
        const latencyMs = Date.now() - startTime;

        // Parse response
        const output = this.parseResponse(response, latencyMs, input.horizon);

        // Cache the result
        await this.cacheForecast(cacheKey, orgId, output);

        // Track usage (free, but track for analytics)
        await this.trackUsage(orgId, campaignId, metric, input, output);

        return output;
      } catch (error) {
        lastError = error as Error;

        // Special handling for model loading
        if (
          error instanceof FoundationModelError && error instanceof Error
            ? error.message
            : "An unexpected error occurred".includes("loading")
        ) {
          // Model is cold-starting, wait longer
          if (attempt < this.config.maxRetries - 1) {
            logger.info("Chronos model loading", {
              context: {
                attempt: attempt + 1,
                maxRetries: this.config.maxRetries,
                orgId,
                metric,
                campaignId,
              },
              tags: ["chronos", "retry", "model-loading"],
            });
            await new Promise(resolve => setTimeout(resolve, 20000)); // Wait 20s
            continue;
          }
        }

        // Don't retry on non-retryable errors
        if (error instanceof FoundationModelError && !error.retryable) {
          throw error;
        }

        // Exponential backoff
        if (attempt < this.config.maxRetries - 1) {
          const backoffMs = Math.pow(2, attempt) * 2000;
          await new Promise(resolve => setTimeout(resolve, backoffMs));
        }
      }
    }

    throw (
      lastError ||
      new FoundationModelError(
        "Chronos request failed after retries",
        this.name,
        500,
        false
      )
    );
  }

  /**
   * Check if Chronos is available
   */
  async isAvailable(): Promise<boolean> {
    if (!this.config.endpoint) {
      return false;
    }

    try {
      // Test with minimal data
      const testPayload = {
        inputs: [1, 2, 3, 4, 5],
        parameters: {
          prediction_length: 1,
          num_samples: 10,
        },
      };

      const response = await fetch(this.config.endpoint, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(testPayload),
        signal: AbortSignal.timeout(10000),
      });

      return response.ok || response.status === 503; // 503 = model loading
    } catch {
      return false;
    }
  }

  /**
   * Estimate cost for Chronos (FREE via Hugging Face)
   */
  async estimateCost(_input: ForecastInput): Promise<number> {
    return 0; // Chronos is free via Hugging Face Inference API
  }

  /**
   * Validate forecast input
   */
  validateInput(input: ForecastInput): { valid: boolean; error?: string } {
    return validateForecastInput(input);
  }

  // ========================================================================
  // Private Methods
  // ========================================================================

  /**
   * Make API request to Hugging Face
   */
  private async makeApiRequest(
    payload: Record<string, unknown>
  ): Promise<HuggingFaceResponse> {
    const response = await fetch(this.config.endpoint, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });

    // Handle model loading (503)
    if (response.status === 503) {
      const body = await response.json();
      if (body.error && body.error.includes("loading")) {
        throw new FoundationModelError(
          "Model is currently loading, please retry",
          this.name,
          503,
          true // Retryable
        );
      }
    }

    // Handle rate limiting
    if (response.status === 429) {
      throw new RateLimitError(this.name);
    }

    // Handle errors
    if (!response.ok) {
      const errorBody = await response.text();
      throw new FoundationModelError(
        `Chronos API error: ${response.statusText} - ${errorBody}`,
        this.name,
        response.status,
        response.status >= 500
      );
    }

    return await response.json();
  }

  /**
   * Parse Chronos API response
   */
  private parseResponse(
    response: HuggingFaceResponse,
    latencyMs: number,
    horizon: number
  ): ForecastOutput {
    if (response.error) {
      throw new FoundationModelError(
        `Chronos error: ${response.error}`,
        this.name,
        500,
        false
      );
    }

    if (!response.generated_text || response.generated_text.length === 0) {
      throw new FoundationModelError(
        "Chronos returned empty forecast",
        this.name,
        500,
        false
      );
    }

    // Chronos returns multiple samples, compute quantiles
    const samples = response.generated_text;

    // Compute median (p50) for each time step
    const predictions: number[] = [];
    const p10: number[] = [];
    const p90: number[] = [];

    for (let t = 0; t < horizon; t++) {
      const valuesAtT = samples
        .map(sample => sample[t])
        .filter(
          (v): v is number => typeof v === "number" && Number.isFinite(v)
        );

      if (valuesAtT.length === 0) {
        throw new FoundationModelError(
          "Insufficient samples from Chronos",
          this.name,
          500,
          false
        );
      }

      valuesAtT.sort((a, b) => a - b);

      const p10Index = Math.min(
        valuesAtT.length - 1,
        Math.floor(valuesAtT.length * 0.1)
      );
      const p50Index = Math.min(
        valuesAtT.length - 1,
        Math.floor(valuesAtT.length * 0.5)
      );
      const p90Index = Math.min(
        valuesAtT.length - 1,
        Math.floor(valuesAtT.length * 0.9)
      );

      const fallbackValue = valuesAtT[0] ?? 0;
      const fallbackUpper = valuesAtT[valuesAtT.length - 1] ?? fallbackValue;
      const lower = valuesAtT[p10Index] ?? fallbackValue;
      const median = valuesAtT[p50Index] ?? fallbackValue;
      const upper = valuesAtT[p90Index] ?? fallbackUpper;

      p10.push(Math.max(0, lower));
      predictions.push(Math.max(0, median));
      p90.push(Math.max(0, upper));
    }

    return {
      predictions,
      confidenceIntervals: [
        {
          lower: p10,
          median: predictions,
          upper: p90,
          level: 80, // Approximate 80% CI from p10-p90
        },
      ],
      metadata: {
        provider: this.name,
        latencyMs,
        costUsd: 0, // Free
        modelVersion: this.config.model,
        cacheHit: false,
      },
    };
  }

  /**
   * Get request headers
   */
  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (this.config.apiKey) {
      headers["Authorization"] = `Bearer ${this.config.apiKey}`;
    }

    return headers;
  }

  /**
   * Get cached forecast if available
   */
  private async getCachedForecast(
    cacheKey: string,
    orgId: string
  ): Promise<ForecastOutput | null> {
    return withPgClient(async client => {
      const result = await client.query(
        `SELECT
          forecasted_values,
          confidence_intervals,
          metadata
        FROM foundation_model_cache
        WHERE cache_key = $1
          AND org_id = $2
          AND expires_at > now()
        LIMIT 1`,
        [cacheKey, orgId]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        predictions: row.forecasted_values,
        confidenceIntervals: row.confidence_intervals,
        metadata: row.metadata,
      };
    });
  }

  /**
   * Cache forecast result
   */
  private async cacheForecast(
    cacheKey: string,
    orgId: string,
    output: ForecastOutput
  ): Promise<void> {
    return withPgClient(async client => {
      const cacheTtlHours = parseInt(
        process.env.FOUNDATION_MODELS_CACHE_TTL_HOURS || "24"
      );

      await client.query(
        `INSERT INTO foundation_model_cache (
          cache_key, org_id, provider,
          forecasted_values, confidence_intervals, metadata,
          expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, now() + interval '${cacheTtlHours} hours')
        ON CONFLICT (cache_key) DO UPDATE SET
          forecasted_values = EXCLUDED.forecasted_values,
          confidence_intervals = EXCLUDED.confidence_intervals,
          metadata = EXCLUDED.metadata,
          expires_at = EXCLUDED.expires_at`,
        [
          cacheKey,
          orgId,
          this.name,
          JSON.stringify(output.predictions),
          JSON.stringify(output.confidenceIntervals),
          JSON.stringify(output.metadata),
        ]
      );
    });
  }

  /**
   * Track API usage in database
   */
  private async trackUsage(
    orgId: string,
    campaignId: string,
    metric: string,
    input: ForecastInput,
    output: ForecastOutput
  ): Promise<void> {
    return withPgClient(async client => {
      await client.query(
        `INSERT INTO foundation_model_usage (
          org_id, campaign_id, metric, provider,
          horizon_days, api_cost_usd, latency_ms,
          forecasted_values, confidence_intervals, cache_hit
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          orgId,
          campaignId,
          metric,
          this.name,
          input.horizon,
          0, // Free
          output.metadata.latencyMs,
          JSON.stringify(output.predictions),
          JSON.stringify(output.confidenceIntervals),
          output.metadata.cacheHit,
        ]
      );
    });
  }
}

/**
 * Singleton instance
 */
export const chronosProvider = new ChronosProvider();
