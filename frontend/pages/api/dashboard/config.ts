import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";
import { cacheGetOrCompute } from "@/lib/redis/cache";

const logger = createLogger("dashboard-config-api");

interface ConfigRow {
  config_json: Record<string, unknown>;
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    logger.info(`Fetching dashboard config for org: ${orgId}`);

    // Use Redis cache with 5-minute TTL for config (rarely changes)
    const cacheResult = await cacheGetOrCompute<ConfigRow | null>(
      orgId,
      "dashboard-config",
      {}, // No additional params needed - config is per-org
      async () => {
        const { rows } = await withPgClient(async client => {
          return client.query<ConfigRow>(
            `SELECT config_json FROM public.dashboard_configs WHERE org_id = $1`,
            [orgId]
          );
        });
        return rows[0] ?? null;
      }
    );

    // Add cache headers for client-side caching
    // Config rarely changes - use stale-while-revalidate for browser caching
    res.setHeader("X-Cache", cacheResult.cached ? "HIT" : "MISS");
    res.setHeader(
      "Cache-Control",
      "private, max-age=60, stale-while-revalidate=300"
    );
    if (cacheResult.latencyMs !== undefined) {
      res.setHeader("X-Cache-Latency", `${cacheResult.latencyMs}ms`);
    }

    if (!cacheResult.data) {
      return res.status(404).json({
        ok: false,
        error: "Dashboard configuration not found for this organization.",
      });
    }

    res.status(200).json({ ok: true, config: cacheResult.data.config_json });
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
