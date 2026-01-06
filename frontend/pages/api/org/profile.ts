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
      const { rows } = await client.query(
        `SELECT plan_tier, user_tier, subscription_tier FROM public.orgs WHERE org_id = $1`,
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
    });
  } catch (error) {
    console.error("Error fetching org profile:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
