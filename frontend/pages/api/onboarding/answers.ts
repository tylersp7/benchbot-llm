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

  if (!userId) {
    return res.status(401).json({ success: false, error: 'Please sign in to continue' });
  }

  if (!orgId) {
    return res.status(403).json({
      success: false,
      error: 'Please create or select an organization to continue. Click your profile icon and select "Create Organization".',
      code: 'NO_ORGANIZATION'
    });
  }

  const pool = getPool();

  if (req.method === 'GET') {
    try {
      const { rows } = await pool.query(
        `SELECT org_id, user_id, answers, mode, industry, geography, goals, experience_level, quality_warnings, has_forecast_data, created_at, updated_at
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
      const {
        answers = {},
        mode = 'simple',
        industry = null,
        geography = null,
        goals = [],
        experienceLevel = null,
        qualityWarnings = [],
        hasForecastData = false,
      } = req.body || {};

      const { rows } = await pool.query(
        `INSERT INTO user_onboarding_answers (org_id, user_id, answers, mode, industry, geography, goals, experience_level, quality_warnings, has_forecast_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (org_id, user_id)
         DO UPDATE SET answers = EXCLUDED.answers,
                       mode = EXCLUDED.mode,
                       industry = EXCLUDED.industry,
                       geography = EXCLUDED.geography,
                       goals = EXCLUDED.goals,
                       experience_level = EXCLUDED.experience_level,
                       quality_warnings = EXCLUDED.quality_warnings,
                       has_forecast_data = EXCLUDED.has_forecast_data,
                       updated_at = now()
         RETURNING org_id, user_id, answers, mode, industry, geography, goals, experience_level, quality_warnings, has_forecast_data, created_at, updated_at`,
        [orgId, userId, answers, mode, industry, geography, goals, experienceLevel, qualityWarnings, hasForecastData]
      );
      return res.status(200).json({ success: true, data: rows[0] });
    } catch (error) {
      console.error('[onboarding/answers] POST error', error);
      return res.status(500).json({ success: false, error: 'Failed to save answers' });
    }
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
