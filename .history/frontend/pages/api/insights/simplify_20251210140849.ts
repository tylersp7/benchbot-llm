import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { simplifyInsight, generateFriendlyRecommendations } from '@/lib/server/simplify-content';
import type { ContentSimplificationResult } from '@/lib/server/simplify-content';

interface SimplifyRequest {
  technicalText: string;
  context?: {
    industry?: string;
    goal?: string;
    platform?: string;
    userExperienceLevel?: 'beginner' | 'intermediate' | 'advanced';
  };
}

interface SimplifyResponse {
  success: boolean;
  data?: ContentSimplificationResult;
  error?: string;
}

/**
 * API endpoint for simplifying technical insights
 * 
 * POST /api/insights/simplify
 * 
 * Converts technical marketing metrics into plain-language narratives
 * suitable for non-technical users.
 * 
 * Example:
 * Input: "Your CPC has increased 12.7% on Facebook"
 * Output: "Facebook ads are costing a bit more per click this week. Consider reviewing your audience or pausing low-converting ones."
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SimplifyResponse>
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    });
  }

  try {
    // Verify authentication
    const auth = getAuth(req);
    if (!auth.userId || !auth.orgId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    const { technicalText, context } = req.body as SimplifyRequest;

    if (!technicalText || typeof technicalText !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Invalid request: technicalText is required',
      });
    }

    // Call the simplification service
    const result = await simplifyInsight(technicalText, context);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error in simplify endpoint:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}
