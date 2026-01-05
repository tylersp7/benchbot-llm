/**
 * Health Check Email Capture API
 *
 * POST /api/free/health-check/email - Capture email for a health check
 *
 * This is a PUBLIC endpoint - no authentication required.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";

// Simple email validation
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { healthCheckId, email, subscribeWeekly, companyName } = req.body;

  // Validate health check ID
  if (!healthCheckId || typeof healthCheckId !== "string") {
    return res.status(400).json({ error: "Health check ID is required" });
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(healthCheckId)) {
    return res.status(400).json({ error: "Invalid health check ID format" });
  }

  // Validate email
  if (!email || typeof email !== "string" || !isValidEmail(email)) {
    return res.status(400).json({ error: "Valid email is required" });
  }

  try {
    // Update the health check with email
    const result = await withPgClient(async client => {
      const { rowCount } = await client.query(
        `UPDATE public_health_checks
        SET
          email = $2,
          subscribe_weekly = $3,
          company_name = $4,
          email_captured_at = now()
        WHERE id = $1 AND email IS NULL`,
        [
          healthCheckId,
          email.toLowerCase().trim(),
          subscribeWeekly !== false, // Default to true
          companyName || null,
        ]
      );

      return rowCount;
    });

    if (result === 0) {
      // Check if the health check exists
      const exists = await withPgClient(async client => {
        const { rows } = await client.query(
          "SELECT id, email FROM public_health_checks WHERE id = $1",
          [healthCheckId]
        );
        return rows[0];
      });

      if (!exists) {
        return res.status(404).json({ error: "Health check not found" });
      }

      if (exists.email) {
        // Email already captured - that's fine, just acknowledge
        return res
          .status(200)
          .json({ ok: true, message: "Email already saved" });
      }
    }

    // TODO: Send email with results (integrate with Resend)
    // For now, just acknowledge the capture

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Email capture error:", error);
    return res.status(500).json({ error: "Failed to save email" });
  }
}
