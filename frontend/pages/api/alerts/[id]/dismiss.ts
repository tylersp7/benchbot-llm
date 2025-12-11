import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { getPool } from '@/lib/server/db';

/**
 * POST /api/alerts/[alertId]/dismiss
 * Dismiss a specific alert
 */

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { orgId } = getAuth(req);
    if (!orgId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { alertId } = req.query;
    if (!alertId || typeof alertId !== 'string') {
      return res.status(400).json({ error: 'Invalid alert ID' });
    }

    const pool = getPool();

    const result = await pool.query(
      `
      UPDATE alerts
      SET dismissed = true, dismissed_at = NOW()
      WHERE alert_id = $1 AND org_id = $2
      RETURNING alert_id
      `,
      [alertId, orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    return res.status(200).json({
      success: true,
      alertId: result.rows[0].alert_id,
    });
  } catch (error) {
    console.error('[alerts/dismiss] Error:', error);
    return res.status(500).json({
      error: 'Failed to dismiss alert',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}
