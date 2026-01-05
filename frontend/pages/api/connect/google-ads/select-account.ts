import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import {
  setDataSourceCredentials,
  getDataSourceCredentials,
} from "@/lib/server/onboarding-config";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireAuthOrg(req);
  const { customerId } = req.body;

  if (!customerId || typeof customerId !== "string") {
    return res.status(400).json({ error: "Missing or invalid customerId" });
  }

  // Validate customer ID format (should be 10 digits, optionally with dashes)
  const cleanId = customerId.replace(/-/g, "");
  if (!/^\d{10}$/.test(cleanId)) {
    return res.status(400).json({ error: "Invalid customer ID format" });
  }

  try {
    // Get existing credentials (should be in "pending" status from OAuth callback)
    const existing = await getDataSourceCredentials(auth.orgId, "google_ads");

    if (!existing?.credentials) {
      return res.status(400).json({
        error: "No pending Google Ads credentials found. Please reconnect.",
      });
    }

    // Update credentials with the selected customer_id
    const updatedCredentials = {
      ...existing.credentials,
      customer_id: cleanId,
    };

    await setDataSourceCredentials(
      auth.orgId,
      "google_ads",
      { credentials: updatedCredentials },
      "connected"
    );

    return res.json({ success: true });
  } catch (error) {
    console.error("[connect/google-ads/select-account] failed:", error);
    return res.status(500).json({ error: "Failed to save account selection" });
  }
}
