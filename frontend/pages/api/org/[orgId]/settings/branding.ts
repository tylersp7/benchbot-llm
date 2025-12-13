import { NextApiRequest, NextApiResponse } from "next";
import { resolveOrgContext, handleOrgContextError } from "@/lib/server/tenancy";
import { withPgClient } from "@/lib/server/db";
import { requireAuthOrg, requireRole } from "@/lib/server/auth";

// Disable body parsing for file uploads if needed, but for now we expect JSON
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb', // Adjust as needed
    },
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // GET: Any authenticated org member can read branding
  // POST: Only admins/owners can update branding
  if (req.method === "GET") {
    let orgId: string;
    try {
      const ctx = await requireAuthOrg(req);
      orgId = ctx.orgId;
    } catch (error) {
      handleOrgContextError(error, res);
      return;
    }

    // Ensure the orgId in the path matches the authenticated orgId
    const { orgId: paramOrgId } = req.query;
    if (paramOrgId !== orgId) {
      return res.status(403).json({ error: "Forbidden: Org ID mismatch" });
    }

    try {
      const settings = await withPgClient(async client => {
        const result = await client.query(
          `SELECT logo_url, brand_primary_color FROM org_settings WHERE org_id = $1`,
          [orgId]
        );
        return result.rows[0] || {};
      });
      return res.status(200).json(settings);
    } catch (error) {
      console.error("Failed to retrieve branding settings:", error);
      return res.status(500).json({ error: "Failed to retrieve branding settings" });
    }
  }

  // POST: Require admin/owner role
  let userId: string;
  let orgId: string;

  try {
    const ctx = await requireRole(req, ["ADMIN", "OWNER"]);
    userId = ctx.userId;
    orgId = ctx.orgId;
  } catch (error) {
    handleOrgContextError(error, res);
    return;
  }

  // Ensure the orgId in the path matches the authenticated orgId
  const { orgId: paramOrgId } = req.query;
  if (paramOrgId !== orgId) {
    return res.status(403).json({ error: "Forbidden: Org ID mismatch" });
  }

  if (req.method === "POST") {
    try {
      const settings = await withPgClient(async client => {
        const result = await client.query(
          `SELECT logo_url, brand_primary_color FROM org_settings WHERE org_id = $1`,
          [orgId]
        );
        return result.rows[0] || {};
      });
      return res.status(200).json(settings);
    } catch (error) {
      console.error("Failed to retrieve branding settings:", error);
      return res.status(500).json({ error: "Failed to retrieve branding settings" });
    }
  } else if (req.method === "POST") {
    const { logo_url, brand_primary_color } = req.body;

    // Basic validation
    if (logo_url && typeof logo_url !== "string") {
      return res.status(400).json({ error: "Invalid logo_url format" });
    }
    if (brand_primary_color && typeof brand_primary_color !== "string") {
      return res.status(400).json({ error: "Invalid brand_primary_color format" });
    }

    try {
      await withPgClient(async client => {
        const query = `
          INSERT INTO org_settings (org_id, logo_url, brand_primary_color)
          VALUES ($1, $2, $3)
          ON CONFLICT (org_id) DO UPDATE SET
            logo_url = EXCLUDED.logo_url,
            brand_primary_color = EXCLUDED.brand_primary_color
        `;
        await client.query(query, [orgId, logo_url ?? null, brand_primary_color ?? null]);
      });

      const updatedSettings = await withPgClient(async client => {
        const result = await client.query(
          `SELECT logo_url, brand_primary_color FROM org_settings WHERE org_id = $1`,
          [orgId]
        );
        return result.rows[0] || {};
      });
      return res.status(200).json({ message: "Branding settings updated successfully", settings: updatedSettings });
    } catch (error) {
      console.error("Failed to update branding settings:", error);
      return res.status(500).json({ error: "Failed to update branding settings" });
    }
  } else {
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}
