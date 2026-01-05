/* eslint-disable no-console */
/**
 * BenchBot Forecast Telemetry Service
 *
 * REASONING:
 * Centralized service for collecting and querying forecast performance metrics.
 * Provides real-time visibility into model accuracy, runtime, and costs.
 *
 * DESIGN DECISIONS:
 * - Aggregates data from existing tables (model_history, forecast_metrics, foundation_model_usage)
 * - Org-scoped security enforced at query level
 * - Efficient time-series queries with indexed timestamps
 * - Supports real-time dashboards and alerting
 */

import { withPgClient } from "./db";
// PoolClient intentionally unused; keep import for shared type signatures.

// ============================================================================
// Type Definitions
// ============================================================================

export interface ForecastTelemetryStats {
  totalForecasts: number;
  avgRuntimeMs: number;
  avgMae: number;
  avgSmape: number;
  modelDistribution: Record<string, number>;
  accuracyTrend: Array<{
    date: string;
    avgMae: number;
    avgSmape: number;
    forecastCount: number;
  }>;
  augmentationStats: {
    totalAugmented: number;
    successRate: number;
    policyDistribution: Record<string, number>;
  };
}

export interface FoundationModelTelemetry {
  totalCalls: number;
  totalCostUsd: number;
  avgLatencyMs: number;
  cacheHitRate: number;
  providerBreakdown: Array<{
    provider: string;
    calls: number;
    costUsd: number;
    avgLatencyMs: number;
  }>;
  budgetStatus: {
    monthlyBudgetUsd: number;
    currentSpendUsd: number;
    percentUsed: number;
    daysRemaining: number;
  } | null;
}

export interface ModelPerformanceTrend {
  modelName: string;
  metricName: string;
  trend: Array<{
    date: string;
    mae: number;
    smape: number;
    sampleSize: number;
  }>;
}

export interface AccuracyAlert {
  id: string;
  severity: "warning" | "critical";
  message: string;
  metric: string;
  currentMae: number;
  baselineMae: number;
  degradationPercent: number;
  detectedAt: Date;
}

// ============================================================================
// Telemetry Service
// ============================================================================

export function logError(event: string, payload: Record<string, unknown>) {
  // Simple console-based logger; hook into real telemetry later
  console.error(`[telemetry] ${event}`, payload);
}

export function logInfo(event: string, payload: Record<string, unknown>) {
  console.info(`[telemetry] ${event}`, payload);
}

export function logWarn(event: string, payload: Record<string, unknown>) {
  console.warn(`[telemetry] ${event}`, payload);
}

