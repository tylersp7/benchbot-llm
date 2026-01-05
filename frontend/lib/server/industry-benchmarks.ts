/**
 * Industry Benchmarks Aggregator
 *
 * Aggregates data from:
 * - Public health checks (anonymous industry data)
 * - Simulation scenarios (outcome predictions vs actuals)
 * - Org performance data (anonymized for benchmarking)
 *
 * Used by:
 * - Forecasting engines for industry-specific predictions
 * - Recommendation engine for confidence scoring
 * - Health check scoring for accurate comparisons
 *
 * @module lib/server/industry-benchmarks
 */

import { withPgClient } from "./db";

export type Industry =
  | "ecommerce"
  | "local_services"
  | "b2b"
  | "saas"
  | "other";
export type PrimaryGoal =
  | "leads"
  | "purchases"
  | "calls"
  | "installs"
  | "awareness";
export type Platform = "google" | "meta" | "both";

export interface IndustryBenchmark {
  industry: Industry;
  sampleSize: number;
  lastUpdated: string;
  metrics: {
    medianMonthlySpend: number;
    avgCPA: number | null;
    avgROAS: number | null;
    avgCTR: number | null;
    avgCVR: number | null;
    p25CPA: number | null;
    p75CPA: number | null;
    p25ROAS: number | null;
    p75ROAS: number | null;
  };
  goalDistribution: Record<PrimaryGoal, number>;
  platformMix: Record<Platform, number>;
}

export interface SimulationOutcomeData {
  industry: Industry | null;
  simulationModel: string;
  predictionAccuracy: number | null;
  avgProjectedVsActual: {
    conversions: number | null;
    revenue: number | null;
    cpa: number | null;
  };
  sampleSize: number;
}

// Cache for benchmarks (refreshed every hour)
let benchmarkCache: Map<Industry, IndustryBenchmark> = new Map();
let cacheExpiry = 0;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Get industry benchmarks aggregated from health checks
 */
