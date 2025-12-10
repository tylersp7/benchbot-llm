import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { getPool } from '@/lib/server/db';

interface ApiResponse {
  success: boolean;
  data?: any;
  error?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ApiResponse>) {
  const { orgId, userId } = getAuth(req);
  if (!orgId || !userId) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const pool = getPool();

  if (req.method === 'GET') {
    try {
      const { rows } = await pool.query(
        `SELECT org_id, user_id, answers, mode, created_at, updated_at
         FROM user_onboarding_answers
         WHERE org_id = $1 AND user_id = $2
         LIMIT 1`,
        [orgId, userId]
      );
      return res.status(200).json({ success: true, data: rows[0] ?? null });
    } catch (error) {
      console.error('[onboarding/answers] GET error', error);
      return res.status(500).json({ success: false, error: 'Failed to fetch answers' });
    }
  }

  if (req.method === 'POST') {
    try {
      const { answers = {}, mode = 'simple' } = req.body || {};
      const { rows } = await pool.query(
        `INSERT INTO user_onboarding_answers (org_id, user_id, answers, mode)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (org_id, user_id)
         DO UPDATE SET answers = EXCLUDED.answers, mode = EXCLUDED.mode, updated_at = now()
         RETURNING org_id, user_id, answers, mode, created_at, updated_at`,
        [orgId, userId, answers, mode]
      );
      return res.status(200).json({ success: true, data: rows[0] });
    } catch (error) {
      console.error('[onboarding/answers] POST error', error);
      return res.status(500).json({ success: false, error: 'Failed to save answers' });
    }
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