export class ForecastTelemetryService {
  /**
   * Get comprehensive forecast performance statistics for an org
   *
   * @param orgId - Organization ID
   * @param daysBack - Number of days to look back (default: 30)
   * @returns Aggregated telemetry statistics
   */
  async getForecastStats(
    orgId: string,
    daysBack: number = 30
  ): Promise<ForecastTelemetryStats> {
    return withPgClient(async client => {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysBack);

      // Total forecasts and avg runtime
      const overallQuery = `
        SELECT
          COUNT(*) as total_forecasts,
          AVG(runtime_ms) as avg_runtime_ms,
          AVG(mae) as avg_mae,
          AVG(smape) as avg_smape
        FROM forecast_metrics
        WHERE org_id = $1
          AND forecast_date >= $2
          AND mae IS NOT NULL
      `;
      const overallResult = await client.query(overallQuery, [
        orgId,
        cutoffDate,
      ]);
      const overall = overallResult.rows[0];

      // Model distribution
      const modelDistQuery = `
        SELECT
          model_used,
          COUNT(*) as count
        FROM forecast_metrics
        WHERE org_id = $1
          AND forecast_date >= $2
        GROUP BY model_used
        ORDER BY count DESC
      `;
      const modelDistResult = await client.query(modelDistQuery, [
        orgId,
        cutoffDate,
      ]);
      const modelDistribution: Record<string, number> = {};
      modelDistResult.rows.forEach(row => {
        modelDistribution[row.model_used] = parseInt(row.count);
      });

      // Accuracy trend (daily aggregates)
      const trendQuery = `
        SELECT
          DATE(forecast_date) as date,
          AVG(mae) as avg_mae,
          AVG(smape) as avg_smape,
          COUNT(*) as forecast_count
        FROM forecast_metrics
        WHERE org_id = $1
          AND forecast_date >= $2
          AND mae IS NOT NULL
        GROUP BY DATE(forecast_date)
        ORDER BY DATE(forecast_date) DESC
        LIMIT 30
      `;
      const trendResult = await client.query(trendQuery, [orgId, cutoffDate]);
      const accuracyTrend = trendResult.rows.map(row => ({
        date: row.date,
        avgMae: parseFloat(row.avg_mae) || 0,
        avgSmape: parseFloat(row.avg_smape) || 0,
        forecastCount: parseInt(row.forecast_count),
      }));

      // Augmentation stats
      const augmentQuery = `
        SELECT
          augment_policy,
          COUNT(*) as count,
          AVG(CASE WHEN mae < 50 THEN 1 ELSE 0 END) as success_rate
        FROM forecast_metrics
        WHERE org_id = $1
          AND forecast_date >= $2
          AND augment_policy IS NOT NULL
          AND augment_policy != 'none'
        GROUP BY augment_policy
      `;
      const augmentResult = await client.query(augmentQuery, [
        orgId,
        cutoffDate,
      ]);
      const policyDistribution: Record<string, number> = {};
      let totalAugmented = 0;
      let avgSuccessRate = 0;

      augmentResult.rows.forEach(row => {
        const count = parseInt(row.count);
        policyDistribution[row.augment_policy] = count;
        totalAugmented += count;
        avgSuccessRate += parseFloat(row.success_rate) * count;
      });

      const successRate =
        totalAugmented > 0 ? avgSuccessRate / totalAugmented : 0;

      return {
        totalForecasts: parseInt(overall.total_forecasts) || 0,
        avgRuntimeMs: parseFloat(overall.avg_runtime_ms) || 0,
        avgMae: parseFloat(overall.avg_mae) || 0,
        avgSmape: parseFloat(overall.avg_smape) || 0,
        modelDistribution,
        accuracyTrend,
        augmentationStats: {
          totalAugmented,
          successRate,
          policyDistribution,
        },
      };
    });
  }

  /**
   * Get foundation model usage telemetry
   *
   * @param orgId - Organization ID
   * @param daysBack - Number of days to look back (default: 30)
   * @returns Foundation model telemetry data
   */
  async getFoundationModelTelemetry(
    orgId: string,
    daysBack: number = 30
  ): Promise<FoundationModelTelemetry> {
    return withPgClient(async client => {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysBack);

      // Overall stats
      const overallQuery = `
        SELECT
          COUNT(*) as total_calls,
          SUM(COALESCE(api_cost_usd, 0)) as total_cost_usd,
          AVG(latency_ms) as avg_latency_ms,
          AVG(CASE WHEN cache_hit THEN 1.0 ELSE 0.0 END) as cache_hit_rate
        FROM foundation_model_usage
        WHERE org_id = $1
          AND created_at >= $2
      `;
      const overallResult = await client.query(overallQuery, [
        orgId,
        cutoffDate,
      ]);
      const overall = overallResult.rows[0];

      // Provider breakdown
      const providerQuery = `
        SELECT
          provider,
          COUNT(*) as calls,
          SUM(COALESCE(api_cost_usd, 0)) as cost_usd,
          AVG(latency_ms) as avg_latency_ms
        FROM foundation_model_usage
        WHERE org_id = $1
          AND created_at >= $2
        GROUP BY provider
        ORDER BY calls DESC
      `;
      const providerResult = await client.query(providerQuery, [
        orgId,
        cutoffDate,
      ]);
      const providerBreakdown = providerResult.rows.map(row => ({
        provider: row.provider,
        calls: parseInt(row.calls),
        costUsd: parseFloat(row.cost_usd) || 0,
        avgLatencyMs: parseFloat(row.avg_latency_ms) || 0,
      }));

      // Budget status
      const budgetQuery = `
        SELECT
          monthly_budget_usd,
          current_spend_usd,
          last_reset_at
        FROM foundation_model_budgets
        WHERE org_id = $1
          AND provider = 'all'
      `;
      const budgetResult = await client.query(budgetQuery, [orgId]);
      let budgetStatus = null;

      if (budgetResult.rows.length > 0) {
        const budget = budgetResult.rows[0];
        const monthlyBudget = parseFloat(budget.monthly_budget_usd);
        const currentSpend = parseFloat(budget.current_spend_usd);
        const percentUsed =
          monthlyBudget > 0 ? (currentSpend / monthlyBudget) * 100 : 0;

        const lastReset = new Date(budget.last_reset_at);
        const nextReset = new Date(lastReset);
        nextReset.setMonth(nextReset.getMonth() + 1);
        const daysRemaining = Math.ceil(
          (nextReset.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        );

        budgetStatus = {
          monthlyBudgetUsd: monthlyBudget,
          currentSpendUsd: currentSpend,
          percentUsed: Math.round(percentUsed * 10) / 10,
          daysRemaining,
        };
      }

      return {
        totalCalls: parseInt(overall.total_calls) || 0,
        totalCostUsd: parseFloat(overall.total_cost_usd) || 0,
        avgLatencyMs: parseFloat(overall.avg_latency_ms) || 0,
        cacheHitRate: parseFloat(overall.cache_hit_rate) || 0,
        providerBreakdown,
        budgetStatus,
      };
    });
  }

  /**
   * Get model performance trends over time
   *
   * @param orgId - Organization ID
   * @param modelName - Model name to track (optional, defaults to all models)
   * @param daysBack - Number of days to look back (default: 30)
   * @returns Array of performance trends per model
   */
  async getModelPerformanceTrends(
    orgId: string,
    modelName?: string,
    daysBack: number = 30
  ): Promise<ModelPerformanceTrend[]> {
    return withPgClient(async client => {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysBack);

      const query = `
        SELECT
          model_used,
          metric,
          DATE(retrain_date) as date,
          AVG(mae) as mae,
          AVG(smape) as smape,
          AVG(sample_size) as sample_size
        FROM model_history
        WHERE org_id = $1
          AND retrain_date >= $2
          ${modelName ? "AND model_used = $3" : ""}
        GROUP BY model_used, metric, DATE(retrain_date)
        ORDER BY model_used, metric, DATE(retrain_date) DESC
      `;

      const params = modelName
        ? [orgId, cutoffDate, modelName]
        : [orgId, cutoffDate];
      const result = await client.query(query, params);

      // Group by model and metric
      const trendMap = new Map<string, ModelPerformanceTrend>();

      result.rows.forEach(row => {
        const key = `${row.model_used}:${row.metric}`;
        if (!trendMap.has(key)) {
          trendMap.set(key, {
            modelName: row.model_used,
            metricName: row.metric,
            trend: [],
          });
        }

        trendMap.get(key)!.trend.push({
          date: row.date,
          mae: parseFloat(row.mae) || 0,
          smape: parseFloat(row.smape) || 0,
          sampleSize: parseInt(row.sample_size) || 0,
        });
      });

      return Array.from(trendMap.values());
    });
  }

  /**
   * Detect forecast accuracy degradation and generate alerts
   *
   * @param orgId - Organization ID
   * @param thresholdPercent - Alert if accuracy degrades by more than this % (default: 20)
   * @returns Array of accuracy alerts
   */
  async detectAccuracyDegradation(
    orgId: string,
    thresholdPercent: number = 20
  ): Promise<AccuracyAlert[]> {
    return withPgClient(async client => {
      // Compare recent accuracy (last 7 days) vs baseline (30-7 days ago)
      const recentQuery = `
        SELECT
          metric,
          model_used,
          AVG(mae) as recent_mae,
          AVG(smape) as recent_smape,
          COUNT(*) as recent_count
        FROM forecast_metrics
        WHERE org_id = $1
          AND forecast_date >= NOW() - INTERVAL '7 days'
          AND mae IS NOT NULL
        GROUP BY metric, model_used
        HAVING COUNT(*) >= 3
      `;

      const baselineQuery = `
        SELECT
          metric,
          model_used,
          AVG(mae) as baseline_mae,
          AVG(smape) as baseline_smape
        FROM forecast_metrics
        WHERE org_id = $1
          AND forecast_date >= NOW() - INTERVAL '30 days'
          AND forecast_date < NOW() - INTERVAL '7 days'
          AND mae IS NOT NULL
        GROUP BY metric, model_used
        HAVING COUNT(*) >= 3
      `;

      const [recentResult, baselineResult] = await Promise.all([
        client.query(recentQuery, [orgId]),
        client.query(baselineQuery, [orgId]),
      ]);

      // Build baseline map
      const baselineMap = new Map<string, { mae: number; smape: number }>();
      baselineResult.rows.forEach(row => {
        const key = `${row.metric}:${row.model_used}`;
        baselineMap.set(key, {
          mae: parseFloat(row.baseline_mae),
          smape: parseFloat(row.baseline_smape),
        });
      });

      // Detect degradation
      const alerts: AccuracyAlert[] = [];

      recentResult.rows.forEach(row => {
        const key = `${row.metric}:${row.model_used}`;
        const baseline = baselineMap.get(key);

        if (!baseline) return; // No baseline to compare against

        const recentMae = parseFloat(row.recent_mae);
        const degradationPercent =
          ((recentMae - baseline.mae) / baseline.mae) * 100;

        if (degradationPercent > thresholdPercent) {
          const severity = degradationPercent > 40 ? "critical" : "warning";

          alerts.push({
            id: `${orgId}:${row.metric}:${row.model_used}:${Date.now()}`,
            severity,
            message: `Forecast accuracy for ${row.metric} (${row.model_used}) degraded by ${Math.round(degradationPercent)}%`,
            metric: row.metric,
            currentMae: recentMae,
            baselineMae: baseline.mae,
            degradationPercent: Math.round(degradationPercent * 10) / 10,
            detectedAt: new Date(),
          });
        }
      });

      return alerts;
    });
  }
}

// Singleton instance
let telemetryServiceInstance: ForecastTelemetryService | null = null;

export function getTelemetryService(): ForecastTelemetryService {
  if (!telemetryServiceInstance) {
    telemetryServiceInstance = new ForecastTelemetryService();
  }
  return telemetryServiceInstance;
}
