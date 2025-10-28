/**
 * BenchBot Foundation Models - Provider Manager
 *
 * REASONING:
 * Orchestrates provider selection, budget enforcement, and fallback logic.
 * Ensures cost-effective use of foundation models while maintaining reliability.
 *
 * DESIGN DECISIONS:
 * - Automatic provider selection based on availability and budget
 * - Budget enforcement to prevent runaway costs
 * - Cache-first strategy to minimize API calls
 * - Graceful fallback when providers unavailable
 */

import type {
  IFoundationModelProvider,
  ForecastInput,
  ForecastOutput,
  BudgetStatus,
} from "./base";
import { timegptProvider } from "./timegpt";
import { chronosProvider } from "./chronos";
import { devProvider } from "./dev";
import { withPgClient } from "../db";

// ============================================================================
// Types
// ============================================================================

export interface ProviderSelectionOptions {
  preferredProvider?: "timegpt" | "chronos" | "dev" | "auto";
  maxDataPointsThreshold?: number;
}

export interface FoundationModelManager {
  selectProvider(
    dataPoints: number,
    orgId: string,
    options?: ProviderSelectionOptions
  ): Promise<IFoundationModelProvider | null>;

  forecast(
    input: ForecastInput,
    orgId: string,
    campaignId: string,
    metric: string
  ): Promise<ForecastOutput>;

  getBudgetStatus(orgId: string, provider?: string): Promise<BudgetStatus>;

  isEnabled(orgId: string): Promise<boolean>;
}

// ============================================================================
// Provider Manager Implementation
// ============================================================================

export class FoundationModelProviderManager implements FoundationModelManager {
  private providers: Map<string, IFoundationModelProvider>;

  constructor() {
    this.providers = new Map();
    this.providers.set("dev", devProvider);
    this.providers.set("timegpt", timegptProvider);
    this.providers.set("chronos", chronosProvider);
  }

  /**
   * Select best available provider based on config and budget
   *
   * LOGIC:
   * 1. Check if foundation models needed (data points < threshold)
   * 2. Check org preferences
   * 3. Try TimeGPT if budget available
   * 4. Fall back to Chronos (free)
   * 5. Return null if none available (use traditional methods)
   */
  async selectProvider(
    dataPoints: number,
    orgId: string,
    options?: ProviderSelectionOptions
  ): Promise<IFoundationModelProvider | null> {
    const devMode = process.env.FORECAST_DEV_MODE === "true";
    if (devMode) {
      const dev = this.providers.get("dev");
      return dev ?? null;
    }

    // Check if foundation models enabled globally
    const globalEnabled = process.env.FOUNDATION_MODELS_ENABLED === "true";
    if (!globalEnabled) {
      return null;
    }

    // Get org configuration
    const config = await this.getOrgConfig(orgId);

    // Check if data points below threshold
    const threshold =
      options?.maxDataPointsThreshold ?? config.maxDataPointsThreshold;
    if (dataPoints >= threshold) {
      return null; // Use transfer learning or traditional methods
    }

    // Determine provider preference
    const preferred = options?.preferredProvider ?? config.preferredProvider;

    // If specific provider requested, try it first
    if (preferred !== "auto") {
      const provider = this.providers.get(preferred);
      const enabled =
        preferred === "dev"
          ? true
          : preferred === "timegpt"
            ? config.timegptEnabled
            : config.chronosEnabled;

      if (provider && enabled && (await this.canUseProvider(provider, orgId))) {
        return provider;
      }
      // Requested provider not available, continue with auto selection
    }

    // Auto selection: Try TimeGPT first (if budget available)
    if (config.timegptEnabled) {
      const timegpt = this.providers.get("timegpt");
      if (timegpt && (await this.canUseProvider(timegpt, orgId))) {
        return timegpt;
      }
    }

    // Fall back to Chronos (free)
    if (config.chronosEnabled) {
      const chronos = this.providers.get("chronos");
      if (chronos && (await chronos.isAvailable())) {
        return chronos;
      }
    }

    // No providers available
    return null;
  }

  /**
   * Generate forecast using best available provider
   */
  async forecast(
    input: ForecastInput,
    orgId: string,
    campaignId: string,
    metric: string
  ): Promise<ForecastOutput> {
    // Select provider
    const provider = await this.selectProvider(input.series.length, orgId);

    if (!provider) {
      throw new Error("No foundation model providers available");
    }

    // Generate forecast
    return await provider.forecast(input, orgId, campaignId, metric);
  }

  /**
   * Get budget status for org
   */
  async getBudgetStatus(
    orgId: string,
    provider: string = "all"
  ): Promise<BudgetStatus> {
    return withPgClient(async client => {
      const result = await client.query(
        "SELECT * FROM get_budget_status($1, $2)",
        [orgId, provider]
      );

      if (result.rows.length === 0) {
        // No budget set, return default
        return {
          monthlyBudgetUsd: 100,
          currentSpendUsd: 0,
          remainingUsd: 100,
          percentUsed: 0,
          isExceeded: false,
        };
      }

      return result.rows[0];
    });
  }

