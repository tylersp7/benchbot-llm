import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger("dashboard-config-api");

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    logger.info(`Fetching dashboard config for org: ${orgId}`);

    const { rows } = await withPgClient(async client => {
      return client.query(
        `SELECT config_json FROM public.dashboard_configs WHERE org_id = $1`,
        [orgId]
      );
    });

    if (rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "Dashboard configuration not found for this organization.",
      });
    }

    res.status(200).json({ ok: true, config: rows[0].config_json });
  } catch (error) {
    logger.error(
      "Error fetching dashboard config:",
      error instanceof Error ? error : undefined,
      { context: req.query }
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
