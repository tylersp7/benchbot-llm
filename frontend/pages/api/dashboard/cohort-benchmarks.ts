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
import {
  calculateCohortBenchmarks,
  mapIndustryToCategory,
  type CohortBenchmark,
  type UserMetrics,
} from '@/lib/server/cohort-benchmarking';

interface CohortBenchmarksResponse {
  ok: boolean;
  data?: CohortBenchmark;
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CohortBenchmarksResponse>
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const logger = createLogger();
  logger.setContext('route', 'api/dashboard/cohort-benchmarks');

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Fetch user's industry from onboarding
    const onboardingResult = await withPgClient(async (client) => {
      return client.query<{ industry: string | null }>(
        `SELECT industry
         FROM user_onboarding_answers
         WHERE org_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [orgId]
      );
    });

    const industry = onboardingResult.rows[0]?.industry ?? undefined;
    const industryCategory = mapIndustryToCategory(industry);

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

    // Calculate cohort benchmarks
    const benchmarks = calculateCohortBenchmarks(userMetrics, industryCategory);

    logger.info('Cohort benchmarks calculated', {
      context: {
        orgId,
        industry: industryCategory,
        metricsCount: benchmarks.metrics.length,
        overallScore: benchmarks.overallPerformance.score,
      },
    });

    // Add caching headers for performance (60s cache, 5min stale-while-revalidate)
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');

    return res.status(200).json({
      ok: true,
      data: benchmarks,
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