  /**
   * Check if foundation models enabled for org
   */
  async isEnabled(orgId: string): Promise<boolean> {
    const config = await this.getOrgConfig(orgId);
    return config.timegptEnabled || config.chronosEnabled;
  }

  // ========================================================================
  // Private Methods
  // ========================================================================

  /**
   * Check if provider can be used (budget + availability)
   */
  private async canUseProvider(
    provider: IFoundationModelProvider,
    orgId: string
  ): Promise<boolean> {
    if (provider.name === "dev") {
      return true;
    }

    // Check availability
    const available = await provider.isAvailable();
    if (!available) {
      return false;
    }

    // For free providers (Chronos), no budget check needed
    if (provider.name === "chronos") {
      return true;
    }

    // Check budget for paid providers
    const budget = await this.getBudgetStatus(orgId, provider.name);
    if (budget.isExceeded) {
      console.warn(
        `[FoundationModels] Budget exceeded for ${provider.name}: ${orgId}`
      );
      return false;
    }

    return true;
  }

  /**
   * Get org-specific configuration
   */
  private async getOrgConfig(orgId: string): Promise<{
    preferredProvider: "timegpt" | "chronos" | "auto";
    timegptEnabled: boolean;
    chronosEnabled: boolean;
    maxDataPointsThreshold: number;
    cacheTtlHours: number;
    rateLimitPerHour: number;
  }> {
    return withPgClient(async client => {
      const result = await client.query(
        `SELECT
          preferred_provider,
          timegpt_enabled,
          chronos_enabled,
          max_data_points_threshold,
          cache_ttl_hours,
          rate_limit_per_hour
        FROM foundation_model_config
        WHERE org_id = $1`,
        [orgId]
      );

      if (result.rows.length === 0) {
        // Return defaults
        return {
          preferredProvider: "auto",
          timegptEnabled: true,
          chronosEnabled: true,
          maxDataPointsThreshold: 10,
          cacheTtlHours: 24,
          rateLimitPerHour: 100,
        };
      }

      const row = result.rows[0] as {
        preferred_provider: "timegpt" | "chronos" | "auto" | null;
        timegpt_enabled: boolean | null;
        chronos_enabled: boolean | null;
        max_data_points_threshold: number | null;
        cache_ttl_hours: number | null;
        rate_limit_per_hour: number | null;
      };

      return {
        preferredProvider: (row.preferred_provider ?? "auto") as
          | "timegpt"
          | "chronos"
          | "auto",
        timegptEnabled: row.timegpt_enabled ?? true,
        chronosEnabled: row.chronos_enabled ?? true,
        maxDataPointsThreshold: row.max_data_points_threshold ?? 10,
        cacheTtlHours: row.cache_ttl_hours ?? 24,
        rateLimitPerHour: row.rate_limit_per_hour ?? 100,
      };
    });
  }
}

/**
 * Singleton instance
 */
export const foundationModelManager = new FoundationModelProviderManager();

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Check if campaign should use foundation models
 */
export function shouldUseFoundationModels(
  dataPoints: number,
  threshold: number = 10
): boolean {
  return dataPoints < threshold && dataPoints >= 3;
}

/**
 * Get usage statistics for org
 */
export async function getUsageStatistics(
  orgId: string,
  startDate?: Date,
  endDate?: Date
): Promise<{
  totalCostUsd: number;
  totalCalls: number;
  byProvider: Record<
    string,
    {
      calls: number;
      costUsd: number;
      avgLatencyMs: number;
      cacheHitRate: number;
    }
  >;
}> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT
        provider,
        COUNT(*) AS calls,
        SUM(COALESCE(api_cost_usd, 0)) AS cost_usd,
        AVG(latency_ms) AS avg_latency_ms,
        SUM(CASE WHEN cache_hit THEN 1 ELSE 0 END)::float / COUNT(*) AS cache_hit_rate
      FROM foundation_model_usage
      WHERE org_id = $1
        ${startDate ? "AND created_at >= $2" : ""}
        ${endDate ? "AND created_at <= $3" : ""}
      GROUP BY provider`,
      [orgId, startDate, endDate].filter(Boolean)
    );

    const byProvider: Record<
      string,
      {
        calls: number;
        costUsd: number;
        avgLatencyMs: number;
        cacheHitRate: number;
      }
    > = {};
    let totalCostUsd = 0;
    let totalCalls = 0;

    for (const row of result.rows) {
      const calls = Number.parseInt(row.calls, 10);
      const costUsd = Number.parseFloat(row.cost_usd);
      const avgLatencyMs = Number.parseFloat(row.avg_latency_ms);
      const cacheHitRate = Number.parseFloat(row.cache_hit_rate);

      byProvider[row.provider] = {
        calls,
        costUsd,
        avgLatencyMs: Number.isFinite(avgLatencyMs)
          ? Math.round(avgLatencyMs)
          : 0,
        cacheHitRate: Number.isFinite(cacheHitRate) ? cacheHitRate : 0,
      };
      totalCostUsd += Number.isFinite(costUsd) ? costUsd : 0;
      totalCalls += Number.isFinite(calls) ? calls : 0;
    }

    return {
      totalCostUsd,
      totalCalls,
      byProvider,
    };
  });
}
