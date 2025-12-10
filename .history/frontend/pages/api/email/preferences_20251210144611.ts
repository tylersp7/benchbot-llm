import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { getPool } from '@/lib/server/db';

/**
 * API Route: /api/email/preferences
 * Manage email notification preferences
 * 
 * GET: Fetch current preferences
 * POST: Update preferences
 */

interface EmailPreferences {
  weekly_summary: boolean;
  performance_alerts: boolean;
  forecast_updates: boolean;
  product_updates: boolean;
}

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  try {
    const { userId, orgId } = getAuth(req);

    if (!userId || !orgId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    const pool = getPool();

    if (req.method === 'GET') {
      // Fetch current preferences
      const { rows } = await pool.query(
        `SELECT email_preferences FROM orgs WHERE org_id = $1`,
        [orgId]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Organization not found',
        });
      }

      const preferences: EmailPreferences = rows[0].email_preferences || {
        weekly_summary: true,
        performance_alerts: true,
        forecast_updates: true,
        product_updates: true,
      };

      return res.status(200).json({
        success: true,
        data: preferences,
      });
    }

    if (req.method === 'POST') {
      // Update preferences
      const updates = req.body as Partial<EmailPreferences>;

      const { rows } = await pool.query(
        `UPDATE orgs
         SET email_preferences = email_preferences || $1::jsonb,
             updated_at = NOW()
         WHERE org_id = $2
         RETURNING email_preferences`,
        [JSON.stringify(updates), orgId]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Organization not found',
        });
      }

      return res.status(200).json({
        success: true,
        data: rows[0].email_preferences,
      });
    }

    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    });
  } catch (error) {
    console.error('Error in email preferences API:', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}
