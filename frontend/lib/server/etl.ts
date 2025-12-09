import type { PoolClient } from "pg";
import { withPgClient } from "./db";

type Severity = "info" | "warn" | "block";

export type UnifiedFact = {
  orgId: string;
  date: string; // ISO date (YYYY-MM-DD)
  source: string;
  accountId?: number | null;
  campaignId?: number | null;
  uploadId?: string | null;
  spend?: number | null;
  impressions?: number | null;
  clicks?: number | null;
  leads?: number | null;
  conversions?: number | null;
  revenue?: number | null;
};

export type DataQualityIssue = {
  severity: Severity;
  reason: string;
  metric?: string;
  hint?: string;
};

export type CsvMapping = Record<string, keyof Omit<UnifiedFact, "orgId" | "date" | "source">>;

const normalizeDate = (value: string | Date): string => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date value: ${value}`);
  }
  return parsed.toISOString().slice(0, 10);
};

export const computeDataQualityIssues = (rows: UnifiedFact[]): DataQualityIssue[] => {
  if (!rows.length) {
    return [{ severity: "block", reason: "No data rows provided" }];
  }

  const issues: DataQualityIssue[] = [];
  const uniqueDays = new Set(rows.map(r => r.date));
  const missingDate = rows.some(r => !r.date);
  const missingSpend = rows.some(r => r.spend === null || r.spend === undefined);
  const zeroConversions = rows.every(r => (r.conversions ?? 0) === 0);

  if (missingDate) {
    issues.push({
      severity: "block",
      reason: "Missing date on one or more rows",
      hint: "Ensure each row includes a valid date field",
    });
  }

  if (uniqueDays.size < 5) {
    issues.push({
      severity: "warn",
      reason: "Data window is shorter than 5 days",
      hint: "Forecast and recommendations may be low confidence",
    });
  }

  if (missingSpend) {
    issues.push({
      severity: "warn",
      reason: "Spend/cost missing on some rows",
      metric: "spend",
      hint: "Add cost or spend to improve efficiency metrics",
    });
  }

  if (zeroConversions) {
    issues.push({
      severity: "warn",
      reason: "No conversions present in dataset",
      metric: "conversions",
      hint: "Check attribution or upload a longer window for CVR/CPA",
    });
  }

  return issues;
};

export const transformGoogleAds = (
  orgId: string,
  rows: Array<Record<string, unknown>>
): UnifiedFact[] =>
  rows.map(row => ({
    orgId,
    date: normalizeDate(String(row.date ?? row.Day ?? row.day)),
    source: "google_ads",
    accountId: (row.account_id as number | undefined) ?? null,
    campaignId: (row.campaign_id as number | undefined) ?? null,
    spend: row.cost_micros
      ? Number(row.cost_micros) / 1_000_000
      : (row.spend as number | undefined) ?? null,
    impressions: (row.impressions as number | undefined) ?? null,
    clicks: (row.clicks as number | undefined) ?? null,
    conversions: (row.conversions as number | undefined) ?? null,
    revenue: (row.revenue as number | undefined) ?? null,
  }));

export const transformGA4 = (
  orgId: string,
  rows: Array<Record<string, unknown>>
): UnifiedFact[] =>
  rows.map(row => ({
    orgId,
    date: normalizeDate(String(row.date ?? row.Day ?? row.day)),
    source: "ga4",
    accountId: (row.property_id as number | undefined) ?? null,
    campaignId: (row.campaign_id as number | undefined) ?? null,
    spend: (row.cost as number | undefined) ?? null,
    impressions: (row.impressions as number | undefined) ?? null,
    clicks: (row.clicks as number | undefined) ?? null,
    leads: (row.leads as number | undefined) ?? null,
    conversions: (row.conversions as number | undefined) ?? null,
    revenue: (row.revenue as number | undefined) ?? null,
  }));

export const transformMetaAds = (
  orgId: string,
  rows: Array<Record<string, unknown>>
): UnifiedFact[] =>
  rows.map(row => ({
    orgId,
    date: normalizeDate(String(row.date ?? row.reporting_date ?? row.day)),
    source: "meta_ads",
    accountId: (row.account_id as number | undefined) ?? null,
    campaignId: (row.campaign_id as number | undefined) ?? null,
    spend: (row.spend as number | undefined) ?? null,
    impressions: (row.impressions as number | undefined) ?? null,
    clicks: (row.clicks as number | undefined) ?? null,
    leads: (row.leads as number | undefined) ?? null,
    conversions: (row.conversions as number | undefined) ?? null,
    revenue: (row.purchase_value as number | undefined) ?? null,
  }));

export const transformTikTokAds = (
  orgId: string,
  rows: Array<Record<string, unknown>>
): UnifiedFact[] =>
  rows.map(row => ({
    orgId,
    date: normalizeDate(String(row.date ?? row.stat_time_day ?? row.day)),
    source: "tiktok_ads",
    accountId: (row.account_id as number | undefined) ?? null,
    campaignId: (row.campaign_id as number | undefined) ?? null,
    spend: (row.spend as number | undefined) ?? null,
    impressions: (row.impressions as number | undefined) ?? null,
    clicks: (row.clicks as number | undefined) ?? null,
    conversions: (row.conversions as number | undefined) ?? null,
    revenue: (row.revenue as number | undefined) ?? null,
  }));

export const transformCsvGeneric = (
  orgId: string,
  source: string,
  mapping: CsvMapping,
  rows: Array<Record<string, unknown>>
): UnifiedFact[] =>
  rows.map(row => {
    const fact: UnifiedFact = {
      orgId,
      source,
      date: normalizeDate(String(row.date ?? row.Date ?? row.day)),
    };

    Object.entries(mapping).forEach(([csvKey, targetField]) => {
      const value = row[csvKey];
      if (value === undefined || value === null) return;
      (fact as Record<string, unknown>)[targetField] = typeof value === "string" ? Number(value) : value;
    });

    return fact;
  });


