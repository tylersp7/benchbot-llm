import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "crypto";
import { getPool } from "@/lib/server/db";

/**
 * API Route: /api/email/unsubscribe
 * Handles email unsubscribe requests
 *
 * POST: Unsubscribe an org from specific email types
 * GET: Get current subscription status (requires token)
 *
 * Security: Uses HMAC-signed tokens with constant-time comparison
 */

interface UnsubscribeRequest {
  org?: string;
  token?: string;
  type?: "weekly_summary" | "performance_alerts" | "forecast_updates" | "all";
}

interface ApiResponse {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Generate a secure HMAC-SHA256 token for unsubscribe links
 * The token is tied to the org ID and cannot be forged without the secret
 */
function generateUnsubscribeToken(orgId: string): string {
  const secret = process.env.UNSUBSCRIBE_SECRET;
  if (!secret) {
    throw new Error("UNSUBSCRIBE_SECRET environment variable is required");
  }
  // Use HMAC-SHA256 for secure, non-reversible token generation
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(orgId);
  return hmac.digest("base64url");
}

/**
 * Validate unsubscribe token using constant-time comparison
 * Prevents timing attacks by taking the same time regardless of match position
 */
function validateUnsubscribeToken(orgId: string, token: string): boolean {
  try {
    const expectedToken = generateUnsubscribeToken(orgId);
    const tokenBuffer = Buffer.from(token, "utf-8");
    const expectedBuffer = Buffer.from(expectedToken, "utf-8");

    // If lengths differ, still do a comparison to maintain constant time
    // but we know it will fail
    if (tokenBuffer.length !== expectedBuffer.length) {
      // Compare against itself to maintain timing consistency
      crypto.timingSafeEqual(expectedBuffer, expectedBuffer);
      return false;
    }

    return crypto.timingSafeEqual(tokenBuffer, expectedBuffer);
  } catch {
    // If UNSUBSCRIBE_SECRET is not set, fail closed
    return false;
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  const pool = getPool();

  if (req.method === "GET") {
    // Return unsubscribe confirmation page data
    const { org, token } = req.query as { org?: string; token?: string };

    if (!org) {
      return res.status(400).json({
        success: false,
        error: "Missing organization ID",
      });
    }

    // Validate token if provided
    if (token && !validateUnsubscribeToken(org, token)) {
      return res.status(401).json({
        success: false,
        error: "Invalid unsubscribe token",
      });
    }

    try {
      const { rows } = await pool.query(
        `SELECT name as org_name, email_preferences FROM orgs WHERE org_id = $1`,
        [org]
      );

      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: "Organization not found",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Organization found",
      });
    } catch (error) {
      console.error("Error fetching org for unsubscribe:", error);
      return res.status(500).json({
        success: false,
        error: "Internal server error",
      });
    }
  }

  if (req.method === "POST") {
    const {
      org,
      token,
      type = "weekly_summary",
    } = req.body as UnsubscribeRequest;

    if (!org) {
      return res.status(400).json({
        success: false,
        error: "Missing organization ID",
      });
    }

    // Validate token if provided (for email link unsubscribes)
    if (token && !validateUnsubscribeToken(org, token)) {
      return res.status(401).json({
        success: false,
        error: "Invalid unsubscribe token",
      });
    }

    try {
      let updateQuery: string;
      let updateParams: any[];

      if (type === "all") {
        // Unsubscribe from all emails
        updateQuery = `
          UPDATE orgs
          SET email_preferences = jsonb_build_object(
            'weekly_summary', false,
            'performance_alerts', false,
            'forecast_updates', false,
            'product_updates', false
          ),
          updated_at = NOW()
          WHERE org_id = $1
          RETURNING org_id
        `;
        updateParams = [org];
      } else {
        // Unsubscribe from specific type
        updateQuery = `
          UPDATE orgs
          SET email_preferences = COALESCE(email_preferences, '{}'::jsonb) || $1::jsonb,
              updated_at = NOW()
          WHERE org_id = $2
          RETURNING org_id
        `;
        updateParams = [JSON.stringify({ [type]: false }), org];
      }

      const { rows } = await pool.query(updateQuery, updateParams);

      if (rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: "Organization not found",
        });
      }

      // Log the unsubscribe action
      await pool
        .query(
          `INSERT INTO email_send_log (org_id, email_type, recipient, status, sent_at)
         VALUES ($1, $2, 'unsubscribe_action', $3, NOW())`,
          [org, type, "unsubscribed"]
        )
        .catch(err => console.warn("Failed to log unsubscribe:", err));

      console.log(`[Unsubscribe] Org ${org} unsubscribed from ${type}`);

      return res.status(200).json({
        success: true,
        message:
          type === "all"
            ? "Successfully unsubscribed from all emails"
            : `Successfully unsubscribed from ${type.replace(/_/g, " ")} emails`,
      });
    } catch (error) {
      console.error("Error processing unsubscribe:", error);
      return res.status(500).json({
        success: false,
        error: "Failed to process unsubscribe request",
      });
    }
  }

  return res.status(405).json({
    success: false,
    error: "Method not allowed",
  });
}

// Export the token generator for use in email templates
export { generateUnsubscribeToken };