export async function getIndustryBenchmarks(
  industry: Industry
): Promise<IndustryBenchmark | null> {
  const now = Date.now();

  // Check cache
  if (now < cacheExpiry && benchmarkCache.has(industry)) {
    return benchmarkCache.get(industry) || null;
  }

  try {
    const benchmark = await withPgClient(async client => {
      // Get aggregated metrics from health checks
      const metricsResult = await client.query<{
        sample_size: string;
        median_spend: string;
        avg_cpa: string | null;
        avg_roas: string | null;
        avg_ctr: string | null;
        avg_cvr: string | null;
        p25_cpa: string | null;
        p75_cpa: string | null;
        p25_roas: string | null;
        p75_roas: string | null;
      }>(
        `SELECT
          COUNT(*) as sample_size,
          PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY monthly_ad_spend) as median_spend,
          AVG((metrics->>'cpa')::numeric) as avg_cpa,
          AVG((metrics->>'roas')::numeric) as avg_roas,
          AVG((metrics->>'ctr')::numeric) as avg_ctr,
          AVG((metrics->>'cvr')::numeric) as avg_cvr,
          PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY (metrics->>'cpa')::numeric) as p25_cpa,
          PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY (metrics->>'cpa')::numeric) as p75_cpa,
          PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY (metrics->>'roas')::numeric) as p25_roas,
          PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY (metrics->>'roas')::numeric) as p75_roas
        FROM public_health_checks
        WHERE industry = $1
          AND created_at > NOW() - INTERVAL '90 days'
          AND metrics IS NOT NULL`,
        [industry]
      );

      // Get goal distribution
      const goalResult = await client.query<{
        primary_goal: string;
        count: string;
      }>(
        `SELECT primary_goal, COUNT(*) as count
         FROM public_health_checks
         WHERE industry = $1
           AND created_at > NOW() - INTERVAL '90 days'
         GROUP BY primary_goal`,
        [industry]
      );

      // Get platform mix
      const platformResult = await client.query<{
        platform: string;
        count: string;
      }>(
        `SELECT unnest(platforms) as platform, COUNT(*) as count
         FROM public_health_checks
         WHERE industry = $1
           AND created_at > NOW() - INTERVAL '90 days'
         GROUP BY platform`,
        [industry]
      );

      const metrics = metricsResult.rows[0];
      const sampleSize = parseInt(metrics?.sample_size || "0", 10);

      if (sampleSize === 0) {
        return null;
      }

      // Build goal distribution
      const goalDistribution: Record<PrimaryGoal, number> = {
        leads: 0,
        purchases: 0,
        calls: 0,
        installs: 0,
        awareness: 0,
      };
      const totalGoals = goalResult.rows.reduce(
        (sum, row) => sum + parseInt(row.count, 10),
        0
      );
      for (const row of goalResult.rows) {
        const goal = row.primary_goal as PrimaryGoal;
        if (goal in goalDistribution) {
          goalDistribution[goal] = parseInt(row.count, 10) / totalGoals;
        }
      }

      // Build platform mix
      const platformMix: Record<Platform, number> = {
        google: 0,
        meta: 0,
        both: 0,
      };
      const totalPlatforms = platformResult.rows.reduce(
        (sum, row) => sum + parseInt(row.count, 10),
        0
      );
      for (const row of platformResult.rows) {
        const platform = row.platform as Platform;
        if (platform in platformMix) {
          platformMix[platform] = parseInt(row.count, 10) / totalPlatforms;
        }
      }

      return {
        industry,
        sampleSize,
        lastUpdated: new Date().toISOString(),
        metrics: {
          medianMonthlySpend: parseFloat(metrics.median_spend || "0"),
          avgCPA: metrics.avg_cpa ? parseFloat(metrics.avg_cpa) : null,
          avgROAS: metrics.avg_roas ? parseFloat(metrics.avg_roas) : null,
          avgCTR: metrics.avg_ctr ? parseFloat(metrics.avg_ctr) : null,
          avgCVR: metrics.avg_cvr ? parseFloat(metrics.avg_cvr) : null,
          p25CPA: metrics.p25_cpa ? parseFloat(metrics.p25_cpa) : null,
          p75CPA: metrics.p75_cpa ? parseFloat(metrics.p75_cpa) : null,
          p25ROAS: metrics.p25_roas ? parseFloat(metrics.p25_roas) : null,
          p75ROAS: metrics.p75_roas ? parseFloat(metrics.p75_roas) : null,
        },
        goalDistribution,
        platformMix,
      };
    });

    if (benchmark) {
      benchmarkCache.set(industry, benchmark);
      cacheExpiry = now + CACHE_TTL_MS;
    }

    return benchmark;
  } catch (error) {
    console.warn("[industry-benchmarks] Failed to get benchmarks:", error);
    return null;
  }
}

/**
 * Get simulation outcome accuracy data for improving forecast models
 */
export async function getSimulationOutcomeData(
  simulationModel?: string
): Promise<SimulationOutcomeData[]> {
  try {
    return await withPgClient(async client => {
      // Query scenarios that have actual outcomes tracked
      const result = await client.query<{
        simulation_model: string;
        sample_size: string;
        avg_conversion_accuracy: string | null;
        avg_revenue_accuracy: string | null;
        avg_cpa_accuracy: string | null;
      }>(
        `SELECT
          simulation_model,
          COUNT(*) as sample_size,
          AVG(
            CASE
              WHEN actual_conversions > 0 AND total_projected_conversions > 0
              THEN 1 - ABS(actual_conversions - total_projected_conversions) / GREATEST(actual_conversions, total_projected_conversions)
              ELSE NULL
            END
          ) as avg_conversion_accuracy,
          AVG(
            CASE
              WHEN actual_revenue > 0 AND total_projected_revenue > 0
              THEN 1 - ABS(actual_revenue - total_projected_revenue) / GREATEST(actual_revenue, total_projected_revenue)
              ELSE NULL
            END
          ) as avg_revenue_accuracy,
          AVG(
            CASE
              WHEN actual_cpa > 0 AND projected_cpa > 0
              THEN 1 - ABS(actual_cpa - projected_cpa) / GREATEST(actual_cpa, projected_cpa)
              ELSE NULL
            END
          ) as avg_cpa_accuracy
        FROM budget_scenarios
        WHERE actual_conversions IS NOT NULL
          ${simulationModel ? "AND simulation_model = $1" : ""}
        GROUP BY simulation_model`,
        simulationModel ? [simulationModel] : []
      );

      return result.rows.map(row => ({
        industry: null, // Could be joined with org data if needed
        simulationModel: row.simulation_model,
        predictionAccuracy: row.avg_conversion_accuracy
          ? parseFloat(row.avg_conversion_accuracy)
          : null,
        avgProjectedVsActual: {
          conversions: row.avg_conversion_accuracy
            ? parseFloat(row.avg_conversion_accuracy)
            : null,
          revenue: row.avg_revenue_accuracy
            ? parseFloat(row.avg_revenue_accuracy)
            : null,
          cpa: row.avg_cpa_accuracy ? parseFloat(row.avg_cpa_accuracy) : null,
        },
        sampleSize: parseInt(row.sample_size, 10),
      }));
    });
  } catch (error) {
    console.warn("[industry-benchmarks] Failed to get simulation data:", error);
    return [];
  }
}

