import type {
  RawCSVRow,
  RawCSVCell,
  DailyAggregatedRow,
  PreprocessDiagnostics,
} from "./types";
import { safeRatio } from "./constants";

export const DAILY_NUMERIC_KEYS: Array<keyof DailyAggregatedRow> = [
  "Spend",
  "Impressions",
  "Clicks",
  "Leads",
  "Conversions",
  "Revenue",
];

export function toClientSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "client"
  );
}

export function toNumber(value: RawCSVCell): number {
  if (value === undefined) {
    return 0;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function aggregateDailyTotals(rows: RawCSVRow[]): DailyAggregatedRow[] {
  const dayMap = new Map<string, DailyAggregatedRow>();

  rows.forEach(row => {
    const dateValue = row.Date ? String(row.Date) : null;
    if (!dateValue) return;
    const dateObj = new Date(dateValue);
    if (Number.isNaN(dateObj.getTime())) return;
    const dateKey = dateObj.toISOString().split("T")[0];

    if (!dayMap.has(dateKey)) {
      dayMap.set(dateKey, {
        Date: dateKey,
        Spend: 0,
        Impressions: 0,
        Clicks: 0,
        Leads: 0,
        Conversions: 0,
        Revenue: 0,
        CTR: 0,
        CVR: 0,
        CPL: 0,
        CPA: 0,
        CPC: 0,
        CPM: 0,
        ROAS: 0,
      });
    }

    const entry = dayMap.get(dateKey)!;
    entry.Spend += toNumber(row.Spend);
    entry.Impressions += toNumber(row.Impressions);
    entry.Clicks += toNumber(row.Clicks);
    entry.Leads += toNumber(row.Leads);
    entry.Conversions += toNumber(row.Conversions);
    // Use type assertion to access dynamic property and ensure correct type for toNumber
    const revenueVal = (row as any)["Revenue"];
    entry.Revenue += toNumber(revenueVal as RawCSVCell);
  });

  const aggregated = Array.from(dayMap.values()).sort(
    (a, b) => new Date(a.Date).getTime() - new Date(b.Date).getTime()
  );

  aggregated.forEach(entry => {
    entry.CTR = safeRatio(entry.Clicks, entry.Impressions);
    entry.CVR = safeRatio(entry.Conversions, entry.Clicks);
    entry.CPL = safeRatio(entry.Spend, entry.Leads);
    entry.CPA = safeRatio(entry.Spend, entry.Conversions);
    entry.CPC = safeRatio(entry.Spend, entry.Clicks);
    entry.CPM =
      entry.Impressions > 0
        ? safeRatio(entry.Spend, entry.Impressions / 1000)
        : 0;
    entry.ROAS = safeRatio(entry.Revenue, entry.Spend);
  });

  return aggregated;
}

export function percentile(values: number[], percentileRank: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * percentileRank;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

export function preprocessDailyData(daily: DailyAggregatedRow[]): {
  processedDaily: DailyAggregatedRow[];
  diagnostics: PreprocessDiagnostics;
} {
  const processedDaily = daily.map(row => ({ ...row }));
  const winsorBounds: Record<string, { lower: number; upper: number }> = {};
  const anomalyDates: Record<string, string[]> = {};

  DAILY_NUMERIC_KEYS.forEach(metric => {
    const values = processedDaily
      .map(row => row[metric] as number)
      .filter(value => Number.isFinite(value));

    if (values.length < 5) {
      return;
    }

    const lowerBound = percentile(values, 0.02);
    const upperBound = percentile(values, 0.98);
    winsorBounds[metric] = { lower: lowerBound, upper: upperBound };

    const q1 = percentile(values, 0.25);
    const q3 = percentile(values, 0.75);
    const iqr = Math.max(q3 - q1, 1);
    const anomalyLower = q1 - 1.5 * iqr;
    const anomalyUpper = q3 + 1.5 * iqr;

    anomalyDates[metric] = [];

    processedDaily.forEach(day => {
      const original = day[metric] as number;
      if (original < anomalyLower || original > anomalyUpper) {
        anomalyDates[metric].push(day.Date);
      }
      if (original < lowerBound) {
        // Explicitly cast to prevent 'never' type assignment issue
        (day as any)[metric] = lowerBound;
      } else if (original > upperBound) {
        (day as any)[metric] = upperBound;
      }
    });
  });

  processedDaily.forEach(day => {
    day.CTR = safeRatio(day.Clicks, day.Impressions);
    day.CVR = safeRatio(day.Conversions, day.Clicks);
    day.CPL = safeRatio(day.Spend, day.Leads);
    day.CPA = safeRatio(day.Spend, day.Conversions);
    day.CPC = safeRatio(day.Spend, day.Clicks);
    day.CPM =
      day.Impressions > 0 ? safeRatio(day.Spend, day.Impressions / 1000) : 0;
  });

  return {
    processedDaily,
    diagnostics: { winsorBounds, anomalyDates },
  };
}

export function calculateLookbackDays(daily: DailyAggregatedRow[]): number {
  if (daily.length === 0) return 0;
  const first = new Date(`${daily[0].Date}T00:00:00Z`);
  const last = new Date(`${daily[daily.length - 1].Date}T00:00:00Z`);
  const diffMs = last.getTime() - first.getTime();
  if (diffMs < 0) return 0;
  return Math.floor(diffMs / (24 * 60 * 60 * 1000)) + 1;
}

export function countMissingDays(daily: DailyAggregatedRow[]): number {
  if (daily.length === 0) return 0;
  const seen = new Set(daily.map(row => row.Date));
  let missing = 0;
  const cursor = new Date(`${daily[0].Date}T00:00:00Z`);
  const end = new Date(`${daily[daily.length - 1].Date}T00:00:00Z`);

  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    if (!seen.has(key)) {
      missing += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return missing;
}
