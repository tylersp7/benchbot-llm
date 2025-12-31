import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { getPool } from '@/lib/server/db';
import { invalidateOrgCache } from '@/lib/redis';

interface ApiResponse {
  success: boolean;
  data?: any;
  error?: string;
  code?: string;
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
        `SELECT org_id, user_id, industry, geography, goals, experience_level, mode,
                website_url, budget_range, primary_goal, top_services, competitors, success_measure,
                created_at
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
        industry = null,
        geography = null,
        goals = [],
        experienceLevel = null,
        mode = null,
        websiteUrl = null,
        budgetRange = null,
        primaryGoal = null,
        topServices = null,
        competitors = [],
        successMeasure = null,
      } = req.body || {};

      // Geography must be JSON stringified since it's a JSONB column
      const geographyJson = geography !== null && geography !== undefined ? JSON.stringify(geography) : null;

      // Check if record exists first (avoids dependency on unique constraint)
      const { rows: existing } = await pool.query(
        `SELECT id FROM user_onboarding_answers WHERE org_id = $1 AND user_id = $2 LIMIT 1`,
        [orgId, userId]
      );

      let rows;
      if (existing.length > 0) {
        // Update existing record
        const result = await pool.query(
          `UPDATE user_onboarding_answers
           SET industry = $3, geography = $4::jsonb, goals = $5::text[], experience_level = $6,
               mode = $7, website_url = $8, budget_range = $9, primary_goal = $10,
               top_services = $11, competitors = $12::text[], success_measure = $13,
               updated_at = now()
           WHERE org_id = $1 AND user_id = $2
           RETURNING org_id, user_id, industry, geography, goals, experience_level, mode,
                     website_url, budget_range, primary_goal, top_services, competitors, success_measure,
                     created_at`,
          [orgId, userId, industry, geographyJson, goals, experienceLevel, mode,
           websiteUrl, budgetRange, primaryGoal, topServices, competitors, successMeasure]
        );
        rows = result.rows;
      } else {
        // Insert new record
        const result = await pool.query(
          `INSERT INTO user_onboarding_answers (
             org_id, user_id, industry, geography, goals, experience_level, mode,
             website_url, budget_range, primary_goal, top_services, competitors, success_measure
           )
           VALUES ($1, $2, $3, $4::jsonb, $5::text[], $6, $7, $8, $9, $10, $11, $12::text[], $13)
           RETURNING org_id, user_id, industry, geography, goals, experience_level, mode,
                     website_url, budget_range, primary_goal, top_services, competitors, success_measure,
                     created_at`,
          [orgId, userId, industry, geographyJson, goals, experienceLevel, mode,
           websiteUrl, budgetRange, primaryGoal, topServices, competitors, successMeasure]
        );
        rows = result.rows;
      }

      // Invalidate Redis cache since onboarding data affects goal progress and alerts
      invalidateOrgCache(orgId).catch((err) => {
        console.warn('[onboarding/answers] Failed to invalidate cache:', err);
      });

      return res.status(200).json({ success: true, data: rows[0] });
    } catch (error) {
      console.error('[onboarding/answers] POST error', error);
      return res.status(500).json({ success: false, error: 'Failed to save answers' });
    }
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
