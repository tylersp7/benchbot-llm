import { withPgClient } from "@/lib/server/db";

/**
 * Calculates industry benchmarks based on aggregated data from all organizations.
 *
 * Algorithm:
 * 1. Aggregates metrics for each organization over the last 30 days.
 * 2. Groups organizations by industry and geography.
 * 3. Calculates percentiles (p25, p50, p75, p90) and average for each group.
 * 4. Upserts the results into the `industry_benchmarks` table.
 */
export async function calculateBenchmarks(): Promise<number> {
  return withPgClient(async (client) => {
    // We use a Common Table Expression (CTE) to first calculate the average performance
    // for each organization. This ensures that larger organizations don't skew the
    // benchmarks simply by having more data points (Macro-average approach).
    const query = `
      WITH org_aggregates AS (
        SELECT
          u.industry,
          COALESCE(u.geography->>'label', 'global') as geo,
          m.metric_type,
          m.org_id,
          AVG(m.metric_value) as avg_value
        FROM normalized_metrics_unified m
        JOIN user_onboarding_answers u ON m.org_id = u.org_id
        WHERE m.date >= CURRENT_DATE - INTERVAL '30 days'
          AND u.industry IS NOT NULL
        GROUP BY 1, 2, 3, 4
      ),
      benchmarks AS (
        SELECT
          industry,
          geo,
          metric_type,
          PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY avg_value) as p25,
          PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY avg_value) as p50,
          PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY avg_value) as p75,
          PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY avg_value) as p90,
          AVG(avg_value) as average,
          COUNT(*) as sample_size
        FROM org_aggregates
        GROUP BY 1, 2, 3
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
