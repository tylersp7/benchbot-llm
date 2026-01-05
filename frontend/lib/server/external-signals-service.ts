/**
 * External Signals Service for Simplified Dashboard
 * Fetches and stores public data signals (FRED, seasonality, Google Trends)
 * for use in forecasting and recommendations.
 */
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

export type SignalType =
  | "google_trends"
  | "bls"
  | "census"
  | "fred"
  | "seasonality";

export interface ExternalSignal {
  signalType: SignalType;
  category?: string;
  region?: string;
  signalDate: string; // ISO date
  signalValue: number;
  metadata?: Record<string, unknown>;
}

export interface StoredExternalSignal extends ExternalSignal {
  id: string;
  orgId: string;
  fetchedAt: Date;
}

/**
 * Save external signals to the database
 */
export async function saveExternalSignals(
  orgId: string,
  signals: ExternalSignal[]
): Promise<void> {
  if (signals.length === 0) return;

  await withPgClient(async client => {
    for (const signal of signals) {
      await client.query(
        `INSERT INTO external_signals (
          org_id, signal_type, category, region, signal_date,
          signal_value, signal_metadata_json, fetched_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, now())
        ON CONFLICT (org_id, signal_type, category, region, signal_date)
        DO UPDATE SET
          signal_value = EXCLUDED.signal_value,
          signal_metadata_json = EXCLUDED.signal_metadata_json,
          fetched_at = now()`,
        [
          orgId,
          signal.signalType,
          signal.category ?? null,
          signal.region ?? "US",
          signal.signalDate,
          signal.signalValue,
          JSON.stringify(signal.metadata ?? {}),
        ]
      );
    }
  });
}

/**
 * Load external signals for an organization and date range
 */
export async function loadExternalSignals(
  orgId: string,
  options: {
    signalTypes?: SignalType[];
    startDate?: string;
    endDate?: string;
    category?: string;
    limit?: number;
  } = {}
): Promise<StoredExternalSignal[]> {
  return withPgClient(async client => {
    const params: unknown[] = [orgId];
    let whereClause = "org_id = $1";
    let paramIndex = 2;

    if (options.signalTypes?.length) {
      whereClause += ` AND signal_type = ANY($${paramIndex}::text[])`;
      params.push(options.signalTypes);
      paramIndex++;
    }

    if (options.startDate) {
      whereClause += ` AND signal_date >= $${paramIndex}::date`;
      params.push(options.startDate);
      paramIndex++;
    }

    if (options.endDate) {
      whereClause += ` AND signal_date <= $${paramIndex}::date`;
      params.push(options.endDate);
      paramIndex++;
    }

    if (options.category) {
      whereClause += ` AND category = $${paramIndex}`;
      params.push(options.category);
      paramIndex++;
    }

    const result = await client.query<{
      id: string;
      org_id: string;
      signal_type: SignalType;
      category: string | null;
      region: string | null;
      signal_date: Date;
      signal_value: string;
      signal_metadata_json: Record<string, unknown>;
      fetched_at: Date;
    }>(
      `SELECT id, org_id, signal_type, category, region, signal_date,
              signal_value, signal_metadata_json, fetched_at
       FROM external_signals
       WHERE ${whereClause}
       ORDER BY signal_date DESC
       LIMIT $${paramIndex}`,
      [...params, options.limit ?? 100]
    );

    return result.rows.map(row => ({
      id: row.id,
      orgId: row.org_id,
      signalType: row.signal_type,
      category: row.category ?? undefined,
      region: row.region ?? undefined,
      signalDate: row.signal_date.toISOString().slice(0, 10),
      signalValue: Number(row.signal_value),
      metadata: row.signal_metadata_json,
      fetchedAt: row.fetched_at,
    }));
  });
}

/**
 * Load custom seasonal events from database for an org
 */
export async function loadOrgSeasonalEvents(orgId: string): Promise<
  {
    name: string;
    startDate: string;
    endDate: string;
    impactFactor: number;
    impact: string;
    category: string;
    recurring: boolean;
    enabled: boolean;
  }[]
> {
  return withPgClient(async client => {
    const result = await client.query<{
      name: string;
      start_date: string;
      end_date: string;
      impact_factor: string;
      impact: string;
      category: string;
      recurring: boolean;
      enabled: boolean;
    }>(
      `SELECT name, start_date, end_date, impact_factor, impact, category, recurring, enabled
       FROM org_seasonal_events
       WHERE org_id = $1 AND enabled = true`,
      [orgId]
    );
    return result.rows.map(row => ({
      name: row.name,
      startDate: row.start_date,
      endDate: row.end_date,
      impactFactor: parseFloat(row.impact_factor),
      impact: row.impact,
      category: row.category,
      recurring: row.recurring,
      enabled: row.enabled,
    }));
  });
}

