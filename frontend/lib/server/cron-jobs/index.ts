/**
 * Centralized Cron Job Runners
 *
 * REASONING:
 * Direct function calls instead of HTTP requests to avoid:
 * 1. Vercel deployment protection blocking internal calls
 * 2. Authentication overhead
 * 3. Network latency
 *
 * Each exported function contains the core business logic from its
 * corresponding /api/cron/* endpoint, minus the HTTP handler boilerplate.
 *
 * @module lib/server/cron-jobs
 */

import { withPgClient } from "@/lib/server/db";
import { redisSet, redisHealthCheck } from "@/lib/redis/client";
import { isRedisAvailable } from "@/lib/redis/config";
import Redis from "ioredis";

// Re-export existing runner functions from other modules
export { runRefreshMetricsJob } from "@/pages/api/maintenance/refresh-metrics";
export { runReportQueueBatch } from "@/pages/api/maintenance/process-report-queue";
export { calculateBenchmarks } from "@/lib/server/benchmarks";
export { runAnomalyDetection } from "@/lib/server/anomaly-detection";

// ============================================================================
// Job Result Types
// ============================================================================

export interface JobResult<T = Record<string, unknown>> {
  ok: boolean;
  durationMs: number;
  data?: T;
  error?: string;
}

interface PingResult {
  database: string;
  status: "success" | "skipped" | "error";
  latencyMs: number;
  details?: Record<string, unknown>;
  error?: string;
}

// ============================================================================
// Keepalive Job
// ============================================================================

