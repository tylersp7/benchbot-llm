import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { getDataSourceStatus } from "@/lib/server/onboarding-config";
import { withPgClient } from "@/lib/server/db";
import { getRequiredFields } from "@/lib/server/data-source-sync";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireAuthOrg(req);
    const dataSources = await getDataSourceStatus(auth.orgId);
    const { connections, logs, normalized } = await withPgClient(async client => {
      const connRes = await client.query<{
        id: string;
        status: string;
        last_sync_at: Date | null;
        provider_code: string;
      }>(
        `SELECT opc.id, opc.status, opc.last_sync_at, p.code AS provider_code
           FROM org_provider_connections opc
           JOIN providers p ON p.id = opc.provider_id
          WHERE opc.org_id = $1`,
        [auth.orgId]
      );

      const logRes = await client.query<{
        org_provider_connection_id: string;
        event_type: string;
        details: Record<string, unknown> | null;
        timestamp: Date;
      }>(
        `SELECT org_provider_connection_id, event_type, details, timestamp
           FROM provider_sync_logs l
          WHERE EXISTS (
            SELECT 1 FROM org_provider_connections opc
             WHERE opc.id = l.org_provider_connection_id AND opc.org_id = $1
          )
          ORDER BY timestamp DESC
          LIMIT 50`,
        [auth.orgId]
      );

      const normalizedRes = await client.query<{
        channel: string;
        metric_type: string;
        rows: number;
      }>(
        `SELECT channel, metric_type, COUNT(*) as rows
           FROM normalized_metrics_unified
          WHERE org_id = $1
            AND date >= (current_date - interval '90 days')
          GROUP BY channel, metric_type`,
        [auth.orgId]
      );

      return { connections: connRes.rows, logs: logRes.rows, normalized: normalizedRes.rows };
    });

    // Build summaries for UI retry guidance
    const summaries = connections.map(conn => {
      const byConn = logs.filter(l => l.org_provider_connection_id === conn.id);
      const lastEvent = byConn[0];
      const lastSuccess = byConn.find(l => l.event_type === "sync_success");
      const lastError = byConn.find(l => l.event_type === "sync_error");
      const lastErrorMessage =
        (lastError?.details && (lastError.details.message || lastError.details.error)) || null;
      const required = getRequiredFields(conn.provider_code);

      return {
        source: conn.provider_code,
        status: conn.status,
        lastSyncAt: conn.last_sync_at,
        lastEvent: lastEvent?.event_type ?? null,
        lastEventAt: lastEvent?.timestamp ?? null,
        lastSuccessAt: lastSuccess?.timestamp ?? null,
        lastErrorAt: lastError?.timestamp ?? null,
        lastErrorMessage,
        requiredFields: required,
        retryHint: lastErrorMessage
          ? "Check credentials/IDs and retry sync."
          : conn.status === "pending"
            ? "Complete auth then retry sync."
            : null,
      };
    });

    const normalizedChannels = Array.from(new Set(normalized.map(n => n.channel)));
    const normalizedMetrics = Array.from(new Set(normalized.map(n => n.metric_type)));

    return res
      .status(200)
      .json({ ok: true, dataSources, logs, summaries, normalizedCoverage: { channels: normalizedChannels, metrics: normalizedMetrics } });
  } catch (error) {
    console.error("[data-sources/status] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