/**
 * Check if a date falls within an event's date range
 */
function isDateInEventRange(
  date: string,
  startDate: string,
  endDate: string
): boolean {
  const d = new Date(date);
  const month = d.getMonth() + 1; // 1-indexed
  const day = d.getDate();
  const dateMMDD = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  // Handle year boundary (e.g., 12-28 to 01-03)
  if (startDate > endDate) {
    return dateMMDD >= startDate || dateMMDD <= endDate;
  }
  return dateMMDD >= startDate && dateMMDD <= endDate;
}

/**
 * Compute seasonality signals with org-specific custom events
 */
export async function computeSeasonalitySignalsWithCustom(
  date: string,
  orgId: string,
  region = "US"
): Promise<ExternalSignal[]> {
  const signals: ExternalSignal[] = [];

  try {
    const customEvents = await loadOrgSeasonalEvents(orgId);

    for (const event of customEvents) {
      if (isDateInEventRange(date, event.startDate, event.endDate)) {
        signals.push({
          signalType: "seasonality",
          category: event.category,
          region,
          signalDate: date,
          signalValue: event.impactFactor,
          metadata: { event: event.name, impact: event.impact },
        });
      }
    }

    // If no custom events configured, fall back to defaults
    if (customEvents.length === 0) {
      return computeSeasonalitySignals(date, region);
    }
  } catch {
    // Fall back to default if database query fails
    return computeSeasonalitySignals(date, region);
  }

  return signals;
}

/**
 * Fetch seasonality signals based on date (default US holidays)
 */
export function computeSeasonalitySignals(
  date: string,
  region = "US"
): ExternalSignal[] {
  const signals: ExternalSignal[] = [];
  const d = new Date(date);
  const month = d.getMonth(); // 0-indexed
  const dayOfMonth = d.getDate();
  const dayOfWeek = d.getDay();

  // Holiday seasonality (US)
  if (region === "US") {
    // Thanksgiving (4th Thursday in November)
    if (
      month === 10 &&
      dayOfWeek === 4 &&
      dayOfMonth >= 22 &&
      dayOfMonth <= 28
    ) {
      signals.push({
        signalType: "seasonality",
        category: "holiday",
        region,
        signalDate: date,
        signalValue: 1.3, // 30% lift expected
        metadata: { event: "Thanksgiving", impact: "high" },
      });
    }

    // Black Friday / Cyber Monday week
    if (month === 10 && dayOfMonth >= 23 && dayOfMonth <= 30) {
      signals.push({
        signalType: "seasonality",
        category: "retail_peak",
        region,
        signalDate: date,
        signalValue: 1.5, // 50% lift expected
        metadata: { event: "Black Friday / Cyber Monday", impact: "very_high" },
      });
    }

    // Christmas week
    if (month === 11 && dayOfMonth >= 18 && dayOfMonth <= 26) {
      signals.push({
        signalType: "seasonality",
        category: "holiday",
        region,
        signalDate: date,
        signalValue: 1.4, // 40% lift expected
        metadata: { event: "Christmas Week", impact: "high" },
      });
    }

    // New Year's
    if (
      (month === 11 && dayOfMonth >= 28) ||
      (month === 0 && dayOfMonth <= 3)
    ) {
      signals.push({
        signalType: "seasonality",
        category: "holiday",
        region,
        signalDate: date,
        signalValue: 0.8, // 20% drop expected
        metadata: { event: "New Year", impact: "moderate" },
      });
    }

    // Summer slowdown
    if (month >= 5 && month <= 7) {
      signals.push({
        signalType: "seasonality",
        category: "summer_slowdown",
        region,
        signalDate: date,
        signalValue: 0.9, // 10% drop typical
        metadata: { event: "Summer Period", impact: "low" },
      });
    }

    // Back to school
    if (month === 7 && dayOfMonth >= 15) {
      signals.push({
        signalType: "seasonality",
        category: "back_to_school",
        region,
        signalDate: date,
        signalValue: 1.15, // 15% lift
        metadata: { event: "Back to School", impact: "moderate" },
      });
    }
  }

  // Day of week patterns (applies globally)
  // Weekends typically have different traffic patterns
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    signals.push({
      signalType: "seasonality",
      category: "weekend",
      region,
      signalDate: date,
      signalValue: 0.85, // 15% lower B2B, varies by industry
      metadata: { dayType: "weekend" },
    });
  }

  // Month-end patterns (common for B2B)
  if (dayOfMonth >= 28) {
    signals.push({
      signalType: "seasonality",
      category: "month_end",
      region,
      signalDate: date,
      signalValue: 1.1, // 10% lift for B2B
      metadata: { pattern: "month_end_push" },
    });
  }

  return signals;
}

