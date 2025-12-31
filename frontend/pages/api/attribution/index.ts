/**
 * Attribution API
 *
 * Calculate and retrieve cross-platform attribution data.
 *
 * GET /api/attribution - Get recent attribution results
 * POST /api/attribution - Calculate new attribution
 *
 * @module pages/api/attribution/index
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAuthOrg } from '@/lib/server/auth';
import {
  calculateAttribution,
  getRecentAttributionResults,
} from '@/lib/server/attribution-engine';
import type { AttributionModelName } from '@/types/attribution';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);

    if (req.method === 'GET') {
      // Get recent attribution results
      const { model, limit } = req.query;

      const results = await getRecentAttributionResults(
        auth.orgId,
        model as AttributionModelName | undefined,
        Number(limit) || 10
      );

      return res.status(200).json({
        ok: true,
        results,
      });
    }

    if (req.method === 'POST') {
      // Calculate new attribution
      const {
        model = 'proportional_spend',
        dateRange,
        platforms,
        includeOverlapAdjustment = true,
      } = req.body;

      // Validate date range
      if (!dateRange?.start || !dateRange?.end) {
        return res.status(400).json({
          ok: false,
          error: 'dateRange.start and dateRange.end are required',
        });
      }

      // Validate date format
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(dateRange.start) || !dateRegex.test(dateRange.end)) {
        return res.status(400).json({
          ok: false,
          error: 'Invalid date format. Use YYYY-MM-DD.',
        });
      }

      // Validate date order
      if (new Date(dateRange.start) > new Date(dateRange.end)) {
        return res.status(400).json({
          ok: false,
          error: 'startDate must be before or equal to endDate',
        });
      }

      // Validate model
      const validModels = [
        'proportional_spend',
        'proportional_clicks',
        'proportional_composite',
        'platform_reported',
        'linear',
      ];
      if (!validModels.includes(model)) {
        return res.status(400).json({
          ok: false,
          error: `Invalid model. Valid options: ${validModels.join(', ')}`,
        });
      }

      const result = await calculateAttribution({
        orgId: auth.orgId,
        dateRange,
        model,
        platforms,
        includeOverlapAdjustment,
      });

      return res.status(200).json({
        ok: true,
        result,
      });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('[api/attribution] Error:', error);

    if ((error as Error).message?.includes('Unauthorized')) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }

    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
