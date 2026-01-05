import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "../../../lib/server/auth";
import { withPgClient } from "../../../lib/server/db";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await authenticateApiRequest(req, ["ADMIN", "OWNER"]);
    const { orgId } = auth;

    if (req.method === "GET") {
      return await withPgClient(async client => {
        const result = await client.query(
          `SELECT excel_config FROM org_settings WHERE org_id = $1`,
          [orgId]
        );
        return res.status(200).json({ settings: result.rows[0] || {} });
      });
    }

    if (req.method === "PUT") {
      const { excel_config } = req.body;
      return await withPgClient(async client => {
        // Upsert org_settings
        await client.query(
          `INSERT INTO org_settings (org_id, excel_config)
           VALUES ($1, $2)
           ON CONFLICT (org_id) 
           DO UPDATE SET excel_config = $2, updated_at = NOW()`,
          [orgId, excel_config]
        );
        return res.status(200).json({ ok: true });
      });
    }

    res.setHeader("Allow", "GET, PUT");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Org Settings API Error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}
