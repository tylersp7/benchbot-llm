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

  if (req.method === "GET") {
    return withPgClient(async client => {
      const result = await client.query<DashboardWidget>(
        `SELECT id, org_id, widget_name, widget_type, config, created_at, updated_at
         FROM dashboard_widgets
         WHERE org_id = $1
         ORDER BY updated_at DESC`,
        [orgId]
      );
      return res.status(200).json(result.rows);
    });
  } else if (req.method === "POST") {
    const { widget_name, widget_type, config } = req.body;

    if (!widget_name || !widget_type || !config) {
      return res
        .status(400)
        .json({ error: "Missing widget_name, widget_type, or config" });
    }

    return withPgClient(async client => {
      try {
        const result = await client.query<DashboardWidget>(
          `INSERT INTO dashboard_widgets (org_id, widget_name, widget_type, config)
           VALUES ($1, $2, $3, $4)
           RETURNING id, org_id, widget_name, widget_type, config, created_at, updated_at`,
          [orgId, widget_name, widget_type, config]
        );
        return res.status(201).json(result.rows[0]);
      } catch (error) {
        const dbErr = error as { code?: string };
        if (dbErr.code === "23505") {
          // Unique violation
          return res.status(409).json({
            error:
              "A widget with this name already exists for your organization.",
          });
        }
        console.error("Error creating dashboard widget:", error);
        return res
          .status(500)
          .json({ error: "Failed to create dashboard widget" });
      }
    });
  } else {
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }
}
