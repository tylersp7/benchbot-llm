import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { getPool } from '@/lib/server/db';

/**
 * API Route: /api/dashboard/config/save
 * Save and persist dashboard configuration
 * 
 * POST: Save dashboard configuration
 * Body: {
 *   config: DashboardConfig,
 *   widgets: number[],
 *   theme?: string,
 *   layout?: 'grid' | 'stack'
 * }
 */

interface DashboardConfigData {
  mode: 'essentials' | 'pro';
  widgets: Array<{ id: string; name: string }>;
  theme?: string;
  layout?: 'grid' | 'stack';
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

    // Verify authentication
    if (!userId || !orgId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Missing authentication',
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({
        success: false,
        error: `Method ${req.method} not allowed. Use POST.`,
      });
    }

    const { config, widgets, theme, layout } = req.body as {
      config: DashboardConfigData;
      widgets?: number[];
      theme?: string;
      layout?: string;
    };

    if (!config || !config.mode) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: config with mode',
      });
    }

    const pool = getPool();

    try {
      // Save dashboard configuration to database
      const result = await pool.query(
        `INSERT INTO user_dashboard_config (org_id, mode, config, theme, layout, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (org_id) DO UPDATE
         SET mode = $2, config = $3, theme = $4, layout = $5, updated_at = NOW()
         RETURNING org_id, mode, config, theme, layout, updated_at`,
        [
          orgId,
          config.mode,
          JSON.stringify(config),
          theme || 'default',
          layout || 'grid',
        ]
      );

      // If specific widgets were provided, update dashboard_widgets association
      if (Array.isArray(widgets) && widgets.length > 0) {
        // Clear existing widget associations
        await pool.query(
          `DELETE FROM user_dashboard_widgets WHERE org_id = $1`,
          [orgId]
        );

        // Add new widget associations
        await Promise.all(
          widgets.map((widgetId) =>
            pool.query(
              `INSERT INTO user_dashboard_widgets (org_id, widget_id, position, created_at)
               VALUES ($1, $2, $3, NOW())`,
              [orgId, widgetId, widgets.indexOf(widgetId)]
            )
          )
        );
      }

      return res.status(200).json({
        success: true,
        data: {
          config: result.rows[0],
          widgetsCount: widgets?.length || 0,
        },
      });
    } catch (dbError: any) {
      console.error('Database error saving config:', dbError);

      // Handle transient errors with retry logic
      if (['40001', '40P01', '08003', '08006', '57P03'].includes(dbError.code)) {
        return res.status(503).json({
          success: false,
          error: 'Database temporarily unavailable. Please try again.',
        });
      }

      return res.status(500).json({
        success: false,
        error: 'Failed to save dashboard configuration',
      });
    }
  } catch (err: any) {
    console.error('Unexpected error in config save API:', err);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}
