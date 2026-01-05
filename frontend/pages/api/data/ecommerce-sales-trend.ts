/**
 * E-commerce Sales Trend API
 *
 * GET /api/data/ecommerce-sales-trend
 *
 * Returns revenue and order trends from normalized_metrics_unified.
 * Uses conversions as a proxy for orders when ecommerce-specific data isn't available.
 */
import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger("ecommerce-sales-trend-api");

interface SalesTrendDataPoint {
  date: string;
  revenue: number;
  orders: number;
}

interface EcommerceSalesTrendData {
  totalRevenue: string;
  totalOrders: string;
  avgOrderValue: string;
  revenueTrend: SalesTrendDataPoint[];
  revenueChange: { value: string; trend: "up" | "down" | "flat" };
  ordersChange: { value: string; trend: "up" | "down" | "flat" };
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Query last 30 days of revenue and conversions (as order proxy)
    // Group by week for trend visualization
    const trendData = await withPgClient(async client => {
      const result = await client.query<{
        week_start: string;
        revenue: string;
        orders: string;
      }>(
        `SELECT
           DATE_TRUNC('week', day)::date AS week_start,
           COALESCE(SUM(revenue), 0) AS revenue,
           COALESCE(SUM(conversions), 0) AS orders
         FROM normalized_metrics_unified
         WHERE org_id = $1
           AND day >= CURRENT_DATE - INTERVAL '30 days'
         GROUP BY DATE_TRUNC('week', day)
         ORDER BY week_start ASC`,
        [orgId]
      );
      return result.rows;
    });

    // Query totals for current period (last 30 days)
    const totalsResult = await withPgClient(async client => {
      const result = await client.query<{
        total_revenue: string;
        total_orders: string;
      }>(
        `SELECT
           COALESCE(SUM(revenue), 0) AS total_revenue,
           COALESCE(SUM(conversions), 0) AS total_orders
         FROM normalized_metrics_unified
         WHERE org_id = $1
           AND day >= CURRENT_DATE - INTERVAL '30 days'`,
        [orgId]
      );
      return result.rows[0];
    });

    // Query previous period for comparison (30-60 days ago)
    const previousResult = await withPgClient(async client => {
      const result = await client.query<{
        total_revenue: string;
        total_orders: string;
      }>(
        `SELECT
           COALESCE(SUM(revenue), 0) AS total_revenue,
           COALESCE(SUM(conversions), 0) AS total_orders
         FROM normalized_metrics_unified
         WHERE org_id = $1
           AND day >= CURRENT_DATE - INTERVAL '60 days'
           AND day < CURRENT_DATE - INTERVAL '30 days'`,
        [orgId]
      );
      return result.rows[0];
    });

    const totalRevenue = Number(totalsResult?.total_revenue) || 0;
    const totalOrders = Number(totalsResult?.total_orders) || 0;
    const prevRevenue = Number(previousResult?.total_revenue) || 0;
    const prevOrders = Number(previousResult?.total_orders) || 0;

    // Calculate period-over-period changes
    const revenueChange =
      prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0;
    const ordersChange =
      prevOrders > 0 ? ((totalOrders - prevOrders) / prevOrders) * 100 : 0;

    const getTrend = (change: number): "up" | "down" | "flat" => {
      if (change > 1) return "up";
      if (change < -1) return "down";
      return "flat";
    };

    const formatChange = (change: number): string => {
      const sign = change > 0 ? "+" : "";
      return `${sign}${change.toFixed(1)}%`;
    };

    const formatCurrency = (value: number): string => {
      return `$${value.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })}`;
    };

    // Calculate average order value
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    // Transform trend data for chart
    const revenueTrend: SalesTrendDataPoint[] = trendData.map(row => ({
      date: row.week_start,
      revenue: Number(row.revenue) || 0,
      orders: Number(row.orders) || 0,
    }));

    const responseData: EcommerceSalesTrendData = {
      totalRevenue: formatCurrency(totalRevenue),
      totalOrders: totalOrders.toLocaleString(),
      avgOrderValue: `$${avgOrderValue.toFixed(2)}`,
      revenueTrend,
      revenueChange: {
        value: formatChange(revenueChange),
        trend: getTrend(revenueChange),
      },
      ordersChange: {
        value: formatChange(ordersChange),
        trend: getTrend(ordersChange),
      },
    };

    logger.info("Ecommerce sales trend returned", {
      context: {
        orgId,
        totalRevenue,
        totalOrders,
        trendPoints: revenueTrend.length,
      },
    });

    res.status(200).json({ ok: true, data: responseData });
  } catch (error) {
    logger.error(
      "Error fetching e-commerce sales trend data:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
