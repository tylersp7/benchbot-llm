/**
 * Attribution Models API
 *
 * List available attribution models with metadata.
 *
 * GET /api/attribution/models - Get list of available models
 *
 * @module pages/api/attribution/models
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAuthOrg } from '@/lib/server/auth';
import { getAttributionModels } from '@/lib/server/attribution-engine';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    // Auth required to prevent info disclosure
    await requireAuthOrg(req);

    if (req.method === 'GET') {
      const models = getAttributionModels();
      return res.status(200).json({
        ok: true,
        models,
      });
    }

    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('[api/attribution/models] Error:', error);

    if ((error as Error).message?.includes('Unauthorized')) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }

    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
}
