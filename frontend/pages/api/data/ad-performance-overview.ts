import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";
import {
  runReportGeneration,
  RawCSVRow,
  GenerateReportResponse,
  MetricDelta,
} from "@/lib/server/reporting";

const logger = createLogger("ad-performance-api");

interface AdPerformanceData {
  totalSpend: string;
  totalClicks: string;
  totalConversions: string;
  cpc: string;
  cpa: string;
  ctr: string;
  conversionRate: string;
  spendChange: { value: string; trend: "up" | "down" | "flat" };
  conversionsChange: { value: string; trend: "up" | "down" | "flat" };
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId, userId } = await authenticateApiRequest(req);

    const dbRows = await withPgClient(async client => {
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

    if (data.length === 0) {
      // Return zeroed data if no data exists
      return res.status(200).json({
        ok: true,
        data: {
          totalSpend: "$0",
          totalClicks: "0",
          totalConversions: "0",
          cpc: "$0.00",
          cpa: "$0.00",
          ctr: "0.0%",
          conversionRate: "0.0%",
          spendChange: { value: "0%", trend: "flat" },
          conversionsChange: { value: "0%", trend: "flat" },
        },
      });
    }

    const reportOutput: GenerateReportResponse = await runReportGeneration(
      data,
      "Pro Dashboard Client",
      undefined,
      false, // Disable expensive forecasting for this quick widget view
      "general",
      "pro",
      orgId,
      userId,
      logger
    );

    const metrics: MetricDelta[] = reportOutput.report.high_level;
    const getMetric = (label: string) => metrics.find(m => m.label === label);

    const spend = getMetric("Spend");
    const clicks = getMetric("Clicks");
    const conversions = getMetric("Conversions");
    const cpc = getMetric("CPC");
    const cpa = getMetric("CPA");
    const ctr = getMetric("CTR");
    const cvr = getMetric("CVR");

    const formatCurrency = (val: number | undefined) =>
      val !== undefined
        ? `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : "$0.00";

    const formatNumber = (val: number | undefined) =>
      val !== undefined ? val.toLocaleString() : "0";

    const formatPercent = (val: number | undefined) =>
      val !== undefined ? `${(val * 100).toFixed(2)}%` : "0.0%";

    const getTrend = (
      change: number | undefined | null
    ): "up" | "down" | "flat" => {
      if (change === undefined || change === null) return "flat";
      if (change > 0) return "up";
      if (change < 0) return "down";
      return "flat";
    };

    const formatChange = (change: number | undefined | null) => {
      if (change === undefined || change === null) return "0%";
      return `${change > 0 ? "+" : ""}${change.toFixed(1)}%`;
    };

    const responseData: AdPerformanceData = {
      totalSpend: formatCurrency(spend?.current),
      totalClicks: formatNumber(clicks?.current),
      totalConversions: formatNumber(conversions?.current),
      cpc: formatCurrency(cpc?.current),
      cpa: formatCurrency(cpa?.current),
      ctr: formatPercent(ctr?.current),
      conversionRate: formatPercent(cvr?.current),
      spendChange: {
        value: formatChange(spend?.pct_change),
        trend: getTrend(spend?.pct_change),
      },
      conversionsChange: {
        value: formatChange(conversions?.pct_change),
        trend: getTrend(conversions?.pct_change),
      },
    };

    res.status(200).json({ ok: true, data: responseData });
  } catch (error) {
    logger.error(
      "Error fetching ad performance overview data:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
