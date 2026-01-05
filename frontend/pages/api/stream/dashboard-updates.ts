/**
 * Dashboard Updates Stream (Server-Sent Events)
 *
 * Provides real-time dashboard metric updates using SSE.
 * SSE is ideal for one-way server-to-client streaming,
 * which is perfect for live dashboard updates.
 *
 * Usage:
 * - Connect: EventSource('/api/stream/dashboard-updates')
 * - Events: 'metrics', 'alert', 'refresh', 'error'
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

interface MetricsUpdate {
  type: "metrics";
  timestamp: string;
  data: {
    spend: number;
    leads: number;
    costPerLead: number;
    roas: number;
    deltaFromLastHour: {
      spend: number;
      leads: number;
    };
  };
}

interface AlertUpdate {
  type: "alert";
  timestamp: string;
  data: {
    id: string;
    severity: "info" | "warning" | "critical";
    message: string;
    metric?: string;
    value?: number;
    threshold?: number;
  };
}

interface RefreshUpdate {
  type: "refresh";
  timestamp: string;
  data: {
    source: string;
    recordsUpdated: number;
  };
}

type StreamUpdate = MetricsUpdate | AlertUpdate | RefreshUpdate;

// Store active connections per org for broadcasting
const activeConnections = new Map<string, Set<(data: StreamUpdate) => void>>();

// Export for broadcasting from other API routes
export function broadcastToOrg(orgId: string, update: StreamUpdate): void {
  const connections = activeConnections.get(orgId);
  if (connections) {
    connections.forEach(send => send(update));
  }
}

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const logger = createLogger();
  logger.setContext("component", "api/stream/dashboard-updates");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate
  let orgId: string;
  try {
    const auth = await requireAuthOrg(req);
    orgId = auth.orgId;
  } catch {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // Set SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // For nginx

  // Send initial connection event
  res.write(
    `event: connected\ndata: ${JSON.stringify({ orgId, timestamp: new Date().toISOString() })}\n\n`
  );

  // Function to send updates to this client
  const sendUpdate = (update: StreamUpdate) => {
    try {
      res.write(`event: ${update.type}\ndata: ${JSON.stringify(update)}\n\n`);
    } catch {
      // Client disconnected
    }
  };

  // Register this connection
  if (!activeConnections.has(orgId)) {
    activeConnections.set(orgId, new Set());
  }
  activeConnections.get(orgId)!.add(sendUpdate);

  logger.info("SSE client connected", {
    context: { orgId, activeClients: activeConnections.get(orgId)!.size },
  });

  // Set up periodic metrics polling
  const metricsInterval = setInterval(async () => {
    try {
      const metrics = await fetchLiveMetrics(orgId);
      sendUpdate({
        type: "metrics",
        timestamp: new Date().toISOString(),
        data: metrics,
      });
    } catch (error) {
      logger.error("Failed to fetch live metrics", error as Error);
    }
  }, 30000); // Every 30 seconds

  // Set up alert checking
  const alertInterval = setInterval(async () => {
    try {
      const alerts = await checkForNewAlerts(orgId);
      for (const alert of alerts) {
        sendUpdate({
          type: "alert",
          timestamp: new Date().toISOString(),
          data: alert,
        });
      }
    } catch (error) {
      logger.error("Failed to check alerts", error as Error);
    }
  }, 60000); // Every 60 seconds

  // Send initial metrics immediately
  try {
    const initialMetrics = await fetchLiveMetrics(orgId);
    sendUpdate({
      type: "metrics",
      timestamp: new Date().toISOString(),
      data: initialMetrics,
    });
  } catch (error) {
    logger.error("Failed to send initial metrics", error as Error);
  }

  // Keep-alive ping every 15 seconds
  const pingInterval = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      // Client disconnected
    }
  }, 15000);

  // Cleanup on disconnect
  req.on("close", () => {
    clearInterval(metricsInterval);
    clearInterval(alertInterval);
    clearInterval(pingInterval);

    const connections = activeConnections.get(orgId);
    if (connections) {
      connections.delete(sendUpdate);
      if (connections.size === 0) {
        activeConnections.delete(orgId);
      }
    }

    logger.info("SSE client disconnected", {
      context: {
        orgId,
        remainingClients: activeConnections.get(orgId)?.size || 0,
      },
    });
  });
}

/**
 * Fetch live metrics from database
 */
async function fetchLiveMetrics(orgId: string): Promise<MetricsUpdate["data"]> {
  return withPgClient(async client => {
    // Last 24 hours
    const current = await client.query(
      `SELECT
         COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as spend,
         COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END), 0) as leads,
         COALESCE(AVG(CASE WHEN metric_type = 'cost_per_lead' THEN metric_value ELSE NULL END), 0) as cpl,
         COALESCE(AVG(CASE WHEN metric_type = 'roas' THEN metric_value ELSE NULL END), 0) as roas
       FROM normalized_metrics_unified
       WHERE org_id = $1 AND date >= NOW() - INTERVAL '24 hours'`,
      [orgId]
    );

    // Previous hour for delta calculation
    const previousHour = await client.query(
      `SELECT
         COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as spend,
         COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END), 0) as leads
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND date >= NOW() - INTERVAL '2 hours'
         AND date < NOW() - INTERVAL '1 hour'`,
      [orgId]
    );

    const curr = current.rows[0] || {};
    const prev = previousHour.rows[0] || {};

    const calcDelta = (c: number, p: number): number => {
      if (p === 0) return 0;
      return ((c - p) / p) * 100;
    };

    return {
      spend: parseFloat(curr.spend) || 0,
      leads: parseInt(curr.leads) || 0,
      costPerLead: parseFloat(curr.cpl) || 0,
      roas: parseFloat(curr.roas) || 0,
      deltaFromLastHour: {
        spend: calcDelta(parseFloat(curr.spend), parseFloat(prev.spend)),
        leads: calcDelta(parseInt(curr.leads), parseInt(prev.leads)),
      },
    };
  });
}

/**
 * Check for new unread alerts
 */
async function checkForNewAlerts(
  orgId: string
): Promise<AlertUpdate["data"][]> {
  return withPgClient(async client => {
    const result = await client.query(
      `SELECT id, severity, message, metric, value, threshold
       FROM alerts
       WHERE org_id = $1
         AND dismissed_at IS NULL
         AND created_at >= NOW() - INTERVAL '1 minute'
       ORDER BY created_at DESC
       LIMIT 5`,
      [orgId]
    );

    return result.rows.map(row => ({
      id: row.id,
      severity: row.severity || "info",
      message: row.message,
      metric: row.metric,
      value: row.value,
      threshold: row.threshold,
    }));
  });
}
