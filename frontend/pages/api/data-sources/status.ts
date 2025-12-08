import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { getDataSourceStatus } from "@/lib/server/onboarding-config";
import { withPgClient } from "@/lib/server/db";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const dataSources = await getDataSourceStatus(auth.orgId);
    const logs = await withPgClient(async client => {
      const result = await client.query<{
        org_provider_connection_id: string;
        event_type: string;
        details: any;
        timestamp: Date;
      }>(
        `SELECT org_provider_connection_id, event_type, details, timestamp
           FROM provider_sync_logs l
          WHERE EXISTS (
            SELECT 1 FROM org_provider_connections opc
             WHERE opc.id = l.org_provider_connection_id AND opc.org_id = $1
          )
          ORDER BY timestamp DESC
          LIMIT 20`,
        [auth.orgId]
      );
      return result.rows;
    });
    return res.status(200).json({ ok: true, dataSources, logs });
  } catch (error) {
    console.error("[data-sources/status] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
