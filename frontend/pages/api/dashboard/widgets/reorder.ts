import type { NextApiRequest, NextApiResponse } from "next";
import { getPool } from "@/lib/server/db";
import { resolveOrgContext, handleOrgContextError } from "@/lib/server/tenancy";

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
  widget_id: number | string;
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
  let orgId: string;
  try {
    ({ orgId } = resolveOrgContext(req));
  } catch (err) {
    return handleOrgContextError(err, res);
  }

  try {
    if (req.method === "GET") {
      const pool = getPool();
      const result = await pool.query(
        `SELECT widget_id, row, col, width, height
         FROM user_widget_positions
         WHERE org_id = $1
         ORDER BY updated_at DESC`,
        [orgId]
      );
      return res.status(200).json({
        success: true,
        data: { positions: result.rows },
      });
    }

    if (req.method !== "POST") {
      return res.status(405).json({
        success: false,
        error: `Method ${req.method} not allowed. Use POST.`,
      });
    }

    const { positions } = req.body as { positions: WidgetPositionData[] };

    if (!Array.isArray(positions) || positions.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Missing or invalid positions array",
      });
    }

    const invalid = positions.find(
      pos =>
        pos.widget_id === undefined ||
        pos.widget_id === null ||
        pos.widget_id === ""
    );
    if (invalid) {
      return res.status(400).json({
        success: false,
        error: "Each position requires a widget_id (string or number)",
      });
    }

    const pool = getPool();

    // Update positions for each widget
    const updates = await Promise.all(
      positions.map(async pos => {
        if (
          typeof pos.row !== "number" ||
          typeof pos.col !== "number" ||
          typeof pos.width !== "number" ||
          typeof pos.height !== "number"
        ) {
          throw new Error(
            `Invalid position payload for widget ${pos.widget_id}`
          );
        }

        try {
          const widgetId = String(pos.widget_id);
          const result = await pool.query(
            `INSERT INTO user_widget_positions (org_id, widget_id, row, col, width, height, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, NOW())
             ON CONFLICT (org_id, widget_id) DO UPDATE
             SET row = $3, col = $4, width = $5, height = $6, updated_at = NOW()
             RETURNING widget_id, row, col, width, height`,
            [orgId, widgetId, pos.row, pos.col, pos.width, pos.height]
          );

          return result.rows[0];
        } catch (err) {
          console.error(
            `Error updating position for widget ${pos.widget_id}:`,
            err
          );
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
  } catch (err) {
    console.error("Error in widget reorder API:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to update widget positions",
    });
  }
}
