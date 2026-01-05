/**
 * BenchBot Foundation Models - Base Interfaces
 *
 * REASONING:
 * Provides common interface for all foundation model providers (TimeGPT, Chronos).
 * Enables easy addition of new providers without changing forecasting logic.
 *
 * DESIGN DECISIONS:
 * - Provider-agnostic interface
 * - Cost tracking built-in
 * - Support for confidence intervals
 * - Metadata for observability
 */

// ============================================================================
// Core Types
// ============================================================================

export type FoundationModelProvider = "timegpt" | "chronos" | "dev";

export type TimeSeriesFrequency = "D" | "W" | "M" | "Q" | "Y"; // Daily, Weekly, Monthly, Quarterly, Yearly

export interface ForecastInput {
  series: number[];
  horizon: number;
  frequency?: TimeSeriesFrequency;
  level?: number[]; // Confidence levels (e.g., [80, 90] for 80% and 90% intervals)
  exogenous?: Record<string, number[]>; // External features/covariates
}

export interface ForecastOutput {
  predictions: number[];
  confidenceIntervals?: {
    lower: number[];
    median: number[];
    upper: number[];
    level: number; // Confidence level (e.g., 80, 90)
  }[];
  metadata: {
    provider: FoundationModelProvider;
    latencyMs: number;
    costUsd?: number;
    tokensUsed?: number;
    modelVersion?: string;
    cacheHit: boolean;
  };
}

export interface ProviderConfig {
  enabled: boolean;
  apiKey?: string;
  endpoint?: string;
  maxRetries?: number;
  timeoutMs?: number;
}

export interface BudgetStatus {
  monthlyBudgetUsd: number;
  currentSpendUsd: number;
  remainingUsd: number;
  percentUsed: number;
  isExceeded: boolean;
}

// ============================================================================
// Base Provider Interface
// ============================================================================

export interface IFoundationModelProvider {
  /**
   * Provider name
   */
  readonly name: FoundationModelProvider;

  /**
   * Generate forecast for time series
   */
  forecast(
    input: ForecastInput,
    orgId: string,
    campaignId: string,
    metric: string
  ): Promise<ForecastOutput>;

  /**
   * Check if provider is available and configured
   */
  isAvailable(): Promise<boolean>;

  /**
   * Estimate cost for a forecast request (in USD)
   */
  estimateCost(input: ForecastInput): Promise<number>;

  /**
   * Validate input data before forecasting
   */
  validateInput(input: ForecastInput): { valid: boolean; error?: string };
}

// ============================================================================
// Error Types
// ============================================================================

export class FoundationModelError extends Error {
  constructor(
    message: string,
    public provider: FoundationModelProvider,
    public statusCode?: number,
    public retryable: boolean = false
  ) {
    super(message);
    this.name = "FoundationModelError";
  }
}

export class BudgetExceededError extends FoundationModelError {
  constructor(
    provider: FoundationModelProvider,
    currentSpend: number,
    budget: number
  ) {
    super(
      `Budget exceeded for ${provider}: $${currentSpend.toFixed(2)} / $${budget.toFixed(2)}`,
      provider,
      429,
      false
    );
    this.name = "BudgetExceededError";
  }
}

export class RateLimitError extends FoundationModelError {
  constructor(provider: FoundationModelProvider, retryAfterSeconds?: number) {
    super(
      `Rate limit exceeded for ${provider}${retryAfterSeconds ? ` (retry after ${retryAfterSeconds}s)` : ""}`,
      provider,
      429,
      true
    );
    this.name = "RateLimitError";
  }
}

export class InsufficientDataError extends FoundationModelError {
  constructor(provider: FoundationModelProvider, message: string) {
    super(message, provider, 400, false);
    this.name = "InsufficientDataError";
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Generate cache key for forecast request
 */
export function generateCacheKey(
  orgId: string,
  campaignId: string,
  metric: string,
  horizon: number,
  dataHash: string
): string {
  return `${orgId}:${campaignId}:${metric}:${horizon}:${dataHash}`;
}

/**
 * Hash time series data for cache key
 */
export function hashSeriesData(series: number[]): string {
  // Simple hash for cache key generation
  const dataString = series.join(",");
  let hash = 0;
  for (let i = 0; i < dataString.length; i++) {
    const char = dataString.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36);
}

/**
 * Validate forecast input data
 */
export function validateForecastInput(input: ForecastInput): {
  valid: boolean;
  error?: string;
} {
  if (!input.series || input.series.length === 0) {
    return { valid: false, error: "Series data is required" };
  }

  if (input.series.length < 3) {
    return { valid: false, error: "Series must have at least 3 data points" };
  }

  if (input.horizon <= 0 || input.horizon > 365) {
    return { valid: false, error: "Horizon must be between 1 and 365 days" };
  }

  if (
    input.series.some(val => typeof val !== "number" || !Number.isFinite(val))
  ) {
    return { valid: false, error: "Series must contain only finite numbers" };
  }

  if (input.series.every(val => val === 0)) {
    return { valid: false, error: "Series cannot be all zeros" };
  }

  return { valid: true };
}

/**
 * Format series data for API requests
 */
export function formatSeriesForAPI(
  series: number[],
  frequency: TimeSeriesFrequency | undefined = "D"
): { ds: string[]; y: number[] } {
  const now = new Date();
  const dates: string[] = [];
  const resolvedFrequency: TimeSeriesFrequency = frequency ?? "D";

  for (let i = 0; i < series.length; i++) {
    const date = new Date(now);

    switch (resolvedFrequency) {
      case "D":
        date.setDate(date.getDate() - (series.length - 1 - i));
        break;
      case "W":
        date.setDate(date.getDate() - (series.length - 1 - i) * 7);
        break;
      case "M":
        date.setMonth(date.getMonth() - (series.length - 1 - i));
        break;
      case "Q":
        date.setMonth(date.getMonth() - (series.length - 1 - i) * 3);
        break;
      case "Y":
        date.setFullYear(date.getFullYear() - (series.length - 1 - i));
        break;
    }

    const isoParts = date.toISOString().split("T");
    const isoDate = isoParts[0] ?? date.toISOString();
    dates.push(isoDate); // YYYY-MM-DD fallback
  }

  return {
    ds: dates,
    y: series,
  };
}

/**
 * Calculate prediction intervals from forecast
 */
export function calculatePredictionIntervals(
  predictions: number[],
  residualStd: number,
  confidenceLevels: number[] = [80, 90]
): ForecastOutput["confidenceIntervals"] {
  // Z-scores for confidence levels
  const zScores: Record<number, number> = {
    80: 1.28, // 80% CI
    90: 1.645, // 90% CI
    95: 1.96, // 95% CI
    99: 2.576, // 99% CI
  };

  return confidenceLevels.map(level => {
    const zScore = zScores[level] || 1.645;
    return {
      lower: predictions.map(p => Math.max(0, p - zScore * residualStd)),
      median: predictions,
      upper: predictions.map(p => p + zScore * residualStd),
      level,
    };
  });
}
