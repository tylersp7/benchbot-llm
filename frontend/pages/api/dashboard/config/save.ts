import type { NextApiRequest, NextApiResponse } from "next";
import { getPool } from "@/lib/server/db";
import { resolveOrgContext, handleOrgContextError } from "@/lib/server/tenancy";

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
  mode: "essentials" | "pro";
  widgets: Array<{ id: string; name: string }>;
  theme?: string;
  layout?: "grid" | "stack";
  selection?: string[];
  order?: string[];
  positions?: Array<{
    id: string;
    row: number;
    col: number;
    width?: number;
    height?: number;
  }>;
}

interface WidgetPosition {
  id: string | number;
  row?: number;
  col?: number;
  width?: number;
  height?: number;
}

type WidgetInput = string | number | WidgetPosition;

interface DatabaseError extends Error {
  code?: string;
}

interface ApiResponse<T = Record<string, unknown>> {
  success: boolean;
  data?: T;
  error?: string;
}

function isWidgetPosition(w: WidgetInput): w is WidgetPosition {
  return typeof w === "object" && w !== null && "id" in w;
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
    if (req.method !== "POST") {
      return res.status(405).json({
        success: false,
        error: `Method ${req.method} not allowed. Use POST.`,
      });
    }

    const { config, widgets, theme, layout } = req.body as {
      config: DashboardConfigData;
      widgets?: Array<
        | string
        | number
        | {
            id: string | number;
            row?: number;
            col?: number;
            width?: number;
            height?: number;
          }
      >;
      theme?: string;
      layout?: string;
    };

    if (!config || !config.mode) {
      return res.status(400).json({
        success: false,
        error: "Missing required fields: config with mode",
      });
    }

    const pool = getPool();

    const normalizedWidgets = (widgets || [])
      .map((w: WidgetInput, idx) => {
        let widgetId: string | number | undefined;
        if (typeof w === "object" && w !== null) {
          // Objects must have 'id' field - otherwise they're invalid
          widgetId = "id" in w ? w.id : undefined;
        } else {
          // Strings and numbers are used directly as IDs
          widgetId = w;
        }
        const resolvedId =
          widgetId !== undefined && widgetId !== null
            ? String(widgetId)
            : undefined;
        if (!resolvedId) return null;
        const row =
          isWidgetPosition(w) && typeof w.row === "number"
            ? w.row
            : Math.floor(idx / 3);
        const col =
          isWidgetPosition(w) && typeof w.col === "number" ? w.col : idx % 3;
        const width =
          isWidgetPosition(w) && typeof w.width === "number" ? w.width : 400;
        const height =
          isWidgetPosition(w) && typeof w.height === "number" ? w.height : 300;
        return { widgetId: resolvedId, row, col, width, height };
      })
      .filter(Boolean) as {
      widgetId: string;
      row: number;
      col: number;
      width: number;
      height: number;
    }[];

    if (
      Array.isArray(widgets) &&
      widgets.length > 0 &&
      normalizedWidgets.length === 0
    ) {
      return res.status(400).json({
        success: false,
        error: "Widget entries must include widget ids",
      });
    }

    try {
      await pool.query("BEGIN");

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
          theme || "default",
          layout || "grid",
        ]
      );

      if (Array.isArray(widgets) && normalizedWidgets.length > 0) {
        await pool.query(
          `DELETE FROM user_widget_positions WHERE org_id = $1`,
          [orgId]
        );

        await Promise.all(
          normalizedWidgets.map(entry =>
            pool.query(
              `INSERT INTO user_widget_positions (org_id, widget_id, row, col, width, height, updated_at)
               VALUES ($1, $2, $3, $4, $5, $6, NOW())
               ON CONFLICT (org_id, widget_id) DO UPDATE
               SET row = $3, col = $4, width = $5, height = $6, updated_at = NOW()`,
              [
                orgId,
                entry.widgetId,
                entry.row,
                entry.col,
                entry.width,
                entry.height,
              ]
            )
          )
        );
      }

      await pool.query("COMMIT");

      return res.status(200).json({
        success: true,
        data: {
          config: result.rows[0],
          widgetsCount: normalizedWidgets.length,
        },
      });
    } catch (dbErr) {
      await pool.query("ROLLBACK");
      const dbError = dbErr as DatabaseError;
      console.error("Database error saving config:", dbError);

      // Handle transient errors with retry logic
      if (
        dbError.code &&
        ["40001", "40P01", "08003", "08006", "57P03"].includes(dbError.code)
      ) {
        return res.status(503).json({
          success: false,
          error: "Database temporarily unavailable. Please try again.",
        });
      }

      return res.status(500).json({
        success: false,
        error: "Failed to save dashboard configuration",
      });
    }
  } catch (err) {
    console.error("Unexpected error in config save API:", err);
    return res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
}
