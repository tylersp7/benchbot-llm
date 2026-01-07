import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { withPgClient } from "../../../lib/server/db";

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
      // Fetch org info and check if onboarding is complete (has dashboard_config)
      const { rows } = await client.query(
        `SELECT
          o.plan_tier,
          o.user_tier,
          o.subscription_tier,
          EXISTS(SELECT 1 FROM dashboard_configs dc WHERE dc.org_id = o.org_id) as has_dashboard_config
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

    res.status(200).json({
      ok: true,
      orgId,
      planTier,
      userTier: result.user_tier,
      onboardingComplete: result.has_dashboard_config === true,
    });
  } catch (error) {
    console.error("Error fetching org profile:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
