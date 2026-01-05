// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
/**
 * Internal Signals Adapter
 *
 * STATUS: ACTIVE (Always Available)
 * This adapter is always active as it uses internal database data.
 * No external API calls required.
 *
 * PURPOSE:
 * Fetches signals from the organization's own historical campaign data
 * (facts_daily table) to provide internal demand and performance metrics
 * that complement external signals.
 *
 * METRICS PROVIDED:
 * - demand_index: Normalized spend trend indicating internal demand
 * - brand_interest: Lead momentum as a proxy for brand interest
 * - competitiveness: Auction pressure measured by CPC trends
 *
 * DATA SOURCE:
 * - facts_daily table: Daily campaign metrics (spend, clicks, leads, conversions)
 * - Aggregated to weekly periods for 12-week lookback
 *
 * NORMALIZATION:
 * - All metrics normalized to 0-1 scale based on historical max
 * - Change values (changeWk, changeYr) bounded to -1 to +1
 *
 * COST:
 * - FREE: Uses internal database, no external API calls
 *
 * DATABASE QUERIES:
 * - Requires facts_daily table with columns: org_id, day, spend, clicks, leads, conversions
 *
 * USED BY:
 * - buildContextPack.ts (always included for 'internal' source)
 *
 * @module lib/external/internal-proxy
 * @status active
 * @mode always
 * @cost free
 */

import { parseISO, subWeeks } from "date-fns";
import { withPgClient } from "@/lib/server/db";
import type { ExternalSignal } from "./types";

interface InternalSignalOptions {
  orgId: string;
  weekEnd: string;
}

type WeeklyPoint = {
  week: string;
  spend: number;
  clicks: number;
  leads: number;
  conversions: number;
};

const normalize = (current: number, max: number): number => {
  if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, current / max));
};

const computeChange = (current: number, prior: number, max: number): number => {
  if (
    !Number.isFinite(current) ||
    !Number.isFinite(prior) ||
    !Number.isFinite(max) ||
    max <= 0
  ) {
    return 0;
  }
  return Math.max(-1, Math.min(1, (current - prior) / max));
};

const toWeeklyKey = (date: Date): string => {
  const iso = date.toISOString();
  const [datePart] = iso.split("T");
  return datePart ?? iso;
};

const fetchWeeklySeries = async (
  orgId: string,
  weekEnd: string
): Promise<WeeklyPoint[]> => {
  const end = parseISO(weekEnd);
  const start = subWeeks(end, 12);

  const rows = await withPgClient(async client => {
    const result = await client.query<{
      week_start: Date;
      spend: string;
      clicks: string;
      leads: string;
      conversions: string;
    }>(
      `
        SELECT date_trunc('week', day) AS week_start,
               SUM(spend)::numeric AS spend,
               SUM(clicks)::numeric AS clicks,
               SUM(leads)::numeric AS leads,
               SUM(conversions)::numeric AS conversions
        FROM facts_daily
        WHERE org_id = $1
          AND day BETWEEN $2 AND $3
        GROUP BY week_start
        ORDER BY week_start ASC
      `,
      [orgId, start, end]
    );
    return result.rows;
  });

  return rows.map(row => ({
    week: toWeeklyKey(row.week_start),
    spend: Number(row.spend ?? 0),
    clicks: Number(row.clicks ?? 0),
    leads: Number(row.leads ?? 0),
    conversions: Number(row.conversions ?? 0),
  }));
};

export async function fetchInternalSignals(
  options: InternalSignalOptions
): Promise<ExternalSignal[]> {
  const { orgId, weekEnd } = options;
  const series = await fetchWeeklySeries(orgId, weekEnd);

  if (series.length === 0) {
    return [];
  }

  const latest = series[series.length - 1];
  if (!latest) {
    return [];
  }
  const previousCandidate =
    series.length >= 2 ? series[series.length - 2] : undefined;
  const previous = previousCandidate ?? latest;
  const yearAgoCandidate =
    series.length >= 5 ? series[series.length - 5] : undefined;
  const yearAgo = yearAgoCandidate ?? previous;

  const spendMax = Math.max(...series.map(point => point.spend), 1);
  const leadsMax = Math.max(...series.map(point => point.leads), 1);
  const cpcLatest = latest.clicks > 0 ? latest.spend / latest.clicks : 0;
  const cpcPrev =
    previous.clicks > 0 ? previous.spend / previous.clicks : cpcLatest;

  const demandSignal: ExternalSignal = {
    source: "internal",
    metric: "demand_index",
    label: "Internal Demand Index",
    value: normalize(latest.spend, spendMax),
    changeWk: computeChange(latest.spend, previous.spend, spendMax),
    changeYr: computeChange(latest.spend, yearAgo.spend, spendMax),
    raw: { latest, previous, yearAgo },
    ts: weekEnd,
    reliability: "medium",
  };

  const leadsSignal: ExternalSignal = {
    source: "internal",
    metric: "brand_interest",
    label: "Lead Momentum (internal)",
    value: normalize(latest.leads, leadsMax),
    changeWk: computeChange(latest.leads, previous.leads, leadsMax),
    changeYr: computeChange(latest.leads, yearAgo.leads, leadsMax),
    raw: { latest, previous, yearAgo },
    ts: weekEnd,
    reliability: "medium",
  };

  const competitivnessBaseline = Math.max(cpcLatest, cpcPrev, 1);
  const competitiveness: ExternalSignal = {
    source: "internal",
    metric: "competitiveness",
    label: "Auction Pressure (internal)",
    value: normalize(cpcLatest, competitivnessBaseline),
    changeWk: computeChange(cpcLatest, cpcPrev, competitivnessBaseline),
    changeYr: 0,
    raw: { cpcLatest, cpcPrev },
    ts: weekEnd,
    reliability: "medium",
  };

  return [demandSignal, leadsSignal, competitiveness];
}
