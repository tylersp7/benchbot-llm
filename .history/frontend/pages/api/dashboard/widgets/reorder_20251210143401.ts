import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { getPool } from '@/lib/server/db';

/**
 * API Route: /api/dashboard/widgets/reorder
 * Update widget ordering and positioning on the dashboard
 * 
 * POST: Save widget positions
 * Body: {
 *   positions: [{
 *     widget_id: number,
 *     row: number,
 *     col: number,
 *     width: number,
 *     height: number
 *   }]
 * }
 */

interface WidgetPositionData {
  widget_id: number;
  row: number;
  col: number;
  width: number;
  height: number;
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

    const { positions } = req.body as { positions: WidgetPositionData[] };

    if (!Array.isArray(positions) || positions.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Missing or invalid positions array',
      });
    }

    const pool = getPool();

    // Update positions for each widget
    const updates = await Promise.all(
      positions.map(async (pos) => {
        try {
          const result = await pool.query(
            `INSERT INTO user_widget_positions (org_id, widget_id, row, col, width, height, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, NOW())
             ON CONFLICT (org_id, widget_id) DO UPDATE
             SET row = $3, col = $4, width = $5, height = $6, updated_at = NOW()
             RETURNING widget_id, row, col, width, height`,
            [orgId, pos.widget_id, pos.row, pos.col, pos.width, pos.height]
          );

          return result.rows[0];
        } catch (err: any) {
          console.error(`Error updating position for widget ${pos.widget_id}:`, err);
          throw err;
        }
      })
    );

    return res.status(200).json({
      success: true,
      data: {
        updatedCount: updates.length,
        positions: updates,
      },
    });
  } catch (err: any) {
    console.error('Error in widget reorder API:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to update widget positions',
    });
  }
}
