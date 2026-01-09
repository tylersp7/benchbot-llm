import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { withPgClient } from "../../../lib/server/db";

/**
 * Dashboard state determines where to route users:
 * - onboarding_incomplete: No dashboard config → /onboarding
 * - sources_unlinked: Has config but no connected sources → /connectors
 * - sync_in_progress: Sources connected but syncing → /dashboard (with sync banner)
 * - ready: At least one source synced with data → /dashboard
 */
export type DashboardState =
  | "onboarding_incomplete"
  | "sources_unlinked"
  | "sync_in_progress"
  | "ready";

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);
    if (!orgId) {
      return res
        .status(401)
        .json({ ok: false, error: "Authentication failed" });
    }

    const result = await withPgClient(async client => {
      // Fetch org info, dashboard config, and data source status in one query
      const { rows } = await client.query(
        `SELECT
          o.plan_tier,
          o.user_tier,
          o.subscription_tier,
          EXISTS(SELECT 1 FROM dashboard_configs dc WHERE dc.org_id = o.org_id) as has_dashboard_config,
          (
            SELECT COUNT(*)
            FROM org_provider_connections opc
            WHERE opc.org_id = o.org_id AND opc.status = 'connected'
          )::int as connected_sources_count,
          (
            SELECT COUNT(*)
            FROM org_provider_connections opc
            WHERE opc.org_id = o.org_id
              AND opc.status = 'connected'
              AND opc.last_sync_at IS NOT NULL
              AND opc.last_sync_at < NOW() - INTERVAL '1 hour'
          )::int as synced_sources_count,
          (
            SELECT MIN(opc.last_sync_at)
            FROM org_provider_connections opc
            WHERE opc.org_id = o.org_id AND opc.status = 'connected'
          ) as oldest_sync_at
        FROM public.orgs o
        WHERE o.org_id = $1`,
        [orgId]
      );
      return rows[0];
    });

    if (!result) {
      return res
        .status(404)
        .json({ ok: false, error: "Organization not found" });
    }

    const billingTier = result.subscription_tier;
    const planTier =
      billingTier === "pro" || billingTier === "enterprise"
        ? "pro"
        : "essentials";

    // Determine dashboard state
    let dashboardState: DashboardState = "ready";

    if (!result.has_dashboard_config) {
      // No dashboard config = onboarding not complete
      dashboardState = "onboarding_incomplete";
    } else if (result.connected_sources_count === 0) {
      // Has config but no connected sources
      dashboardState = "sources_unlinked";
    } else if (result.synced_sources_count === 0) {
      // Has connected sources but none have completed their first sync
      dashboardState = "sync_in_progress";
    } else {
      // At least one source has synced data
      dashboardState = "ready";
    }

    res.status(200).json({
      ok: true,
      orgId,
      planTier,
      userTier: result.user_tier,
      // Keep onboardingComplete for backwards compatibility
      onboardingComplete: result.has_dashboard_config === true,
      // New comprehensive state
      dashboardState,
      connectedSourcesCount: result.connected_sources_count,
      syncedSourcesCount: result.synced_sources_count,
    });
  } catch (error) {
    console.error("Error fetching org profile:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
