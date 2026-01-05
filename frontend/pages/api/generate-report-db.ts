import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";
import { runReportGeneration, RawCSVRow } from "@/lib/server/reporting";

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const logger = createLogger();
  logger.setContext("route", "pages/api/generate-report-db");

  try {
    const { orgId, userId } = await authenticateApiRequest(req);
    const {
      enable_forecasting = true,
      industry = "b2b_saas",
      client_name = "My Organization",
    } = req.body;

    const dbRows = await withPgClient(async client => {
      // normalized_metrics_unified stores metrics in narrow format (metric_type, metric_value)
      // We need to pivot to wide format (one row per date with spend, impressions, etc. as columns)
      const result = await client.query<{
        date: string;
        spend: number;
        impressions: number;
        clicks: number;
        conversions: number;
        revenue: number;
      }>(
        `SELECT
           date::text,
           COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) as spend,
           COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0) as impressions,
           COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0) as clicks,
           COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0) as conversions,
           COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0) as revenue
         FROM normalized_metrics_unified
         WHERE org_id = $1
           AND date >= CURRENT_DATE - INTERVAL '60 days'
         GROUP BY date
         ORDER BY date ASC`,
        [orgId]
      );
      return result.rows;
    });

    if (dbRows.length === 0) {
      return res.status(200).json({
        success: false,
        error: "No data found. Please connect data sources and sync.",
      });
    }

    const data: RawCSVRow[] = dbRows.map(row => ({
      Date: row.date,
      Spend: row.spend,
      Impressions: row.impressions,
      Clicks: row.clicks,
      Conversions: row.conversions,
      Revenue: row.revenue,
    }));

    const reportOutput = await runReportGeneration(
      data,
      client_name,
      undefined, // No analyst notes
      enable_forecasting,
      industry,
      "pro", // Use pro mode for full details
      orgId,
      userId,
      logger
    );

    res.status(200).json({
      success: true,
      report: reportOutput.report,
      rawData: data,
      message: "Report generated from database.",
    });
  } catch (error) {
    logger.error(
      "Error fetching dashboard data:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ success: false, error: message });
  }
};

export default handler;