/**
 * Mock FRED economic indicators
 * In production, this would call the actual FRED API
 */
export async function fetchEconomicIndicators(
  date: string
): Promise<ExternalSignal[]> {
  const signals: ExternalSignal[] = [];
  const logger = createLogger();

  try {
    // Consumer Price Index (inflation proxy)
    // Mock data - in production, fetch from FRED API
    signals.push({
      signalType: "fred",
      category: "cpi",
      region: "US",
      signalDate: date,
      signalValue: 3.2, // Current CPI year-over-year change
      metadata: {
        seriesId: "CPIAUCSL",
        name: "Consumer Price Index",
        unit: "percent_change_yoy",
      },
    });

    // Consumer Sentiment Index
    signals.push({
      signalType: "fred",
      category: "consumer_sentiment",
      region: "US",
      signalDate: date,
      signalValue: 68.5, // Consumer sentiment score
      metadata: {
        seriesId: "UMCSENT",
        name: "Consumer Sentiment",
        unit: "index",
      },
    });

    // Unemployment rate
    signals.push({
      signalType: "fred",
      category: "unemployment",
      region: "US",
      signalDate: date,
      signalValue: 4.1, // Unemployment rate
      metadata: {
        seriesId: "UNRATE",
        name: "Unemployment Rate",
        unit: "percent",
      },
    });
  } catch (error) {
    const err =
      error instanceof Error
        ? {
            name: error.name,
            message:
              error instanceof Error
                ? error.message
                : "An unexpected error occurred",
            stack: error.stack,
          }
        : undefined;
    logger.warn("Failed to fetch economic indicators", { error: err });
  }

  return signals;
}

/**
 * Fetch and store all external signals for an organization
 */
export async function refreshExternalSignals(
  orgId: string,
  options: {
    industry?: string;
    region?: string;
  } = {}
): Promise<{ signalsStored: number; types: SignalType[] }> {
  const today = new Date().toISOString().slice(0, 10);
  const region = options.region ?? "US";
  const allSignals: ExternalSignal[] = [];
  const types = new Set<SignalType>();

  // Fetch seasonality signals
  const seasonalitySignals = computeSeasonalitySignals(today, region);
  allSignals.push(...seasonalitySignals);
  if (seasonalitySignals.length > 0) types.add("seasonality");

  // Fetch economic indicators
  const economicSignals = await fetchEconomicIndicators(today);
  allSignals.push(...economicSignals);
  if (economicSignals.length > 0) types.add("fred");

  // Save all signals
  if (allSignals.length > 0) {
    await saveExternalSignals(orgId, allSignals);
  }

  return {
    signalsStored: allSignals.length,
    types: Array.from(types),
  };
}

/**
 * Get relevant signals for forecasting
 * Returns signals that can influence forecast predictions
 */
export async function getSignalsForForecasting(
  orgId: string,
  forecastDate: string
): Promise<{
  seasonalityFactor: number;
  economicContext: Record<string, number>;
  events: string[];
}> {
  const signals = await loadExternalSignals(orgId, {
    startDate: forecastDate,
    endDate: forecastDate,
    limit: 50,
  });

  // Calculate seasonality factor (multiplicative)
  const seasonalitySignals = signals.filter(
    s => s.signalType === "seasonality"
  );
  let seasonalityFactor = 1.0;
  for (const signal of seasonalitySignals) {
    seasonalityFactor *= signal.signalValue;
  }

  // Extract economic context
  const economicContext: Record<string, number> = {};
  const fredSignals = signals.filter(s => s.signalType === "fred");
  for (const signal of fredSignals) {
    if (signal.category) {
      economicContext[signal.category] = signal.signalValue;
    }
  }

  // Extract events
  const events: string[] = [];
  for (const signal of seasonalitySignals) {
    if (signal.metadata?.event && typeof signal.metadata.event === "string") {
      events.push(signal.metadata.event);
    }
  }

  return {
    seasonalityFactor,
    economicContext,
    events,
  };
}
