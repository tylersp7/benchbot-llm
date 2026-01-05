import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { resolveOrgContext, handleOrgContextError } from "@/lib/server/tenancy";

interface DashboardWidget {
  id: number;
  org_id: string;
  widget_name: string;
  widget_type: string;
  config: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  let orgId: string;
  try {
    ({ orgId } = resolveOrgContext(req));
  } catch (err) {
    return handleOrgContextError(err, res);
  }
  const { id } = req.query;

  if (!id || typeof id !== "string") {
    return res.status(400).json({ error: "Missing or invalid widget ID" });
  }

  const widgetId = parseInt(id, 10);
  if (isNaN(widgetId)) {
    return res.status(400).json({ error: "Invalid widget ID" });
  }

  if (req.method === "PUT") {
    const { widget_name, widget_type, config } = req.body;

    if (!widget_name && !widget_type && !config) {
      return res.status(400).json({ error: "No fields provided for update" });
    }

    const updates: string[] = [];
    const values: (string | Record<string, any> | number)[] = [orgId, widgetId];
    let paramIndex = 3;

    if (widget_name !== undefined) {
      updates.push(`widget_name = $${paramIndex++}`);
      values.push(widget_name);
    }
    if (widget_type !== undefined) {
      updates.push(`widget_type = $${paramIndex++}`);
      values.push(widget_type);
    }
    if (config !== undefined) {
      updates.push(`config = $${paramIndex++}`);
      values.push(config);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "No valid fields to update" });
    }

    return withPgClient(async client => {
      try {
        const result = await client.query<DashboardWidget>(
          `UPDATE dashboard_widgets
           SET ${updates.join(", ")}, updated_at = NOW()
           WHERE org_id = $1 AND id = $2
           RETURNING id, org_id, widget_name, widget_type, config, created_at, updated_at`,
          values
        );

        if (result.rows.length === 0) {
          return res
            .status(404)
            .json({ error: "Widget not found or not authorized" });
        }
        return res.status(200).json(result.rows[0]);
      } catch (error) {
        const dbErr = error as { code?: string };
        if (dbErr.code === "23505") {
          // Unique violation
          return res.status(409).json({
            error:
              "A widget with this name already exists for your organization.",
          });
        }
        console.error("Error updating dashboard widget:", error);
        return res
          .status(500)
          .json({ error: "Failed to update dashboard widget" });
      }
    });
  } else if (req.method === "DELETE") {
    return withPgClient(async client => {
      const result = await client.query(
        `DELETE FROM dashboard_widgets
         WHERE org_id = $1 AND id = $2`,
        [orgId, widgetId]
      );

      if (result.rowCount === 0) {
        return res
          .status(404)
          .json({ error: "Widget not found or not authorized" });
      }
      return res.status(204).end();
    });
  } else {
    res.setHeader("Allow", ["PUT", "DELETE"]);
    return res.status(405).json({ error: "Method not allowed" });
  }
}