/**
 * Get platform-specific efficiency metrics from real outcomes
 * Used to calibrate the efficiency curve model in budget simulator
 */
export async function getPlatformEfficiencyData(): Promise<
  Map<string, { avgDecayRate: number; sampleSize: number }>
> {
  try {
    return await withPgClient(async client => {
      // Extract platform-level performance from scenarios
      const result = await client.query<{
        platform: string;
        sample_size: string;
        avg_efficiency_at_10pct_increase: string | null;
        avg_efficiency_at_20pct_increase: string | null;
      }>(
        `SELECT
          platform,
          COUNT(*) as sample_size,
          AVG(efficiency_at_10pct) as avg_efficiency_at_10pct_increase,
          AVG(efficiency_at_20pct) as avg_efficiency_at_20pct_increase
        FROM (
          SELECT
            (elem->>'platform')::text as platform,
            CASE
              WHEN (elem->>'budgetChange')::numeric BETWEEN 0.08 AND 0.12
              THEN (elem->>'efficiencyFactor')::numeric
              ELSE NULL
            END as efficiency_at_10pct,
            CASE
              WHEN (elem->>'budgetChange')::numeric BETWEEN 0.18 AND 0.22
              THEN (elem->>'efficiencyFactor')::numeric
              ELSE NULL
            END as efficiency_at_20pct
          FROM budget_scenarios,
          LATERAL jsonb_array_elements(projected_outcomes) as elem
          WHERE actual_conversions IS NOT NULL
        ) subq
        WHERE platform IS NOT NULL
        GROUP BY platform
        HAVING COUNT(*) >= 5`
      );

      const platformData = new Map<
        string,
        { avgDecayRate: number; sampleSize: number }
      >();

      for (const row of result.rows) {
        // Calculate decay rate from efficiency factors
        // If efficiency at 10% increase is 0.95, then decay rate ≈ 0.05/0.10 = 0.5
        const eff10 = row.avg_efficiency_at_10pct_increase
          ? parseFloat(row.avg_efficiency_at_10pct_increase)
          : null;
        const eff20 = row.avg_efficiency_at_20pct_increase
          ? parseFloat(row.avg_efficiency_at_20pct_increase)
          : null;

        let avgDecayRate = 0.2; // Default
        if (eff10 && eff20) {
          // Estimate decay from the two points
          avgDecayRate = (2 - eff10 - eff20) / 0.3;
        } else if (eff10) {
          avgDecayRate = (1 - eff10) / 0.1;
        } else if (eff20) {
          avgDecayRate = (1 - eff20) / 0.2;
        }

        platformData.set(row.platform, {
          avgDecayRate: Math.max(0.05, Math.min(0.5, avgDecayRate)), // Clamp to reasonable range
          sampleSize: parseInt(row.sample_size, 10),
        });
      }

      return platformData;
    });
  } catch (error) {
    console.warn(
      "[industry-benchmarks] Failed to get platform efficiency:",
      error
    );
    return new Map();
  }
}

/**
 * Compare org metrics against industry benchmarks
 */
