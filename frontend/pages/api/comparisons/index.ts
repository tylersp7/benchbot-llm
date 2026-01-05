/**
 * Multi-Client Comparisons API
 *
 * GET: Fetch comparison configs and data
 * POST: Create new comparison config
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";

interface ComparisonConfig {
  id: string;
  name: string;
  description: string | null;
  account_ids: number[];
  metrics: string[];
  date_range_preset: string;
  chart_type: string;
  normalize_data: boolean;
  is_default: boolean;
  created_at: string;
}

interface AccountMetrics {
  account_id: number;
  account_name: string;
  platform: string;
  metrics: Record<string, number>;
  trend: Record<string, number>; // Week-over-week change
}

interface ComparisonData {
  config: ComparisonConfig | null;
  accounts: AccountMetrics[];
  dateRange: { start: string; end: string };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const auth = await requireAuthOrg(req);
    const { orgId, userId } = auth;

    if (req.method === "GET") {
      const { configId, includeData } = req.query;

      if (configId) {
        // Fetch specific config with data
        const config = await withPgClient(async client => {
          const result = await client.query<ComparisonConfig>(
            `SELECT id, name, description, account_ids, metrics,
                    date_range_preset, chart_type, normalize_data, is_default, created_at
             FROM comparison_configs
             WHERE id = $1 AND org_id = $2`,
            [configId, orgId]
          );
          return result.rows[0] || null;
        });

        if (!config) {
          return res.status(404).json({ error: "Comparison config not found" });
        }

        if (includeData === "true") {
          const data = await fetchComparisonData(orgId, config);
          return res.status(200).json({ ok: true, ...data });
        }

        return res.status(200).json({ ok: true, config });
      }

      // List all configs
      const configs = await withPgClient(async client => {
        const result = await client.query<ComparisonConfig>(
          `SELECT id, name, description, account_ids, metrics,
                  date_range_preset, chart_type, normalize_data, is_default, created_at
           FROM comparison_configs
           WHERE org_id = $1
           ORDER BY is_default DESC, created_at DESC`,
          [orgId]
        );
        return result.rows;
      });

      // Also fetch available accounts for comparison
      const accounts = await withPgClient(async client => {
        const result = await client.query(
          `SELECT id, platform, external_account_id, account_name
           FROM dim_accounts
           WHERE org_id = $1
           ORDER BY platform, account_name`,
          [orgId]
        );
        return result.rows;
      });

      return res.status(200).json({ ok: true, configs, accounts });
    }

    if (req.method === "POST") {
      const {
        name,
        description,
        account_ids,
        metrics = ["spend", "leads", "cost_per_lead", "roas"],
        date_range_preset = "7d",
        chart_type = "bar",
        normalize_data = false,
        is_default = false,
      } = req.body;

      // Validation
      if (!name?.trim()) {
        return res.status(400).json({ error: "Name is required" });
      }

      if (!Array.isArray(account_ids) || account_ids.length < 2) {
        return res
          .status(400)
          .json({ error: "At least 2 accounts are required for comparison" });
      }

      if (account_ids.length > 10) {
        return res
          .status(400)
          .json({ error: "Maximum 10 accounts per comparison" });
      }

      // Verify accounts belong to this org
      const validAccounts = await withPgClient(async client => {
        const result = await client.query(
          `SELECT id FROM dim_accounts
           WHERE org_id = $1 AND id = ANY($2::bigint[])`,
          [orgId, account_ids]
        );
        return result.rows.map(r => r.id);
      });

      if (validAccounts.length !== account_ids.length) {
        return res.status(400).json({ error: "Some account IDs are invalid" });
      }

      // If setting as default, unset existing default
      if (is_default) {
        await withPgClient(async client => {
          await client.query(
            `UPDATE comparison_configs SET is_default = false WHERE org_id = $1`,
            [orgId]
          );
        });
      }

      // Create config
      const newConfig = await withPgClient(async client => {
        const result = await client.query<ComparisonConfig>(
          `INSERT INTO comparison_configs
           (org_id, name, description, account_ids, metrics, date_range_preset, chart_type, normalize_data, is_default, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id, name, description, account_ids, metrics, date_range_preset, chart_type, normalize_data, is_default, created_at`,
          [
            orgId,
            name.trim(),
            description || null,
            account_ids,
            metrics,
            date_range_preset,
            chart_type,
            normalize_data,
            is_default,
            userId,
          ]
        );
        return result.rows[0];
      });

      return res.status(201).json({ ok: true, config: newConfig });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("[comparisons] failed", error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}

/**
 * Fetch comparison data for accounts in config
 */
