/**
 * API Route: Verify Password for API Documentation Access
 *
 * SECURITY:
 * - Password stored server-side only (NOT in NEXT_PUBLIC_ env var)
 * - Returns secure HTTP-only cookie for session management
 * - No password exposure to client
 * - Rate limiting recommended in production
 *
 * USAGE:
 * POST /api/verify-docs-password
 * Body: { password: string }
 * Returns: { success: boolean } with Set-Cookie header
 */

import type { NextApiRequest, NextApiResponse } from "next";

type ResponseData = {
  success: boolean;
  error?: string;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ResponseData>
) {
  // Handle GET requests to check auth status
  if (req.method === "GET") {
    const authCookie = req.cookies["docs-auth"];
    if (authCookie === "true") {
      return res.status(200).json({ success: true });
    }
    return res.status(401).json({ success: false, error: "Not authenticated" });
  }

  // Only allow POST requests for authentication
  if (req.method !== "POST") {
    return res
      .status(405)
      .json({ success: false, error: "Method not allowed" });
  }

  try {
    const { password } = req.body;

    // Validate input
    if (!password || typeof password !== "string") {
      return res
        .status(400)
        .json({ success: false, error: "Password required" });
    }

    // Get server-side password (NEVER expose to client)
    const correctPassword = process.env.SWAGGER_UI_PASSWORD;

    if (!correctPassword) {
      console.error("[Security] SWAGGER_UI_PASSWORD not configured");
      return res
        .status(500)
        .json({ success: false, error: "Server configuration error" });
    }

    // Verify password
    if (password === correctPassword) {
      // Set secure HTTP-only session cookie
      // Valid for 1 hour (3600 seconds)
      res.setHeader(
        "Set-Cookie",
        `docs-auth=true; HttpOnly; Secure; SameSite=Strict; Max-Age=3600; Path=/`
      );

      return res.status(200).json({ success: true });
    }

    // Invalid password
    return res.status(401).json({ success: false, error: "Invalid password" });
  } catch (error) {
    console.error("[verify-docs-password] Error:", error);
    return res
      .status(500)
      .json({ success: false, error: "Internal server error" });
  }
}
