/**
 * LLM Onboarding Strategy API
 *
 * Call A from Multi-LLM Spec: Get dashboard and widget recommendations
 * based on business profile and connected data sources.
 *
 * POST /api/llm/onboarding-strategy
 *
 * @see specs/FunnelLIFT_Multi_LLM_Spec_FLA.md
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { getAuth } from '@clerk/nextjs/server';
import {
  getLlmOrchestrator,
  type OnboardingStrategyResponse,
  type AudienceTier,
  type BusinessContext,
  type ConnectionInventory,
} from '../../../lib/llm';

// ============================================================================
// Request Validation
// ============================================================================

const RequestSchema = z.object({
  orgId: z.string().min(1),
  tier: z.enum(['simplified', 'pro', 'enterprise']).default('simplified'),
  business: z.object({
    industryTags: z.array(z.string()).optional(),
    goals: z.array(z.string()).optional(),
    orgDisplayName: z.string().optional(),
    monthlyAdSpend: z.number().optional(),
    teamSize: z.number().optional(),
  }),
  connections: z
    .object({
      connectedSources: z.array(
        z.object({
          source: z.string(),
          connected: z.boolean(),
          status: z.string(),
        })
      ),
    })
    .optional(),
});

type RequestBody = z.infer<typeof RequestSchema>;

// ============================================================================
// Response Types
// ============================================================================

interface ApiResponse {
  success: boolean;
  data?: OnboardingStrategyResponse;
  error?: string;
  cached?: boolean;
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

  // Verify org access (user must belong to the org or be admin)
  const requestedOrgId = body.orgId;
  if (clerkOrgId && clerkOrgId !== requestedOrgId) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: You do not have access to this organization',
    });
  }

  try {
    const orchestrator = getLlmOrchestrator();

    // Reset call counter for this action
    orchestrator.resetCallCounter();

    const result = await orchestrator.getOnboardingStrategy({
      org: {
        orgId: requestedOrgId,
        userId,
        tier: body.tier as AudienceTier,
      },
      business: body.business as BusinessContext,
      connections: body.connections as ConnectionInventory | undefined,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('[API] onboarding-strategy error:', error);

    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}
