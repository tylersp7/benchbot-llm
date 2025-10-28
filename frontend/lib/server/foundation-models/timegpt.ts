/**
 * BenchBot Foundation Models - TimeGPT Client
 *
 * REASONING:
 * TimeGPT (Nixtla) provides production-ready time series forecasting via API.
 * Zero-shot learning requires no training, making it ideal for sparse data.
 *
 * DESIGN DECISIONS:
 * - REST API integration with retry logic
 * - Cost tracking per request
 * - Response caching (24-hour default)
 * - Budget enforcement
 * - Rate limiting with exponential backoff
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
  formatSeriesForAPI,
  hashSeriesData,
  generateCacheKey,
} from "./base";
import { withPgClient } from "../db";

// ============================================================================
// Types
// ============================================================================

interface TimeGPTResponse {
  data: {
    timestamp: string[];
    value: number[];
  };
  forecast_interval?: {
    level: number;
    timestamp: string[];
    value_lo: number[];
    value_hi: number[];
  }[];
}

interface TimeGPTConfig {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
}

// ============================================================================
// TimeGPT Provider Implementation
// ============================================================================

export class TimeGPTProvider implements IFoundationModelProvider {
  readonly name: FoundationModelProvider = "timegpt";
  private config: TimeGPTConfig;

  constructor() {
    this.config = {
      apiKey: process.env.TIMEGPT_API_KEY || "",
      baseUrl:
        process.env.TIMEGPT_BASE_URL || "https://dashboard.nixtla.io/api",
      timeoutMs: parseInt(process.env.TIMEGPT_TIMEOUT_MS || "30000"),
      maxRetries: parseInt(process.env.TIMEGPT_MAX_RETRIES || "3"),
    };
  }

  /**
   * Generate forecast using TimeGPT API
   */
  async forecast(
    input: ForecastInput,
    orgId: string,
    campaignId: string,
    metric: string
  ): Promise<ForecastOutput> {
    const startTime = Date.now();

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

    // Format data for TimeGPT API
    const formattedData = formatSeriesForAPI(input.series, input.frequency);

    // Prepare request payload
    const payload = {
      ds: formattedData.ds,
      y: formattedData.y,
      h: input.horizon,
      freq: input.frequency || "D",
      level: input.level || [80, 90],
      model: "timegpt-1",
    };

    // Make API request with retry logic
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < this.config.maxRetries; attempt++) {
      try {
        const response = await this.makeApiRequest("/timegpt", payload);
        const latencyMs = Date.now() - startTime;

        // Parse response
        const output = this.parseResponse(response, latencyMs);

        // Cache the result
        await this.cacheForecast(cacheKey, orgId, output);

        // Track usage
        await this.trackUsage(orgId, campaignId, metric, input, output);

        return output;
      } catch (error) {
        lastError = error as Error;

        // Don't retry on non-retryable errors
        if (error instanceof FoundationModelError && !error.retryable) {
          throw error;
        }

        // Exponential backoff
        if (attempt < this.config.maxRetries - 1) {
          const backoffMs = Math.pow(2, attempt) * 1000;
          await new Promise(resolve => setTimeout(resolve, backoffMs));
        }
      }
    }

    throw (
      lastError ||
      new FoundationModelError(
        "TimeGPT request failed after retries",
        this.name,
        500,
        false
      )
    );
  }

  /**
   * Check if TimeGPT is available
   */
  async isAvailable(): Promise<boolean> {
    if (!this.config.apiKey) {
      return false;
    }

    try {
      // Simple ping to validate API key
      const response = await fetch(`${this.config.baseUrl}/validate_token`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        signal: AbortSignal.timeout(5000),
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Estimate cost for forecast request
   *
   * PRICING (as of 2025):
   * - TimeGPT Enterprise: Custom pricing based on API calls
   * - Estimated: $0.01 - $0.05 per forecast
   * - Actual cost tracked via API response headers
   */
  async estimateCost(_input: ForecastInput): Promise<number> {
    // Conservative estimate: $0.02 per forecast
    return 0.02;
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
   * Make authenticated API request to TimeGPT
   */
  private async makeApiRequest(
    endpoint: string,
    payload: Record<string, unknown>
  ): Promise<TimeGPTResponse> {
    const url = `${this.config.baseUrl}${endpoint}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });

    // Handle rate limiting
    if (response.status === 429) {
      const retryAfter = response.headers.get("Retry-After");
      throw new RateLimitError(
        this.name,
        retryAfter ? parseInt(retryAfter) : undefined
      );
    }

    // Handle errors
    if (!response.ok) {
      const errorBody = await response.text();
      throw new FoundationModelError(
        `TimeGPT API error: ${response.statusText} - ${errorBody}`,
        this.name,
        response.status,
        response.status >= 500
      );
    }

    return await response.json();
  }

  /**
   * Parse TimeGPT API response
   */
  private parseResponse(
    response: TimeGPTResponse,
    latencyMs: number
  ): ForecastOutput {
    const predictions = response.data.value;

    // Parse confidence intervals
    const confidenceIntervals = response.forecast_interval?.map(interval => ({
      lower: interval.value_lo,
      median: predictions,
      upper: interval.value_hi,
      level: interval.level,
    }));

    const output: ForecastOutput = {
      predictions,
      metadata: {
        provider: this.name,
        latencyMs,
        costUsd: 0.02, // Default estimate, actual cost from API if available
        modelVersion: "timegpt-1",
        cacheHit: false,
      },
    };

    if (confidenceIntervals && confidenceIntervals.length > 0) {
      output.confidenceIntervals = confidenceIntervals;
    }

    return output;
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
      // Insert usage record
      await client.query(
        `INSERT INTO foundation_model_usage (
          org_id, campaign_id, metric, provider,
          horizon_days, api_cost_usd, tokens_used, latency_ms,
          forecasted_values, confidence_intervals, cache_hit
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          orgId,
          campaignId,
          metric,
          this.name,
          input.horizon,
          output.metadata.costUsd || 0,
          output.metadata.tokensUsed || null,
          output.metadata.latencyMs,
          JSON.stringify(output.predictions),
          JSON.stringify(output.confidenceIntervals),
          output.metadata.cacheHit,
        ]
      );

      // Update budget spend if cost > 0
      if (output.metadata.costUsd && output.metadata.costUsd > 0) {
        await client.query("SELECT track_foundation_model_usage($1, $2, $3)", [
          orgId,
          this.name,
          output.metadata.costUsd,
        ]);
      }
    });
  }
}

/**
 * Singleton instance
 */
export const timegptProvider = new TimeGPTProvider();
