/**
 * Link Health Check to Account API
 *
 * POST /api/attribution/link-health-check
 *
 * Called during user signup/login to link any prior health check
 * to the new account for conversion funnel tracking.
 *
 * @module pages/api/attribution/link-health-check
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { withPgClient } from "@/lib/server/db";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate
  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { email, eventType } = req.body as {
    email?: string;
    eventType?: "signup" | "login" | "paid_conversion";
    tier?: string;
    revenue?: number;
  };

  try {
    const result = await withPgClient(async client => {
      if (eventType === "paid_conversion") {
        // Record paid conversion
        const { tier, revenue } = req.body;
        const updateResult = await client.query<{ rows_updated: number }>(
          `SELECT record_health_check_paid_conversion($1, $2, $3) as rows_updated`,
          [orgId, tier ?? null, revenue ?? null]
        );
        return {
          linked: updateResult.rows[0]?.rows_updated ?? 0,
          eventType: "paid_conversion",
        };
      } else if (eventType === "login") {
        // Record login event
        const updateResult = await client.query<{ rows_updated: number }>(
          `SELECT link_health_check_to_org_v2($1, $2, true) as rows_updated`,
          [email ?? null, orgId]
        );
        return {
          linked: updateResult.rows[0]?.rows_updated ?? 0,
          eventType: "login",
        };
      } else {
        // Signup - link health check to org
        if (!email) {
          return { error: "Email required for signup linking", status: 400 };
        }

        const updateResult = await client.query<{ rows_updated: number }>(
          `SELECT link_health_check_to_org_v2($1, $2, false) as rows_updated`,
          [email, orgId]
        );
        return {
          linked: updateResult.rows[0]?.rows_updated ?? 0,
          eventType: "signup",
        };
      }
    });

    if ("error" in result && "status" in result) {
      return res.status(result.status as number).json({ error: result.error });
    }

    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error("[api/attribution/link-health-check] Error:", error);
    return res.status(500).json({ error: "Failed to link health check" });
  }
}
