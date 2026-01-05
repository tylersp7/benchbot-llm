/**
 * Website Traffic Summary API
 *
 * GET /api/data/website-traffic-summary
 *
 * Returns website traffic metrics from GA4 data (raw_imported_metrics).
 * Falls back to ad impressions as a traffic proxy if GA4 data is unavailable.
 */
import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger("website-traffic-summary-api");

interface TrafficMetric {
  label: string;
  value: string;
  change: string;
  trend: "up" | "down" | "flat";
}

interface WebsiteTrafficData {
  totalSessions: TrafficMetric;
  totalUsers: TrafficMetric;
  bounceRate: TrafficMetric;
  avgSessionDuration: TrafficMetric;
  topPages: Array<{ path: string; views: string }>;
  dataSource: "ga4" | "proxy" | "none";
}

// GA4 metric names as stored in raw_imported_metrics
const GA4_METRICS = {
  sessions: ["sessions", "ga:sessions", "ga4:sessions"],
  users: ["users", "totalUsers", "ga:users", "ga4:users", "ga4:totalUsers"],
  bounceRate: ["bounceRate", "ga:bounceRate", "ga4:bounceRate"],
  avgSessionDuration: [
    "avgSessionDuration",
    "sessionDuration",
    "ga:avgSessionDuration",
  ],
  pageViews: [
    "pageviews",
    "screenPageViews",
    "ga:pageviews",
    "ga4:screenPageViews",
  ],
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Check for GA4 provider connection
    const ga4Provider = await withPgClient(async client => {
      const result = await client.query<{ provider_id: string }>(
        `SELECT provider_id FROM org_provider_connections
         WHERE org_id = $1
           AND provider_id IN ('ga4', 'google_analytics', 'google-analytics')
           AND status = 'connected'
         LIMIT 1`,
        [orgId]
      );
      return result.rows[0]?.provider_id;
    });

    // Try to fetch GA4 data from raw_imported_metrics
    let hasGA4Data = false;
    const currentPeriod = {
      sessions: 0,
      users: 0,
      bounceRate: 0,
      avgDuration: 0,
    };
    const previousPeriod = {
      sessions: 0,
      users: 0,
      bounceRate: 0,
      avgDuration: 0,
    };

    if (ga4Provider) {
      // Query current period (last 30 days)
      const currentData = await withPgClient(async client => {
        const result = await client.query<{
          metric_name: string;
          total_value: string;
        }>(
          `SELECT
             metric_name,
             SUM(metric_value) AS total_value
           FROM raw_imported_metrics
           WHERE org_id = $1
             AND provider_id = $2
             AND metric_date >= CURRENT_DATE - INTERVAL '30 days'
             AND metric_name = ANY($3)
           GROUP BY metric_name`,
          [
            orgId,
            ga4Provider,
            [
              ...GA4_METRICS.sessions,
              ...GA4_METRICS.users,
              ...GA4_METRICS.bounceRate,
              ...GA4_METRICS.avgSessionDuration,
            ],
          ]
        );
        return result.rows;
      });

      // Parse GA4 metrics
      for (const row of currentData) {
        const name = row.metric_name.toLowerCase();
        const value = Number(row.total_value) || 0;

        if (GA4_METRICS.sessions.some(m => name.includes(m.toLowerCase()))) {
          currentPeriod.sessions = value;
          hasGA4Data = true;
        } else if (
          GA4_METRICS.users.some(m => name.includes(m.toLowerCase()))
        ) {
          currentPeriod.users = value;
          hasGA4Data = true;
        } else if (
          GA4_METRICS.bounceRate.some(m => name.includes(m.toLowerCase()))
        ) {
          currentPeriod.bounceRate = value;
        } else if (
          GA4_METRICS.avgSessionDuration.some(m =>
            name.includes(m.toLowerCase())
          )
        ) {
          currentPeriod.avgDuration = value;
        }
      }

      // Query previous period for comparison
      if (hasGA4Data) {
        const prevData = await withPgClient(async client => {
          const result = await client.query<{
            metric_name: string;
            total_value: string;
          }>(
            `SELECT
               metric_name,
               SUM(metric_value) AS total_value
             FROM raw_imported_metrics
             WHERE org_id = $1
               AND provider_id = $2
               AND metric_date >= CURRENT_DATE - INTERVAL '60 days'
               AND metric_date < CURRENT_DATE - INTERVAL '30 days'
               AND metric_name = ANY($3)
             GROUP BY metric_name`,
            [
              orgId,
              ga4Provider,
              [...GA4_METRICS.sessions, ...GA4_METRICS.users],
            ]
          );
          return result.rows;
        });

        for (const row of prevData) {
          const name = row.metric_name.toLowerCase();
          const value = Number(row.total_value) || 0;

          if (GA4_METRICS.sessions.some(m => name.includes(m.toLowerCase()))) {
            previousPeriod.sessions = value;
          } else if (
            GA4_METRICS.users.some(m => name.includes(m.toLowerCase()))
          ) {
            previousPeriod.users = value;
          }
        }
      }
    }

    // Fall back to impressions as traffic proxy if no GA4 data
    if (!hasGA4Data) {
      const proxyData = await withPgClient(async client => {
        const result = await client.query<{
          period: string;
          impressions: string;
          clicks: string;
        }>(
          `SELECT
             CASE
               WHEN day >= CURRENT_DATE - INTERVAL '30 days' THEN 'current'
               ELSE 'previous'
             END AS period,
             COALESCE(SUM(impressions), 0) AS impressions,
             COALESCE(SUM(clicks), 0) AS clicks
           FROM normalized_metrics_unified
           WHERE org_id = $1
             AND day >= CURRENT_DATE - INTERVAL '60 days'
           GROUP BY CASE
             WHEN day >= CURRENT_DATE - INTERVAL '30 days' THEN 'current'
             ELSE 'previous'
           END`,
          [orgId]
        );
        return result.rows;
      });

      for (const row of proxyData) {
        const impressions = Number(row.impressions) || 0;
        const clicks = Number(row.clicks) || 0;

        if (row.period === "current") {
          // Use impressions as "sessions" proxy, clicks as "users" proxy
          currentPeriod.sessions = impressions;
          currentPeriod.users = clicks;
          // Estimate bounce rate from clicks/impressions (inverted engagement)
          currentPeriod.bounceRate =
            impressions > 0
              ? Math.max(0, 100 - (clicks / impressions) * 1000)
              : 0;
        } else {
          previousPeriod.sessions = impressions;
          previousPeriod.users = clicks;
        }
      }
    }

    // Calculate changes
    const calculateChange = (
      current: number,
      previous: number
    ): { change: string; trend: "up" | "down" | "flat" } => {
      if (previous === 0)
        return {
          change: current > 0 ? "+100%" : "0%",
          trend: current > 0 ? "up" : "flat",
        };
      const pctChange = ((current - previous) / previous) * 100;
      const sign = pctChange > 0 ? "+" : "";
      const trend: "up" | "down" | "flat" =
        pctChange > 1 ? "up" : pctChange < -1 ? "down" : "flat";
      return { change: `${sign}${pctChange.toFixed(0)}%`, trend };
    };

    const formatDuration = (seconds: number): string => {
      const mins = Math.floor(seconds / 60);
      const secs = Math.floor(seconds % 60);
      return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    };

    const sessionsChange = calculateChange(
      currentPeriod.sessions,
      previousPeriod.sessions
    );
    const usersChange = calculateChange(
      currentPeriod.users,
      previousPeriod.users
    );

    const responseData: WebsiteTrafficData = {
      totalSessions: {
        label: hasGA4Data ? "Total Sessions" : "Impressions (Proxy)",
        value: currentPeriod.sessions.toLocaleString(),
        ...sessionsChange,
      },
      totalUsers: {
        label: hasGA4Data ? "Total Users" : "Clicks (Proxy)",
        value: currentPeriod.users.toLocaleString(),
        ...usersChange,
      },
      bounceRate: {
        label: "Bounce Rate",
        value: `${currentPeriod.bounceRate.toFixed(1)}%`,
        change: "0%", // Bounce rate comparison not implemented
        trend: "flat",
      },
      avgSessionDuration: {
        label: "Avg. Session Duration",
        value: hasGA4Data ? formatDuration(currentPeriod.avgDuration) : "N/A",
        change: "0%",
        trend: "flat",
      },
      topPages: [], // Top pages would need page-level GA4 data
      dataSource: hasGA4Data
        ? "ga4"
        : currentPeriod.sessions > 0
          ? "proxy"
          : "none",
    };

    logger.info("Website traffic summary returned", {
      context: {
        orgId,
        dataSource: responseData.dataSource,
        hasGA4Data,
        sessions: currentPeriod.sessions,
      },
    });

    res.status(200).json({ ok: true, data: responseData });
  } catch (error) {
    logger.error(
      "Error fetching website traffic data:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
