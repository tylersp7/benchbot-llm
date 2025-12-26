/**
 * LLM Accuracy Summary API
 *
 * Generate a summary note about forecast accuracy metrics.
 * This is an optional call used when displaying accuracy dashboards.
 *
 * POST /api/llm/accuracy-summary
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { getAuth } from '@clerk/nextjs/server';
import {
  getLlmOrchestrator,
  type AccuracySummaryResponse,
  type AudienceTier,
  type AccuracyMetric,
  type BusinessContext,
} from '../../../lib/llm';

// ============================================================================
// Request Validation
// ============================================================================

const AccuracyMetricSchema = z.object({
  platform: z.string(),
  horizonDays: z.number(),
  mape: z.number().optional(),
  coverage: z.number().optional(),
  biasPct: z.number().optional(),
  sampleCount: z.number().optional(),
});

const RequestSchema = z.object({
  orgId: z.string().min(1),
  tier: z.enum(['simplified', 'pro', 'enterprise']).default('simplified'),
  business: z.object({
    industryTags: z.array(z.string()).optional(),
    goals: z.array(z.string()).optional(),
    orgDisplayName: z.string().optional(),
  }),
  accuracy: z.array(AccuracyMetricSchema),
});

type RequestBody = z.infer<typeof RequestSchema>;

// ============================================================================
// Response Types
// ============================================================================

interface ApiResponse {
  success: boolean;
  data?: AccuracySummaryResponse;
  error?: string;
}

// ============================================================================
// Handler
// ============================================================================

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    });
  }

  // Auth check
  const { userId, orgId: clerkOrgId } = getAuth(req);
  if (!userId) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
    });
  }

  // Validate request body
  const parseResult = RequestSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      success: false,
      error: `Invalid request: ${parseResult.error.message}`,
    });
  }

  const body = parseResult.data;

  // Verify org access
  const requestedOrgId = body.orgId;
  if (clerkOrgId && clerkOrgId !== requestedOrgId) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: You do not have access to this organization',
    });
  }

  try {
    const orchestrator = getLlmOrchestrator();
    orchestrator.resetCallCounter();

    const result = await orchestrator.getAccuracySummary({
      org: {
        orgId: requestedOrgId,
        userId,
        tier: body.tier as AudienceTier,
      },
      business: body.business as BusinessContext,
      accuracy: body.accuracy as AccuracyMetric[],
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('[API] accuracy-summary error:', error);

    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}
