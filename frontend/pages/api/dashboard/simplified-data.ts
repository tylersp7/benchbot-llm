import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';
import { withPgClient } from '@/lib/server/db';
import { createLogger } from '@/lib/logger';
import { runReportGeneration, RawCSVRow } from '@/lib/server/reporting';
import type { SimplifiedDashboardData } from '@/types/simplified-dashboard';

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const logger = createLogger();
  logger.setContext("route", "pages/api/dashboard/simplified-data");

  try {
    const { orgId, userId } = await authenticateApiRequest(req);

    const dbRows = await withPgClient(async (client) => {
      const result = await client.query<{
        date: string;
        spend: number;
        impressions: number;
        clicks: number;
        conversions: number;
        revenue: number;
      }>(
        `SELECT day as date, spend, impressions, clicks, conversions, revenue
           FROM normalized_metrics_unified
          WHERE org_id = $1
            AND day >= CURRENT_DATE - INTERVAL '30 days'
          ORDER BY day ASC`,
        [orgId]
      );
      return result.rows;
    });

    const data: RawCSVRow[] = dbRows.map(row => ({
      Date: row.date,
      Spend: row.spend,
      Impressions: row.impressions,
      Clicks: row.clicks,
      Conversions: row.conversions,
      Revenue: row.revenue,
    }));

    const fallback: SimplifiedDashboardData = {
      performanceSummary: {
        traffic: { value: "N/A", change: "0%", changeType: "neutral" },
        costEfficiency: { status: "unknown", details: "No simplified data available yet" },
        roiForecast: { value: "N/A", period: "7d" },
        focusToday: "Add data to see insights",
      },
      forecastBlock: {
        sevenDay: { metric: "spend", projection: "N/A", trend: "neutral" },
        thirtyDay: { metric: "spend", projection: "N/A", trend: "neutral" },
        explanation: "Not enough data to generate forecasts",
      },
      recommendations: [],
    };

    if (data.length === 0) {
      return res.status(200).json({ ok: true, data: fallback, message: "No data available for your organization." });
    }

    const reportOutput = await runReportGeneration(
      data,
      "My Organization", // Client name can be dynamic, or a placeholder for simplified view
      undefined, // No analyst notes for this simple endpoint
      true, // Enable forecasting for simplified view
      "general", // Industry can be dynamic, or a placeholder
      "simplified", // Force simplified mode
      orgId,
      userId,
      logger
    );

    const merged: SimplifiedDashboardData = {
      performanceSummary: reportOutput.simplified_report?.performanceSummary ?? fallback.performanceSummary,
      forecastBlock: reportOutput.simplified_report?.forecastBlock ?? fallback.forecastBlock,
      recommendations: reportOutput.simplified_report?.recommendations ?? fallback.recommendations,
    };

    res.status(200).json({ ok: true, data: merged });

  } catch (error) {
    logger.error('Error fetching simplified dashboard data:', error instanceof Error ? error : undefined);
    const message = error instanceof Error ? error.message : 'An unexpected error occurred';
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
