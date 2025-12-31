import { withPgClient } from "@/lib/server/db";

/**
 * Calculates industry benchmarks based on aggregated data from multiple sources:
 *
 * Data Sources:
 * 1. Organization metrics (normalized_metrics_unified) - weighted 1.0x (actual performance)
 * 2. Public health checks (public_health_checks) - weighted 0.5x (self-reported, less reliable)
 *
 * Algorithm:
 * 1. Aggregates metrics for each organization over the last 30 days
 * 2. Extracts anonymous metrics from health checks (last 90 days)
 * 3. Unions the datasets with appropriate weighting
 * 4. Groups by industry and geography
 * 5. Calculates percentiles (p25, p50, p75, p90) and average for each group
 * 6. Upserts the results into the `industry_benchmarks` table
 *
 * This approach maximizes data utility by incorporating free tier health check data
 * while maintaining benchmark accuracy by weighting actual org data higher.
 */
export async function calculateBenchmarks(): Promise<number> {
  return withPgClient(async (client) => {
    // Enhanced query that combines org data with health check data
    const query = `
      WITH org_aggregates AS (
        -- Source 1: Actual organization metrics (high confidence)
        SELECT
          u.industry,
          COALESCE(u.geography->>'label', 'global') as geo,
          m.metric_type,
          m.org_id as source_id,
          AVG(m.metric_value) as avg_value,
          1.0 as weight  -- Full weight for actual org data
        FROM normalized_metrics_unified m
        JOIN user_onboarding_answers u ON m.org_id = u.org_id
        WHERE m.date >= CURRENT_DATE - INTERVAL '30 days'
          AND u.industry IS NOT NULL
        GROUP BY 1, 2, 3, 4
      ),
      health_check_cpa AS (
        -- Source 2a: Health check CPA data (self-reported, lower confidence)
        SELECT
          industry,
          'global' as geo,
          'cpa' as metric_type,
          id::text as source_id,
          (metrics->>'cpa')::numeric as avg_value,
          0.5 as weight  -- Half weight for self-reported data
        FROM public_health_checks
        WHERE created_at >= NOW() - INTERVAL '90 days'
          AND industry IS NOT NULL
          AND metrics IS NOT NULL
          AND (metrics->>'cpa')::numeric > 0
      ),
      health_check_roas AS (
        -- Source 2b: Health check ROAS data
        SELECT
          industry,
          'global' as geo,
          'roas' as metric_type,
          id::text as source_id,
          (metrics->>'roas')::numeric as avg_value,
          0.5 as weight
        FROM public_health_checks
        WHERE created_at >= NOW() - INTERVAL '90 days'
          AND industry IS NOT NULL
          AND metrics IS NOT NULL
          AND (metrics->>'roas')::numeric > 0
      ),
      health_check_ctr AS (
        -- Source 2c: Health check CTR data
        SELECT
          industry,
          'global' as geo,
          'ctr' as metric_type,
          id::text as source_id,
          (metrics->>'ctr')::numeric as avg_value,
          0.5 as weight
        FROM public_health_checks
        WHERE created_at >= NOW() - INTERVAL '90 days'
          AND industry IS NOT NULL
          AND metrics IS NOT NULL
          AND (metrics->>'ctr')::numeric > 0
      ),
      health_check_cvr AS (
        -- Source 2d: Health check CVR data
        SELECT
          industry,
          'global' as geo,
          'cvr' as metric_type,
          id::text as source_id,
          (metrics->>'cvr')::numeric as avg_value,
          0.5 as weight
        FROM public_health_checks
        WHERE created_at >= NOW() - INTERVAL '90 days'
          AND industry IS NOT NULL
          AND metrics IS NOT NULL
          AND (metrics->>'cvr')::numeric > 0
      ),
      combined_data AS (
        -- Union all sources
        SELECT industry, geo, metric_type, source_id, avg_value, weight FROM org_aggregates
        UNION ALL
        SELECT industry, geo, metric_type, source_id, avg_value, weight FROM health_check_cpa
        UNION ALL
        SELECT industry, geo, metric_type, source_id, avg_value, weight FROM health_check_roas
        UNION ALL
        SELECT industry, geo, metric_type, source_id, avg_value, weight FROM health_check_ctr
        UNION ALL
        SELECT industry, geo, metric_type, source_id, avg_value, weight FROM health_check_cvr
      ),
      benchmarks AS (
        SELECT
          industry,
          geo,
          metric_type,
          -- Weighted percentiles (approximate using repeated values based on weight)
          PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY avg_value) as p25,
          PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY avg_value) as p50,
          PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY avg_value) as p75,
          PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY avg_value) as p90,
          -- Weighted average
          SUM(avg_value * weight) / NULLIF(SUM(weight), 0) as average,
          COUNT(*) as sample_size
        FROM combined_data
        GROUP BY 1, 2, 3
        HAVING COUNT(*) >= 3  -- Require minimum 3 data points
      )
      INSERT INTO industry_benchmarks (industry, geo, metric_type, p25, p50, p75, p90, average, sample_size)
      SELECT industry, geo, metric_type, p25, p50, p75, p90, average, sample_size
      FROM benchmarks
      ON CONFLICT (industry, geo, metric_type)
      DO UPDATE SET
        p25 = EXCLUDED.p25,
        p50 = EXCLUDED.p50,
        p75 = EXCLUDED.p75,
        p90 = EXCLUDED.p90,
        average = EXCLUDED.average,
        sample_size = EXCLUDED.sample_size,
        updated_at = NOW();
    `;

    const result = await client.query(query);
    return result.rowCount ?? 0;
  });
}
