/**
 * LLM Forecast Narrative API
 *
 * Call C from Multi-LLM Spec: Generate narrative explanations for
 * forecasts and platform recommendations.
 *
 * POST /api/llm/forecast-narrative
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { getAuth } from '@clerk/nextjs/server';
import {
  getLlmOrchestrator,
  type ForecastNarrativeResponse,
  type AudienceTier,
  type BusinessContext,
  type DeterministicForecast,
  type DeterministicRecommendation,
} from '../../../lib/llm';

// ============================================================================
// Request Validation
// ============================================================================

const ForecastSchema = z.object({
  platform: z.string(),
  horizonDays: z.number(),
  kpis: z.object({
    spend: z.number(),
    conversions: z.number().optional(),
    cpa: z.number().optional(),
    roas: z.number().optional(),
  }),
  confidence: z.number().min(0).max(1),
  confidenceBand: z
    .object({
      low: z.number(),
      high: z.number(),
    })
    .optional(),
  sufficiencyFlags: z.array(z.string()).optional(),
  seasonalityApplied: z.boolean().optional(),
});

const RecommendationSchema = z.object({
  platform: z.string(),
  rank: z.number(),
  score: z.number(),
  confidence: z.number().min(0).max(1),
  basis: z.enum(['user_data', 'industry_benchmark', 'mixed']),
  deltas: z
    .object({
      cpaVsIndustryPct: z.number().optional(),
      roasVsIndustryPct: z.number().optional(),
    })
    .optional(),
  warnings: z.array(z.string()).optional(),
});

const RequestSchema = z.object({
  orgId: z.string().min(1),
  tier: z.enum(['simplified', 'pro', 'enterprise']).default('simplified'),
  business: z.object({
    industryTags: z.array(z.string()).optional(),
    goals: z.array(z.string()).optional(),
    orgDisplayName: z.string().optional(),
  }),
  forecasts: z.array(ForecastSchema),
  recommendations: z.array(RecommendationSchema).optional(),
  globalWarnings: z.array(z.string()).optional(),
});

type RequestBody = z.infer<typeof RequestSchema>;

// ============================================================================
// Response Types
// ============================================================================

interface ApiResponse {
  success: boolean;
  data?: ForecastNarrativeResponse;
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

    const result = await orchestrator.getForecastNarrative({
      org: {
        orgId: requestedOrgId,
        userId,
        tier: body.tier as AudienceTier,
      },
      business: body.business as BusinessContext,
      forecasts: body.forecasts as DeterministicForecast[],
      recommendations: body.recommendations as DeterministicRecommendation[] | undefined,
      globalWarnings: body.globalWarnings,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('[API] forecast-narrative error:', error);

    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}