async function fetchComparisonData(
  orgId: string,
  config: ComparisonConfig
): Promise<ComparisonData> {
  // Calculate date range
  const endDate = new Date();
  let startDate = new Date();

  switch (config.date_range_preset) {
    case "7d":
      startDate.setDate(endDate.getDate() - 7);
      break;
    case "30d":
      startDate.setDate(endDate.getDate() - 30);
      break;
    case "90d":
      startDate.setDate(endDate.getDate() - 90);
      break;
    case "mtd":
      startDate = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
      break;
    case "ytd":
      startDate = new Date(endDate.getFullYear(), 0, 1);
      break;
    default:
      startDate.setDate(endDate.getDate() - 7);
  }

  const prevEndDate = new Date(startDate);
  prevEndDate.setDate(prevEndDate.getDate() - 1);
  const prevStartDate = new Date(prevEndDate);
  prevStartDate.setDate(
    prevStartDate.getDate() -
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  const accounts = await withPgClient(async client => {
    const results: AccountMetrics[] = [];

    for (const accountId of config.account_ids) {
      // Get account info
      const accountInfo = await client.query(
        `SELECT id, account_name, platform FROM dim_accounts WHERE id = $1 AND org_id = $2`,
        [accountId, orgId]
      );

      if (accountInfo.rows.length === 0) continue;

      const account = accountInfo.rows[0];

      // Get current period metrics via campaigns
      const currentMetrics = await client.query(
        `SELECT
           COALESCE(SUM(f.spend), 0) as spend,
           COALESCE(SUM(f.leads), 0) as leads,
           CASE WHEN COALESCE(SUM(f.leads), 0) > 0
                THEN COALESCE(SUM(f.spend), 0) / SUM(f.leads)
                ELSE 0 END as cost_per_lead,
           CASE WHEN COALESCE(SUM(f.spend), 0) > 0
                THEN COALESCE(SUM(f.revenue), 0) / SUM(f.spend)
                ELSE 0 END as roas,
           COALESCE(SUM(f.clicks), 0) as clicks,
           COALESCE(SUM(f.impressions), 0) as impressions,
           COALESCE(SUM(f.revenue), 0) as revenue
         FROM fact_daily_metrics f
         JOIN dim_campaigns c ON f.campaign_id = c.id
         WHERE c.account_id = $1
           AND f.org_id = $2
           AND f.day >= $3
           AND f.day <= $4`,
        [
          accountId,
          orgId,
          startDate.toISOString().split("T")[0],
          endDate.toISOString().split("T")[0],
        ]
      );

      // Get previous period metrics for trend
      const prevMetrics = await client.query(
        `SELECT
           COALESCE(SUM(f.spend), 0) as spend,
           COALESCE(SUM(f.leads), 0) as leads
         FROM fact_daily_metrics f
         JOIN dim_campaigns c ON f.campaign_id = c.id
         WHERE c.account_id = $1
           AND f.org_id = $2
           AND f.day >= $3
           AND f.day <= $4`,
        [
          accountId,
          orgId,
          prevStartDate.toISOString().split("T")[0],
          prevEndDate.toISOString().split("T")[0],
        ]
      );

      const curr = currentMetrics.rows[0] || {};
      const prev = prevMetrics.rows[0] || {};

      const calcTrend = (current: number, previous: number): number => {
        if (previous === 0) return 0;
        return ((current - previous) / previous) * 100;
      };

      results.push({
        account_id: account.id,
        account_name: account.account_name || `Account ${account.id}`,
        platform: account.platform,
        metrics: {
          spend: parseFloat(curr.spend) || 0,
          leads: parseInt(curr.leads) || 0,
          cost_per_lead: parseFloat(curr.cost_per_lead) || 0,
          roas: parseFloat(curr.roas) || 0,
          clicks: parseInt(curr.clicks) || 0,
          impressions: parseInt(curr.impressions) || 0,
          revenue: parseFloat(curr.revenue) || 0,
        },
        trend: {
          spend: calcTrend(parseFloat(curr.spend), parseFloat(prev.spend)),
          leads: calcTrend(parseInt(curr.leads), parseInt(prev.leads)),
        },
      });
    }

    return results;
  });

  return {
    config,
    accounts,
    dateRange: {
      start: startDate.toISOString().split("T")[0],
      end: endDate.toISOString().split("T")[0],
    },
  };
}
