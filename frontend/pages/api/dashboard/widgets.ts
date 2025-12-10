import type { NextApiRequest, NextApiResponse } from 'next';
import { getAuth } from '@clerk/nextjs/server';
import { getPool } from '@/lib/server/db';

/**
 * API Route: /api/dashboard/widgets
 * CRUD operations for dashboard widgets
 * 
 * Methods:
 * - GET: List all widgets for the organization
 * - POST: Create a new widget
 * - PUT: Update an existing widget
 * - DELETE: Delete a widget
 */

interface WidgetData {
  id?: number;
  widget_name: string;
  widget_type: string;
  config: Record<string, any>;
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

    const pool = getPool();

    // GET: List all widgets for the organization
    if (req.method === 'GET') {
      try {
        const result = await pool.query(
          `SELECT id, widget_name, widget_type, config, created_at, updated_at 
           FROM dashboard_widgets 
           WHERE org_id = $1 
           ORDER BY created_at DESC`,
          [orgId]
        );

        return res.status(200).json({
          success: true,
          data: result.rows,
        });
      } catch (dbError: any) {
        console.error('Database error fetching widgets:', dbError);
        return res.status(500).json({
          success: false,
          error: 'Failed to fetch widgets',
        });
      }
    }

    // POST: Create a new widget
    if (req.method === 'POST') {
      const { widget_name, widget_type, config } = req.body as WidgetData;

      // Validate input
      if (!widget_name || !widget_type || !config) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields: widget_name, widget_type, config',
        });
      }

      try {
        const result = await pool.query(
          `INSERT INTO dashboard_widgets (org_id, widget_name, widget_type, config, created_at, updated_at)
           VALUES ($1, $2, $3, $4, NOW(), NOW())
           RETURNING id, widget_name, widget_type, config, created_at, updated_at`,
          [orgId, widget_name, widget_type, JSON.stringify(config)]
        );

        return res.status(201).json({
          success: true,
          data: result.rows[0],
        });
      } catch (dbError: any) {
        console.error('Database error creating widget:', dbError);
        return res.status(500).json({
          success: false,
          error: 'Failed to create widget',
        });
      }
    }

    // PUT: Update an existing widget
    if (req.method === 'PUT') {
      const { id, widget_name, widget_type, config } = req.body as WidgetData;

      if (!id) {
        return res.status(400).json({
          success: false,
          error: 'Missing widget ID',
        });
      }

      try {
        const result = await pool.query(
          `UPDATE dashboard_widgets 
           SET widget_name = COALESCE($1, widget_name),
               widget_type = COALESCE($2, widget_type),
               config = COALESCE($3, config),
               updated_at = NOW()
           WHERE id = $4 AND org_id = $5
           RETURNING id, widget_name, widget_type, config, created_at, updated_at`,
          [
            widget_name || null,
            widget_type || null,
            config ? JSON.stringify(config) : null,
            id,
            orgId,
          ]
        );

        if (result.rows.length === 0) {
          return res.status(404).json({
            success: false,
            error: 'Widget not found or unauthorized',
          });
        }

        return res.status(200).json({
          success: true,
          data: result.rows[0],
        });
      } catch (dbError: any) {
        console.error('Database error updating widget:', dbError);
        return res.status(500).json({
          success: false,
          error: 'Failed to update widget',
        });
      }
    }

    // DELETE: Delete a widget
    if (req.method === 'DELETE') {
      const { id } = req.query;

      if (!id) {
        return res.status(400).json({
          success: false,
          error: 'Missing widget ID',
        });
      }

      try {
        const result = await pool.query(
          `DELETE FROM dashboard_widgets 
           WHERE id = $1 AND org_id = $2
           RETURNING id`,
          [parseInt(id as string), orgId]
        );

        if (result.rows.length === 0) {
          return res.status(404).json({
            success: false,
            error: 'Widget not found or unauthorized',
          });
        }

        return res.status(200).json({
          success: true,
          data: { id: result.rows[0].id, deleted: true },
        });
      } catch (dbError: any) {
        console.error('Database error deleting widget:', dbError);
        return res.status(500).json({
          success: false,
          error: 'Failed to delete widget',
        });
      }
    }

    return res.status(405).json({
      success: false,
      error: `Method ${req.method} not allowed`,
    });
  } catch (err: any) {
    console.error('Unexpected error in widgets API:', err);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}