export async function compareToIndustryBenchmarks(
  industry: Industry,
  orgMetrics: {
    cpa?: number;
    roas?: number;
    ctr?: number;
    cvr?: number;
    monthlySpend?: number;
  }
): Promise<{
  cpaPercentile: number | null;
  roasPercentile: number | null;
  spendPercentile: number | null;
  performanceRating: "below" | "average" | "above" | "top";
} | null> {
  const benchmarks = await getIndustryBenchmarks(industry);
  if (!benchmarks || benchmarks.sampleSize < 10) {
    return null;
  }

  const { metrics } = benchmarks;

  // Calculate percentiles for each metric
  let cpaPercentile: number | null = null;
  let roasPercentile: number | null = null;

  // For CPA, lower is better, so invert the percentile
  if (orgMetrics.cpa && metrics.avgCPA && metrics.p25CPA && metrics.p75CPA) {
    if (orgMetrics.cpa <= metrics.p25CPA) {
      cpaPercentile =
        75 + 25 * ((metrics.p25CPA - orgMetrics.cpa) / metrics.p25CPA);
    } else if (orgMetrics.cpa >= metrics.p75CPA) {
      cpaPercentile =
        25 - 25 * ((orgMetrics.cpa - metrics.p75CPA) / metrics.p75CPA);
    } else {
      cpaPercentile =
        50 +
        25 *
          ((metrics.avgCPA - orgMetrics.cpa) /
            (metrics.avgCPA - metrics.p25CPA));
    }
    cpaPercentile = Math.max(0, Math.min(100, cpaPercentile));
  }

  // For ROAS, higher is better
  if (
    orgMetrics.roas &&
    metrics.avgROAS &&
    metrics.p25ROAS &&
    metrics.p75ROAS
  ) {
    if (orgMetrics.roas >= metrics.p75ROAS) {
      roasPercentile =
        75 + 25 * ((orgMetrics.roas - metrics.p75ROAS) / metrics.p75ROAS);
    } else if (orgMetrics.roas <= metrics.p25ROAS) {
      roasPercentile =
        25 - 25 * ((metrics.p25ROAS - orgMetrics.roas) / metrics.p25ROAS);
    } else {
      roasPercentile =
        50 +
        25 *
          ((orgMetrics.roas - metrics.avgROAS) /
            (metrics.p75ROAS - metrics.avgROAS));
    }
    roasPercentile = Math.max(0, Math.min(100, roasPercentile));
  }

  // Determine overall rating
  const validPercentiles = [cpaPercentile, roasPercentile].filter(
    p => p !== null
  ) as number[];
  const avgPercentile =
    validPercentiles.length > 0
      ? validPercentiles.reduce((a, b) => a + b, 0) / validPercentiles.length
      : 50;

  let performanceRating: "below" | "average" | "above" | "top";
  if (avgPercentile >= 80) {
    performanceRating = "top";
  } else if (avgPercentile >= 60) {
    performanceRating = "above";
  } else if (avgPercentile >= 40) {
    performanceRating = "average";
  } else {
    performanceRating = "below";
  }

  return {
    cpaPercentile,
    roasPercentile,
    spendPercentile: null, // Could be calculated similarly if needed
    performanceRating,
  };
}

/**
 * Record simulation outcome for future model improvement
 */
export async function recordSimulationOutcome(
  scenarioId: string,
  actualOutcome: {
    conversions: number;
    revenue: number;
    cpa: number;
  }
): Promise<boolean> {
  try {
    await withPgClient(async client => {
      await client.query(
        `UPDATE budget_scenarios
         SET
           actual_conversions = $2,
           actual_revenue = $3,
           actual_cpa = $4,
           outcome_recorded_at = NOW()
         WHERE id = $1`,
        [
          scenarioId,
          actualOutcome.conversions,
          actualOutcome.revenue,
          actualOutcome.cpa,
        ]
      );
    });
    return true;
  } catch (error) {
    console.error("[industry-benchmarks] Failed to record outcome:", error);
    return false;
  }
}

// Clear cache (for testing)
export function clearBenchmarkCache(): void {
  benchmarkCache.clear();
  cacheExpiry = 0;
}
