import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { getProviderIdByCode } from "@/lib/server/normalization";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const { sourceType } = req.body;

    if (!sourceType || typeof sourceType !== "string") {
      return res.status(400).json({ error: "Missing or invalid sourceType" });
    }

    await withPgClient(async client => {
      // Update data_sources table
      await client.query(
        `UPDATE data_sources
         SET status = 'disconnected', metadata_json = '{}'::jsonb, updated_at = now()
         WHERE org_id = $1 AND source_type = $2`,
        [auth.orgId, sourceType]
      );

      // Update org_provider_connections table
      const providerId = await getProviderIdByCode(sourceType, client);
      await client.query(
        `UPDATE org_provider_connections
         SET status = 'disconnected', auth_payload = '{}'::jsonb, updated_at = now()
         WHERE org_id = $1 AND provider_id = $2`,
        [auth.orgId, providerId]
      );
    });

    return res
      .status(200)
      .json({ ok: true, message: `Disconnected ${sourceType}` });
  } catch (error) {
    console.error("[data-sources/disconnect] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