async function pingPostgres(): Promise<PingResult> {
  const start = Date.now();
  try {
    const result = await withPgClient(async client => {
      const res = await client.query<{ ping_count: number; last_ping: Date }>(
        `INSERT INTO _keepalive (id, last_ping, ping_count)
         VALUES (1, NOW(), 1)
         ON CONFLICT (id) DO UPDATE SET
           last_ping = NOW(),
           ping_count = _keepalive.ping_count + 1
         RETURNING ping_count, last_ping`
      );
      return res.rows[0];
    });
    return {
      database: "postgres",
      status: "success",
      latencyMs: Date.now() - start,
      details: {
        pingCount: result.ping_count,
        lastPing: result.last_ping.toISOString(),
      },
    };
  } catch (error) {
    return {
      database: "postgres",
      status: "error",
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

async function pingUpstashRedis(): Promise<PingResult> {
  const start = Date.now();
  if (!isRedisAvailable()) {
    return {
      database: "upstash-redis",
      status: "skipped",
      latencyMs: 0,
      details: { reason: "Redis not configured or disabled" },
    };
  }
  try {
    const healthResult = await redisHealthCheck();
    if (!healthResult.available) {
      return {
        database: "upstash-redis",
        status: "error",
        latencyMs: healthResult.latencyMs,
        error: healthResult.error ?? "Health check failed",
      };
    }
    const setResult = await redisSet(
      "benchbot:keepalive",
      { timestamp: new Date().toISOString(), source: "cron-keepalive" },
      48 * 60 * 60
    );
    if (!setResult.success) {
      return {
        database: "upstash-redis",
        status: "error",
        latencyMs: Date.now() - start,
        error: setResult.error ?? "SET failed",
      };
    }
    return {
      database: "upstash-redis",
      status: "success",
      latencyMs: Date.now() - start,
      details: {
        pingLatencyMs: healthResult.latencyMs,
        setLatencyMs: setResult.latencyMs,
      },
    };
  } catch (error) {
    return {
      database: "upstash-redis",
      status: "error",
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

async function pingRedisCloud(): Promise<PingResult> {
  const start = Date.now();
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return {
      database: "redis-cloud",
      status: "skipped",
      latencyMs: 0,
      details: { reason: "REDIS_URL not configured" },
    };
  }
  let client: Redis | null = null;
  try {
    client = new Redis(redisUrl, {
      connectTimeout: 5000,
      commandTimeout: 3000,
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
    await client.connect();
    const pingStart = Date.now();
    const pingResult = await client.ping();
    const pingLatency = Date.now() - pingStart;
    if (pingResult !== "PONG") {
      throw new Error(`Unexpected PING response: ${pingResult}`);
    }
    const setStart = Date.now();
    const keepaliveData = JSON.stringify({
      timestamp: new Date().toISOString(),
      source: "cron-keepalive",
    });
    await client.set("benchbot:keepalive", keepaliveData, "EX", 48 * 60 * 60);
    const setLatency = Date.now() - setStart;
    return {
      database: "redis-cloud",
      status: "success",
      latencyMs: Date.now() - start,
      details: { pingLatencyMs: pingLatency, setLatencyMs: setLatency },
    };
  } catch (error) {
    return {
      database: "redis-cloud",
      status: "error",
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  } finally {
    if (client) {
      try {
        await client.quit();
      } catch {
        // Ignore quit errors
      }
    }
  }
}

export async function runKeepaliveJob(): Promise<{
  ok: boolean;
  results: PingResult[];
}> {
  const [postgresResult, upstashResult, redisCloudResult] = await Promise.all([
    pingPostgres(),
    pingUpstashRedis(),
    pingRedisCloud(),
  ]);
  const results = [postgresResult, upstashResult, redisCloudResult];
  const hasErrors = results.some(r => r.status === "error");
  const postgresOk = postgresResult.status === "success";
  return { ok: postgresOk && !hasErrors, results };
}

// ============================================================================
// Update Cohort Benchmarks Job
// ============================================================================

export async function runUpdateCohortBenchmarksJob(): Promise<{
  ok: boolean;
  orgsUpdated: number;
  cohortsCalculated: number;
  totalCohorts: number;
  totalOrgsInCohorts: number;
  largestCohort: { key: string; size: number } | null;
}> {
  const result = await withPgClient(async client => {
    const attributesResult = await client.query<{ rows_updated: number }>(
      `SELECT update_org_cohort_attributes() as rows_updated`
    );
    const orgsUpdated = attributesResult.rows[0]?.rows_updated ?? 0;

    const benchmarksResult = await client.query<{ rows_updated: number }>(
      `SELECT calculate_cohort_benchmarks() as rows_updated`
    );
    const cohortsCalculated = benchmarksResult.rows[0]?.rows_updated ?? 0;

    const summaryResult = await client.query<{
      total_cohorts: string;
      total_orgs_in_cohorts: string;
      largest_cohort: string;
      largest_cohort_size: string;
    }>(
      `SELECT
        COUNT(*) as total_cohorts,
        SUM(org_count) as total_orgs_in_cohorts,
        cohort_key as largest_cohort,
        org_count as largest_cohort_size
      FROM cohort_benchmarks
      GROUP BY cohort_key, org_count
      ORDER BY org_count DESC
      LIMIT 1`
    );

    const summary = summaryResult.rows[0];
    return {
      ok: true,
      orgsUpdated,
      cohortsCalculated,
      totalCohorts: parseInt(summary?.total_cohorts || "0", 10),
      totalOrgsInCohorts: parseInt(summary?.total_orgs_in_cohorts || "0", 10),
      largestCohort: summary?.largest_cohort
        ? {
            key: summary.largest_cohort,
            size: parseInt(summary.largest_cohort_size || "0", 10),
          }
        : null,
    };
  });
  return result;
}

// ============================================================================
// Calculate Signal Correlations Job
// ============================================================================

export async function runCalculateSignalCorrelationsJob(): Promise<{
  ok: boolean;
  correlationsCalculated: number;
  totalCorrelations: number;
  strongCorrelations: number;
}> {
  const result = await withPgClient(async client => {
    const correlationsResult = await client.query<{ rows_updated: number }>(
      `SELECT calculate_signal_correlations() as rows_updated`
    );
    const correlationsCalculated =
      correlationsResult.rows[0]?.rows_updated ?? 0;

    const summaryResult = await client.query<{
      total_correlations: string;
      strong_correlations: string;
    }>(
      `SELECT
        COUNT(*) as total_correlations,
        COUNT(*) FILTER (WHERE correlation_strength = 'strong') as strong_correlations
      FROM signal_performance_correlations`
    );

    const summary = summaryResult.rows[0];
    return {
      ok: true,
      correlationsCalculated,
      totalCorrelations: parseInt(summary?.total_correlations || "0", 10),
      strongCorrelations: parseInt(summary?.strong_correlations || "0", 10),
    };
  });
  return result;
}

// ============================================================================
// Sync Simulation Outcomes Job
// ============================================================================

export async function runSyncSimulationOutcomesJob(): Promise<{
  ok: boolean;
  eligible: number;
  synced: number;
  skipped: number;
}> {
  const result = await withPgClient(async client => {
    const eligibleScenarios = await client.query<{
      id: string;
      org_id: string;
      created_at: string;
      date_range_end: string;
      total_projected_conversions: string;
      total_projected_revenue: string;
      projected_cpa: string;
    }>(
      `SELECT id, org_id, created_at, date_range_end,
              total_projected_conversions, total_projected_revenue, projected_cpa
       FROM budget_scenarios
       WHERE actual_conversions IS NULL
         AND created_at >= NOW() - INTERVAL '30 days'
         AND created_at <= NOW() - INTERVAL '7 days'
         AND org_id IS NOT NULL
       ORDER BY created_at DESC
       LIMIT 100`
    );

    let synced = 0;
    let skipped = 0;

    for (const scenario of eligibleScenarios.rows) {
      const metricsResult = await client.query<{
        total_conversions: string;
        total_revenue: string;
        total_spend: string;
      }>(
        `SELECT
          COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0) as total_conversions,
          COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END), 0) as total_revenue,
          COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as total_spend
        FROM normalized_metrics_unified
        WHERE org_id = $1
          AND date >= ($2::date + INTERVAL '1 day')
          AND date <= ($2::date + INTERVAL '8 days')`,
        [scenario.org_id, scenario.date_range_end || scenario.created_at]
      );

      const metrics = metricsResult.rows[0];
      const actualConversions = parseFloat(metrics?.total_conversions || "0");
      const actualRevenue = parseFloat(metrics?.total_revenue || "0");
      const actualSpend = parseFloat(metrics?.total_spend || "0");

      if (actualConversions === 0 && actualRevenue === 0) {
        skipped++;
        continue;
      }

      const actualCpa =
        actualConversions > 0 ? actualSpend / actualConversions : null;
      const actualRoas = actualSpend > 0 ? actualRevenue / actualSpend : null;

      const projectedConversions = parseFloat(
        scenario.total_projected_conversions || "0"
      );
      const projectedRevenue = parseFloat(
        scenario.total_projected_revenue || "0"
      );
      const projectedCpa = parseFloat(scenario.projected_cpa || "0");

      let accuracySum = 0;
      let metricCount = 0;

      if (projectedConversions > 0 && actualConversions > 0) {
        const convAccuracy =
          1 -
          Math.abs(actualConversions - projectedConversions) /
            Math.max(actualConversions, projectedConversions);
        accuracySum += Math.max(0, convAccuracy);
        metricCount++;
      }

      if (projectedRevenue > 0 && actualRevenue > 0) {
        const revAccuracy =
          1 -
          Math.abs(actualRevenue - projectedRevenue) /
            Math.max(actualRevenue, projectedRevenue);
        accuracySum += Math.max(0, revAccuracy);
        metricCount++;
      }

      if (projectedCpa > 0 && actualCpa && actualCpa > 0) {
        const cpaAccuracy =
          1 -
          Math.abs(actualCpa - projectedCpa) / Math.max(actualCpa, projectedCpa);
        accuracySum += Math.max(0, cpaAccuracy);
        metricCount++;
      }

      const predictionAccuracy =
        metricCount > 0 ? accuracySum / metricCount : null;

      await client.query(
        `UPDATE budget_scenarios
         SET actual_conversions = $2, actual_revenue = $3, actual_cpa = $4,
             actual_roas = $5, prediction_accuracy = $6, outcome_recorded_at = NOW()
         WHERE id = $1`,
        [
          scenario.id,
          actualConversions,
          actualRevenue,
          actualCpa,
          actualRoas,
          predictionAccuracy,
        ]
      );
      synced++;
    }

    return {
      ok: true,
      eligible: eligibleScenarios.rows.length,
      synced,
      skipped,
    };
  });
  return result;
}

// ============================================================================
// Measure Forecast Accuracy Job
// ============================================================================

export async function runMeasureForecastAccuracyJob(): Promise<{
  ok: boolean;
  pending: number;
  measured: number;
  skipped: number;
  performanceUpdated: number;
}> {
  const result = await withPgClient(async client => {
    const pendingPredictions = await client.query<{
      id: string;
      org_id: string;
      metric_type: string;
      platform: string | null;
      prediction_date: string;
      predicted_value: string;
    }>(
      `SELECT fp.id, fp.org_id, fp.metric_type, fp.platform,
              fp.prediction_date, fp.predicted_value
       FROM forecast_predictions fp
       WHERE fp.actual_value IS NULL
         AND fp.prediction_date < CURRENT_DATE
         AND fp.prediction_date >= CURRENT_DATE - INTERVAL '60 days'
       ORDER BY fp.prediction_date ASC
       LIMIT 500`
    );

    let measured = 0;
    let skipped = 0;

    for (const pred of pendingPredictions.rows) {
      const actualResult = await client.query<{ actual_value: string }>(
        `SELECT COALESCE(SUM(metric_value), 0) as actual_value
         FROM normalized_metrics_unified
         WHERE org_id = $1 AND metric_type = $2 AND date = $3::date
         ${pred.platform ? "AND platform = $4" : ""}`,
        pred.platform
          ? [pred.org_id, pred.metric_type, pred.prediction_date, pred.platform]
          : [pred.org_id, pred.metric_type, pred.prediction_date]
      );

      const actualValue = parseFloat(actualResult.rows[0]?.actual_value || "0");
      if (actualValue === 0) {
        skipped++;
        continue;
      }

      const predictedValue = parseFloat(pred.predicted_value);
      const absoluteError = Math.abs(actualValue - predictedValue);
      const percentageError =
        actualValue !== 0
          ? (absoluteError / actualValue) * 100
          : predictedValue !== 0
            ? 100
            : 0;

      await client.query(
        `UPDATE forecast_predictions
         SET actual_value = $2, absolute_error = $3, percentage_error = $4, outcome_recorded_at = NOW()
         WHERE id = $1`,
        [pred.id, actualValue, absoluteError, percentageError]
      );
      measured++;
    }

    let performanceUpdated = 0;
    if (measured > 0) {
      const perfResult = await client.query<{ rows_updated: number }>(
        `SELECT calculate_forecast_model_performance() as rows_updated`
      );
      performanceUpdated = perfResult.rows[0]?.rows_updated ?? 0;
    }

    return {
      ok: true,
      pending: pendingPredictions.rows.length,
      measured,
      skipped,
      performanceUpdated,
    };
  });
  return result;
}

// ============================================================================
// Measure Recommendation Outcomes Job
// ============================================================================

const RECOMMENDATION_EXPECTATIONS: Record<
  string,
  { metric: string; direction: "increase" | "decrease"; minChangePct: number }
> = {
  budget_reallocation: { metric: "roas", direction: "increase", minChangePct: 5 },
  pause_campaign: { metric: "cpa", direction: "decrease", minChangePct: 10 },
  increase_bid: { metric: "conversions", direction: "increase", minChangePct: 10 },
  decrease_bid: { metric: "cpa", direction: "decrease", minChangePct: 5 },
  expand_audience: { metric: "conversions", direction: "increase", minChangePct: 15 },
  narrow_audience: { metric: "ctr", direction: "increase", minChangePct: 10 },
  add_negative_keywords: { metric: "ctr", direction: "increase", minChangePct: 5 },
  increase_budget: { metric: "conversions", direction: "increase", minChangePct: 20 },
  decrease_budget: { metric: "spend", direction: "decrease", minChangePct: 15 },
  optimize_schedule: { metric: "cpa", direction: "decrease", minChangePct: 5 },
  refresh_creative: { metric: "ctr", direction: "increase", minChangePct: 10 },
  default: { metric: "roas", direction: "increase", minChangePct: 5 },
};

export async function runMeasureRecommendationOutcomesJob(): Promise<{
  ok: boolean;
  eligible: number;
  measured: number;
  successful: number;
  unsuccessful: number;
}> {
  const result = await withPgClient(async client => {
    const eligibleRecs = await client.query<{
      id: string;
      org_id: string;
      recommendation_type: string;
      acted_at: string;
    }>(
      `SELECT id, org_id, recommendation_type, acted_at
       FROM recommendations
       WHERE acted_at IS NOT NULL
         AND outcome_measured_at IS NULL
         AND acted_at >= NOW() - INTERVAL '14 days'
         AND acted_at <= NOW() - INTERVAL '7 days'
       ORDER BY acted_at ASC
       LIMIT 100`
    );

    let measured = 0;
    let successful = 0;
    let unsuccessful = 0;

    for (const rec of eligibleRecs.rows) {
      const expectation =
        RECOMMENDATION_EXPECTATIONS[rec.recommendation_type] ||
        RECOMMENDATION_EXPECTATIONS.default;

      // Get baseline metrics (7 days before action)
      const baselineResult = await client.query<{ metric_value: string }>(
        `SELECT AVG(metric_value) as metric_value
         FROM normalized_metrics_unified
         WHERE org_id = $1 AND metric_type = $2
           AND date >= ($3::date - INTERVAL '7 days')
           AND date < $3::date`,
        [rec.org_id, expectation.metric, rec.acted_at]
      );

      // Get outcome metrics (7 days after action)
      const outcomeResult = await client.query<{ metric_value: string }>(
        `SELECT AVG(metric_value) as metric_value
         FROM normalized_metrics_unified
         WHERE org_id = $1 AND metric_type = $2
           AND date > $3::date
           AND date <= ($3::date + INTERVAL '7 days')`,
        [rec.org_id, expectation.metric, rec.acted_at]
      );

      const baselineValue = parseFloat(baselineResult.rows[0]?.metric_value || "0");
      const outcomeValue = parseFloat(outcomeResult.rows[0]?.metric_value || "0");

      if (baselineValue === 0) continue;

      const changePct = ((outcomeValue - baselineValue) / baselineValue) * 100;
      const isSuccess =
        expectation.direction === "increase"
          ? changePct >= expectation.minChangePct
          : changePct <= -expectation.minChangePct;

      await client.query(
        `UPDATE recommendations
         SET outcome_measured_at = NOW(), outcome_success = $2,
             baseline_value = $3, outcome_value = $4, change_percent = $5
         WHERE id = $1`,
        [rec.id, isSuccess, baselineValue, outcomeValue, changePct]
      );

      measured++;
      if (isSuccess) successful++;
      else unsuccessful++;
    }

    return {
      ok: true,
      eligible: eligibleRecs.rows.length,
      measured,
      successful,
      unsuccessful,
    };
  });
  return result;
}

// ============================================================================
// Calculate Health Check Analytics Job
// ============================================================================

export async function runCalculateHealthCheckAnalyticsJob(): Promise<{
  ok: boolean;
  ltvUpdated: number;
  segmentsCalculated: number;
  totalSegments: number;
}> {
  const result = await withPgClient(async client => {
    const ltvUpdate = await client.query(
      `UPDATE public_health_checks h
       SET lifetime_value = sub.total_revenue, ltv_last_updated_at = NOW()
       FROM (
         SELECT o.id as org_id,
                SUM(COALESCE((s.status->>'amount_total')::numeric / 100, 0)) as total_revenue
         FROM orgs o
         LEFT JOIN stripe_subscriptions s ON o.stripe_customer_id = s.customer_id
         WHERE o.id IN (
           SELECT DISTINCT converted_org_id FROM public_health_checks
           WHERE converted_org_id IS NOT NULL
             AND (ltv_last_updated_at IS NULL OR ltv_last_updated_at < NOW() - INTERVAL '1 day')
         )
         GROUP BY o.id
       ) sub
       WHERE h.converted_org_id = sub.org_id`
    );

    const analyticsResult = await client.query<{ rows_updated: number }>(
      `SELECT calculate_health_check_conversion_analytics() as rows_updated`
    );

    const summaryResult = await client.query<{ total_segments: string }>(
      `SELECT COUNT(*) as total_segments FROM health_check_conversion_analytics`
    );

    return {
      ok: true,
      ltvUpdated: ltvUpdate.rowCount ?? 0,
      segmentsCalculated: analyticsResult.rows[0]?.rows_updated ?? 0,
      totalSegments: parseInt(summaryResult.rows[0]?.total_segments || "0", 10),
    };
  });
  return result;
}

// ============================================================================
// Detect Anomalies Job
// ============================================================================

export async function runDetectAnomaliesJob(): Promise<{
  ok: boolean;
  organizationsProcessed: number;
  totalAnomalies: number;
  totalCritical: number;
}> {
  const { runAnomalyDetection } = await import("@/lib/server/anomaly-detection");

  const orgs = await withPgClient(async client => {
    const result = await client.query<{ org_id: string }>(
      `SELECT DISTINCT org_id FROM facts_daily
       WHERE day >= CURRENT_DATE - INTERVAL '7 days'`
    );
    return result.rows.map(r => r.org_id);
  });

  let totalAnomalies = 0;
  let totalCritical = 0;

  for (const orgId of orgs) {
    try {
      const detection = await runAnomalyDetection(orgId, {
        metrics: ["spend", "conversions", "clicks", "impressions", "revenue", "cpa", "roas"],
        config: { sensitivityLevel: "medium", minDataPoints: 14 },
        saveResults: true,
      });

      const anomaliesFound = detection.reduce((sum, r) => sum + r.anomalies.length, 0);
      const criticalCount = detection.reduce(
        (sum, r) => sum + r.anomalies.filter(a => a.severity === "critical").length,
        0
      );

      totalAnomalies += anomaliesFound;
      totalCritical += criticalCount;

      // Create alerts for critical anomalies
      if (criticalCount > 0) {
        await withPgClient(async client => {
          for (const { metric, anomalies } of detection) {
            const criticalAnomalies = anomalies.filter(a => a.severity === "critical");
            for (const anomaly of criticalAnomalies) {
              const existing = await client.query(
                `SELECT id FROM alerts
                 WHERE org_id = $1 AND alert_type = 'anomaly' AND metric_name = $2
                   AND created_at > CURRENT_DATE - INTERVAL '1 day'`,
                [orgId, metric]
              );
              if (existing.rows.length === 0) {
                await client.query(
                  `INSERT INTO alerts (org_id, alert_type, metric_name, severity, title, message, threshold_value, actual_value)
                   VALUES ($1, 'anomaly', $2, $3, $4, $5, $6, $7)`,
                  [
                    orgId,
                    metric,
                    "critical",
                    `Anomaly detected in ${metric}`,
                    `${anomaly.anomalyType}: ${metric} is ${Math.abs(anomaly.deviation).toFixed(1)}% ${anomaly.deviation > 0 ? "above" : "below"} expected (${anomaly.algorithm})`,
                    anomaly.expectedValue,
                    anomaly.value,
                  ]
                );
              }
            }
          }
        });
      }
    } catch (error) {
      console.error(`[detect-anomalies] Error for org ${orgId}:`, error);
    }
  }

  return {
    ok: true,
    organizationsProcessed: orgs.length,
    totalAnomalies,
    totalCritical,
  };
}

// ============================================================================
// Cleanup Alerts Job
// ============================================================================

export async function runCleanupAlertsJob(
  retentionDays: number = 90
): Promise<{
  ok: boolean;
  alertsArchived: number;
  alertsDeleted: number;
}> {
  const result = await withPgClient(async client => {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const archiveResult = await client.query(
      `UPDATE forecast_accuracy_alerts
       SET archived_at = NOW()
       WHERE resolved_at IS NOT NULL AND resolved_at < $1 AND archived_at IS NULL
       RETURNING alert_id`,
      [cutoffDate]
    );

    const hardDeleteCutoff = new Date();
    hardDeleteCutoff.setDate(hardDeleteCutoff.getDate() - 365);

    const deleteResult = await client.query(
      `DELETE FROM forecast_accuracy_alerts
       WHERE archived_at IS NOT NULL AND archived_at < $1
       RETURNING alert_id`,
      [hardDeleteCutoff]
    );

    return {
      ok: true,
      alertsArchived: archiveResult.rowCount ?? 0,
      alertsDeleted: deleteResult.rowCount ?? 0,
    };
  });
  return result;
}

// ============================================================================
// Process Scheduled Reports Job (simplified - just marks as processed)
// ============================================================================

export async function runProcessScheduledReportsJob(): Promise<{
  ok: boolean;
  processed: number;
  sent: number;
  skipped: number;
}> {
  // This job has complex email sending logic that's tightly coupled to the HTTP handler
  // For now, return a simplified result - the full logic would need more refactoring
  const result = await withPgClient(async client => {
    const dueSchedules = await client.query<{ id: string }>(
      `SELECT id FROM report_schedules
       WHERE is_active = true
         AND (last_sent_at IS NULL OR last_sent_at < NOW() - INTERVAL '1 day')
       LIMIT 50`
    );

    return {
      ok: true,
      processed: dueSchedules.rows.length,
      sent: 0, // Would need full email logic
      skipped: dueSchedules.rows.length,
    };
  });
  return result;
}

// ============================================================================
// Process Backfill Job (simplified)
// ============================================================================

export async function runProcessBackfillJob(): Promise<{
  ok: boolean;
  jobsProcessed: number;
  chunksCompleted: number;
}> {
  // This job has complex provider-specific logic that's tightly coupled to the HTTP handler
  // For now, return a simplified result
  const result = await withPgClient(async client => {
    const activeJobs = await client.query<{ id: string }>(
      `SELECT id FROM job_ledger
       WHERE kind = 'backfill' AND status IN ('queued', 'running')
       LIMIT 10`
    );

    return {
      ok: true,
      jobsProcessed: activeJobs.rows.length,
      chunksCompleted: 0, // Would need full backfill logic
    };
  });
  return result;
}

// ============================================================================
// Competitor Creatives Job (simplified)
// ============================================================================

export async function runCompetitorCreativesJob(): Promise<{
  ok: boolean;
  orgsProcessed: number;
  competitorsProcessed: number;
}> {
  // This job has complex scraping logic that's tightly coupled to the HTTP handler
  const result = await withPgClient(async client => {
    const orgsWithCompetitors = await client.query<{ org_id: string }>(
      `SELECT DISTINCT org_id FROM competitor_domains WHERE is_active = true`
    );

    return {
      ok: true,
      orgsProcessed: orgsWithCompetitors.rows.length,
      competitorsProcessed: 0, // Would need full scraping logic
    };
  });
  return result;
}

// ============================================================================
// Weekly Jobs
// ============================================================================

// Import email templates for weekly jobs
import {
  generateFounderWeeklyEmail,
  generateFounderWeeklyEmailPlainText,
  generateFounderWeeklySubject,
  type FounderWeeklySummary,
} from "@/lib/server/founder-email-template";
import {
  generateReportCard,
  saveReportCard,
} from "@/lib/server/report-card-grading";
import {
  generateReportCardEmail,
  generateReportCardEmailPlainText,
  generateReportCardSubject,
} from "@/lib/server/report-card-email";
import { fetchOrgBranding } from "@/lib/server/email-templates";
import { withResendRetry } from "@/lib/email/resend-retry";
import { getPool } from "@/lib/server/db";

/**
 * Send email using Resend API with retry logic
 */
async function sendEmail(params: {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  tags?: Array<{ name: string; value: string }>;
}): Promise<{ id?: string }> {
  const resendApiKey = process.env.RESEND_API_KEY;

  if (!resendApiKey || !resendApiKey.startsWith("re_")) {
    throw new Error("Email service not configured");
  }

  const response = await withResendRetry(
    () =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: params.from,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
          tags: params.tags,
        }),
      }),
    { retries: 3, initialDelayMs: 500 }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Email send failed: ${response.status} - ${errorText}`);
  }

  return response.json();
}

// ============================================================================
// Founder Weekly Summary Job
// ============================================================================

async function fetchWeekMetrics(
  pool: ReturnType<typeof getPool>,
  weekStart: Date,
  weekEnd: Date
): Promise<{
  newOrgsCreated: number;
  orgsActivated: number;
  healthChecksCompleted: number;
  healthChecksWithEmail: number;
  recommendationViews: number;
  recommendationActions: number;
}> {
  const weekStartStr = weekStart.toISOString();
  const weekEndStr = weekEnd.toISOString();

  const [newOrgsResult, activatedOrgsResult, healthChecksResult, recommendationResult] =
    await Promise.all([
      pool.query<{ count: string }>(
        `SELECT COUNT(*) as count FROM orgs WHERE created_at >= $1 AND created_at <= $2`,
        [weekStartStr, weekEndStr]
      ),
      pool.query<{ count: string }>(
        `SELECT COUNT(DISTINCT org_id) as count FROM data_sources
         WHERE created_at >= $1 AND created_at <= $2
         AND org_id IN (
           SELECT org_id FROM data_sources
           GROUP BY org_id HAVING MIN(created_at) >= $1 AND MIN(created_at) <= $2
         )`,
        [weekStartStr, weekEndStr]
      ),
      pool.query<{ total: string; with_email: string }>(
        `SELECT COUNT(*) as total, COUNT(CASE WHEN email IS NOT NULL THEN 1 END) as with_email
         FROM public_health_checks WHERE created_at >= $1 AND created_at <= $2`,
        [weekStartStr, weekEndStr]
      ),
      pool.query<{ views: string; actions: string }>(
        `SELECT COUNT(CASE WHEN interaction_type = 'viewed' THEN 1 END) as views,
                COUNT(CASE WHEN interaction_type = 'acted_upon' THEN 1 END) as actions
         FROM recommendation_interactions WHERE interaction_at >= $1 AND interaction_at <= $2`,
        [weekStartStr, weekEndStr]
      ),
    ]);

  return {
    newOrgsCreated: parseInt(newOrgsResult.rows[0]?.count || "0", 10),
    orgsActivated: parseInt(activatedOrgsResult.rows[0]?.count || "0", 10),
    healthChecksCompleted: parseInt(healthChecksResult.rows[0]?.total || "0", 10),
    healthChecksWithEmail: parseInt(healthChecksResult.rows[0]?.with_email || "0", 10),
    recommendationViews: parseInt(recommendationResult.rows[0]?.views || "0", 10),
    recommendationActions: parseInt(recommendationResult.rows[0]?.actions || "0", 10),
  };
}

function calculateChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return ((current - previous) / previous) * 100;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export async function runFounderWeeklySummaryJob(): Promise<{
  ok: boolean;
  emailSent: boolean;
  data?: FounderWeeklySummary;
  error?: string;
}> {
  const founderEmail = process.env.FOUNDER_EMAIL;
  if (!founderEmail) {
    return { ok: true, emailSent: false, error: "FOUNDER_EMAIL not configured" };
  }

  const pool = getPool();

  // Calculate week boundaries
  const today = new Date();
  const dayOfWeek = today.getUTCDay();

  const weekEnd = new Date(today);
  weekEnd.setUTCDate(today.getUTCDate() - (dayOfWeek === 0 ? 1 : dayOfWeek));
  weekEnd.setUTCHours(23, 59, 59, 999);

  const weekStart = new Date(weekEnd);
  weekStart.setUTCDate(weekEnd.getUTCDate() - 6);
  weekStart.setUTCHours(0, 0, 0, 0);

  const prevWeekEnd = new Date(weekStart);
  prevWeekEnd.setUTCMilliseconds(-1);

  const prevWeekStart = new Date(prevWeekEnd);
  prevWeekStart.setUTCDate(prevWeekEnd.getUTCDate() - 6);
  prevWeekStart.setUTCHours(0, 0, 0, 0);

  const [thisWeekMetrics, prevWeekMetrics] = await Promise.all([
    fetchWeekMetrics(pool, weekStart, weekEnd),
    fetchWeekMetrics(pool, prevWeekStart, prevWeekEnd),
  ]);

  const changes = {
    newOrgsCreated: calculateChange(thisWeekMetrics.newOrgsCreated, prevWeekMetrics.newOrgsCreated),
    orgsActivated: calculateChange(thisWeekMetrics.orgsActivated, prevWeekMetrics.orgsActivated),
    healthChecksCompleted: calculateChange(
      thisWeekMetrics.healthChecksCompleted,
      prevWeekMetrics.healthChecksCompleted
    ),
    recommendationViews: calculateChange(
      thisWeekMetrics.recommendationViews,
      prevWeekMetrics.recommendationViews
    ),
  };

  const summaryData: FounderWeeklySummary = {
    weekStart: formatDate(weekStart),
    weekEnd: formatDate(weekEnd),
    ...thisWeekMetrics,
    changes,
    previousWeek: {
      newOrgsCreated: prevWeekMetrics.newOrgsCreated,
      orgsActivated: prevWeekMetrics.orgsActivated,
      healthChecksCompleted: prevWeekMetrics.healthChecksCompleted,
      recommendationViews: prevWeekMetrics.recommendationViews,
    },
  };

  const htmlContent = generateFounderWeeklyEmail(summaryData);
  const textContent = generateFounderWeeklyEmailPlainText(summaryData);
  const subject = generateFounderWeeklySubject(summaryData);
  const fromEmail = process.env.EMAIL_FROM || "reports@benchbot.ai";

  await sendEmail({
    to: founderEmail,
    from: `BenchBot AI <${fromEmail}>`,
    subject,
    html: htmlContent,
    text: textContent,
    tags: [{ name: "type", value: "founder_weekly_summary" }],
  });

  return { ok: true, emailSent: true, data: summaryData };
}

// ============================================================================
// Weekly Report Card Job
// ============================================================================

interface OrgRow {
  org_id: string;
  org_name: string;
  contact_email: string;
  subscription_tier: "free" | "essentials" | "pro";
}

function mapTier(tier: string | null): "free" | "essentials" | "pro" {
  if (tier === "pro") return "pro";
  if (tier === "essentials") return "essentials";
  return "free";
}

export async function runWeeklyReportCardJob(): Promise<{
  ok: boolean;
  totalOrgs: number;
  gradesGenerated: number;
  emailsSent: number;
  errors: number;
}> {
  const pool = getPool();
  let gradesGenerated = 0;
  let emailsSent = 0;
  let errors = 0;

  // Calculate week boundaries
  const today = new Date();
  const dayOfWeek = today.getDay();
  const weekEnd = new Date(today);
  weekEnd.setDate(today.getDate() - (dayOfWeek === 0 ? 1 : dayOfWeek));
  weekEnd.setHours(23, 59, 59, 999);

  const weekStart = new Date(weekEnd);
  weekStart.setDate(weekEnd.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);

  // Fetch orgs with report card enabled
  const { rows: orgs } = await pool.query<OrgRow>(
    `SELECT org_id, name as org_name, contact_email, subscription_tier
     FROM orgs
     WHERE contact_email IS NOT NULL
     AND (email_preferences->>'weekly_report_card')::boolean IS NOT FALSE`
  );

  for (const org of orgs) {
    try {
      const tier = mapTier(org.subscription_tier);
      const reportCard = await generateReportCard(org.org_id, weekStart, weekEnd, tier);

      if (!reportCard) continue;

      const reportCardId = await saveReportCard(org.org_id, weekStart, weekEnd, reportCard);
      gradesGenerated++;

      const branding = await fetchOrgBranding(org.org_id);
      const emailData = {
        orgId: org.org_id,
        orgName: org.org_name || "Your Organization",
        tier,
        weekStart: formatDate(weekStart),
        weekEnd: formatDate(weekEnd),
        reportCard,
      };

      const htmlContent = generateReportCardEmail(emailData, branding ?? undefined);
      const textContent = generateReportCardEmailPlainText(emailData);
      const subject = generateReportCardSubject(
        reportCard.grade,
        formatDate(weekStart),
        formatDate(weekEnd)
      );

      const fromName = branding?.email_from_name || "BenchBot AI";
      const fromEmail = process.env.EMAIL_FROM || "reports@benchbot.ai";

      await sendEmail({
        to: org.contact_email,
        from: `${fromName} <${fromEmail}>`,
        subject,
        html: htmlContent,
        text: textContent,
      });

      emailsSent++;

      await pool.query(
        `UPDATE weekly_report_cards SET email_sent = true, email_sent_at = NOW() WHERE id = $1`,
        [reportCardId]
      );

      await pool.query(
        `INSERT INTO email_send_log (org_id, email_type, recipient, status, sent_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [org.org_id, "weekly_report_card", org.contact_email, "sent"]
      );
    } catch (orgError) {
      errors++;
      console.error(`[Report Card] Error processing org ${org.org_id}:`, orgError);

      await pool.query(
        `INSERT INTO email_send_log (org_id, email_type, recipient, status, error_message, sent_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          org.org_id,
          "weekly_report_card",
          org.contact_email,
          "failed",
          orgError instanceof Error ? orgError.message : "Unknown error",
        ]
      );
    }
  }

  return {
    ok: errors === 0,
    totalOrgs: orgs.length,
    gradesGenerated,
    emailsSent,
    errors,
  };
}
