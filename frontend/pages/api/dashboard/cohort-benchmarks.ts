/**
 * Cohort Benchmarks API
 *
 * GET /api/dashboard/cohort-benchmarks
 *
 * Returns anonymized peer comparison data for the user's industry.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #8
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';
import { withPgClient } from '@/lib/server/db';
import { createLogger, toError } from '@/lib/logger';
import { cacheGetOrCompute } from '@/lib/redis';
import {
  calculateCohortBenchmarks,
  mapIndustryToCategory,
  type CohortBenchmark,
  type IndustryCategory,
  type UserMetrics,
} from '@/lib/server/cohort-benchmarking';

interface CohortBenchmarksResponse {
  ok: boolean;
  data?: CohortBenchmark;
  error?: string;
}

const logger = createLogger();

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CohortBenchmarksResponse>
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  logger.setContext('route', 'api/dashboard/cohort-benchmarks');

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Fetch industry first for cache key (lightweight query)
    const industry = await fetchOrgIndustry(orgId);
    const industryCategory = mapIndustryToCategory(industry);

    // Use Redis cache for cohort benchmarks (7200s / 2hr TTL - benchmarks change slowly)
    const cacheResult = await cacheGetOrCompute(
      orgId,
      'benchmark',
      { endpoint: 'cohort-benchmarks', industry: industryCategory },
      async () => computeCohortBenchmarks(orgId, industryCategory),
      { ttl: 7200 }
    );

    // Set cache status header for debugging
    res.setHeader('X-Cache', cacheResult.cached ? 'HIT' : 'MISS');

    // Add CDN caching headers (60s cache, 5min stale-while-revalidate)
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');

    logger.info('Cohort benchmarks returned', {
      context: {
        orgId,
        cached: cacheResult.cached,
        industry: industryCategory,
        metricsCount: cacheResult.data.metrics.length,
        overallScore: cacheResult.data.overallPerformance.score,
      },
    });

    return res.status(200).json({
      ok: true,
      data: cacheResult.data,
    });
  } catch (err) {
    // Check if this is an auth error with a status code
    const authError = err as { status?: number; message?: string };
    if (authError.status && authError.message) {
      return res.status(authError.status).json({ ok: false, error: authError.message });
    }
    // Otherwise treat as unexpected error
    const error = toError(err);
    logger.error('Error calculating cohort benchmarks:', error);
    return res.status(500).json({ ok: false, error: error.message });
  }
}

/**
 * Fetch org industry from onboarding answers
 */
async function fetchOrgIndustry(orgId: string): Promise<string | undefined> {
  const result = await withPgClient(async (client) => {
    return client.query<{ industry: string | null }>(
      `SELECT industry
       FROM user_onboarding_answers
       WHERE org_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [orgId]
    );
  });

  return result.rows[0]?.industry ?? undefined;
}

/**
 * Compute cohort benchmarks (extracted for caching)
 */
async function computeCohortBenchmarks(
  orgId: string,
  industryCategory: IndustryCategory
): Promise<CohortBenchmark> {
  // Fetch user metrics (last 30 days for stable benchmarking)
  const metricsResult = await withPgClient(async (client) => {
    return client.query<{
      spend: number;
      impressions: number;
      clicks: number;
      conversions: number;
      revenue: number;
    }>(
      `SELECT
         COALESCE(SUM(spend), 0) as spend,
         COALESCE(SUM(impressions), 0) as impressions,
         COALESCE(SUM(clicks), 0) as clicks,
         COALESCE(SUM(conversions), 0) as conversions,
         COALESCE(SUM(revenue), 0) as revenue
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND day >= CURRENT_DATE - INTERVAL '30 days'`,
      [orgId]
    );
  });

  const row = metricsResult.rows[0];

  // Calculate derived metrics
  const spend = Number(row?.spend) || 0;
  const impressions = Number(row?.impressions) || 0;
  const clicks = Number(row?.clicks) || 0;
  const conversions = Number(row?.conversions) || 0;
  const revenue = Number(row?.revenue) || 0;

  const userMetrics: UserMetrics = {
    ctr: impressions > 0 ? (clicks / impressions) * 100 : undefined,
    cvr: clicks > 0 ? (conversions / clicks) * 100 : undefined,
    cpc: clicks > 0 ? spend / clicks : undefined,
    cpa: conversions > 0 ? spend / conversions : undefined,
    roas: spend > 0 ? revenue / spend : undefined,
    spend: spend > 0 ? spend : undefined,
    cpm: impressions > 0 ? (spend / impressions) * 1000 : undefined,
  };

  // Calculate and return cohort benchmarks
  return calculateCohortBenchmarks(userMetrics, industryCategory);
}
