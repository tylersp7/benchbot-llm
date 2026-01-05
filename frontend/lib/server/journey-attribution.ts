/**
 * Customer Journey Attribution Engine
 *
 * Implements touch-based attribution models for customer journeys:
 * - First Touch: 100% credit to first touchpoint
 * - Last Touch: 100% credit to last touchpoint
 * - Linear: Equal credit across all touchpoints
 * - Time Decay: More credit to touchpoints closer to conversion
 * - Position-Based (U-Shaped): 40% first, 40% last, 20% split among middle
 *
 * @module lib/server/journey-attribution
 */

import { withPgClient } from "@/lib/server/db";

// ============================================================================
// Types
// ============================================================================

export type TouchAttributionModel =
  | "first_touch"
  | "last_touch"
  | "linear"
  | "time_decay"
  | "position_based"
  | "data_driven";

export interface Touchpoint {
  id: string;
  platform: string;
  campaignId?: string;
  campaignName?: string;
  adGroupId?: string;
  adGroupName?: string;
  touchpointType: "impression" | "click" | "view_through";
  occurredAt: Date;
  cost?: number;
}

export interface Journey {
  id: string;
  orgId: string;
  visitorId: string;
  customerId?: string;
  touchpoints: Touchpoint[];
  firstTouchAt: Date;
  conversionAt?: Date;
  conversionValue?: number;
  conversionType?: string;
}

export interface TouchAttribution {
  touchpointId: string;
  model: TouchAttributionModel;
  creditShare: number; // 0-1
  attributedValue?: number;
  positionInJourney: number;
  totalJourneyTouchpoints: number;
  daysToConversion?: number;
}

export interface JourneyAttributionResult {
  journeyId: string;
  model: TouchAttributionModel;
  touchpoints: TouchAttribution[];
  totalValue: number;
  platformBreakdown: Array<{
    platform: string;
    creditShare: number;
    attributedValue: number;
    touchpointCount: number;
  }>;
}

// ============================================================================
// Attribution Model Implementations
// ============================================================================

/**
 * First Touch Attribution: 100% credit to first touchpoint
 */
function calculateFirstTouch(touchpoints: Touchpoint[]): Map<string, number> {
  const credits = new Map<string, number>();

  if (touchpoints.length === 0) return credits;

  // Sort by time
  const sorted = [...touchpoints].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()
  );

  // First touchpoint gets 100%
  credits.set(sorted[0].id, 1);

  // Others get 0%
  for (let i = 1; i < sorted.length; i++) {
    credits.set(sorted[i].id, 0);
  }

  return credits;
}

/**
 * Last Touch Attribution: 100% credit to last touchpoint
 */
function calculateLastTouch(touchpoints: Touchpoint[]): Map<string, number> {
  const credits = new Map<string, number>();

  if (touchpoints.length === 0) return credits;

  // Sort by time
  const sorted = [...touchpoints].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()
  );

  // Others get 0%
  for (let i = 0; i < sorted.length - 1; i++) {
    credits.set(sorted[i].id, 0);
  }

  // Last touchpoint gets 100%
  credits.set(sorted[sorted.length - 1].id, 1);

  return credits;
}

/**
 * Linear Attribution: Equal credit across all touchpoints
 */
function calculateLinear(touchpoints: Touchpoint[]): Map<string, number> {
  const credits = new Map<string, number>();

  if (touchpoints.length === 0) return credits;

  const creditPerTouch = 1 / touchpoints.length;

  for (const tp of touchpoints) {
    credits.set(tp.id, creditPerTouch);
  }

  return credits;
}

/**
 * Time Decay Attribution: More credit to touchpoints closer to conversion
 *
 * Uses exponential decay with 7-day half-life:
 * credit = 2^(days_before_conversion / -7)
 *
 * Touchpoints further from conversion get less credit.
 */
function calculateTimeDecay(
  touchpoints: Touchpoint[],
  conversionAt: Date,
  halfLifeDays: number = 7
): Map<string, number> {
  const credits = new Map<string, number>();

  if (touchpoints.length === 0) return credits;

  // Calculate raw weights based on time decay
  const weights: Array<{ id: string; weight: number }> = [];

  for (const tp of touchpoints) {
    const daysBefore =
      (conversionAt.getTime() - tp.occurredAt.getTime()) /
      (1000 * 60 * 60 * 24);
    const weight = Math.pow(2, -daysBefore / halfLifeDays);
    weights.push({ id: tp.id, weight });
  }

  // Normalize weights to sum to 1
  const totalWeight = weights.reduce((sum, w) => sum + w.weight, 0);

  for (const { id, weight } of weights) {
    credits.set(id, totalWeight > 0 ? weight / totalWeight : 0);
  }

  return credits;
}

/**
 * Position-Based (U-Shaped) Attribution:
 * - 40% to first touchpoint
 * - 40% to last touchpoint
 * - 20% split equally among middle touchpoints
 */
function calculatePositionBased(
  touchpoints: Touchpoint[]
): Map<string, number> {
  const credits = new Map<string, number>();

  if (touchpoints.length === 0) return credits;

  // Sort by time
  const sorted = [...touchpoints].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()
  );

  if (sorted.length === 1) {
    // Single touchpoint gets 100%
    credits.set(sorted[0].id, 1);
  } else if (sorted.length === 2) {
    // Two touchpoints: 50/50
    credits.set(sorted[0].id, 0.5);
    credits.set(sorted[1].id, 0.5);
  } else {
    // First gets 40%
    credits.set(sorted[0].id, 0.4);

    // Last gets 40%
    credits.set(sorted[sorted.length - 1].id, 0.4);

    // Middle split 20%
    const middleCount = sorted.length - 2;
    const middleCredit = 0.2 / middleCount;

    for (let i = 1; i < sorted.length - 1; i++) {
      credits.set(sorted[i].id, middleCredit);
    }
  }

  return credits;
}

// ============================================================================
// Main Attribution Function
// ============================================================================

/**
 * Calculate attribution for a journey using specified model
 */
export function calculateJourneyAttribution(
  journey: Journey,
  model: TouchAttributionModel
): JourneyAttributionResult {
  const { touchpoints, conversionAt, conversionValue = 0 } = journey;

  if (touchpoints.length === 0) {
    return {
      journeyId: journey.id,
      model,
      touchpoints: [],
      totalValue: conversionValue,
      platformBreakdown: [],
    };
  }

  // Sort touchpoints by time
  const sorted = [...touchpoints].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()
  );

  // Calculate credits based on model
  let credits: Map<string, number>;

  switch (model) {
    case "first_touch":
      credits = calculateFirstTouch(sorted);
      break;
    case "last_touch":
      credits = calculateLastTouch(sorted);
      break;
    case "linear":
      credits = calculateLinear(sorted);
      break;
    case "time_decay":
      credits = calculateTimeDecay(sorted, conversionAt ?? new Date());
      break;
    case "position_based":
      credits = calculatePositionBased(sorted);
      break;
    case "data_driven":
      // Data-driven falls back to position-based for now
      // Future: Use ML model trained on conversion patterns
      credits = calculatePositionBased(sorted);
      break;
    default:
      credits = calculateLinear(sorted);
  }

  // Build attribution results
  const attributionResults: TouchAttribution[] = [];
  const platformCredits = new Map<
    string,
    { creditShare: number; attributedValue: number; touchpointCount: number }
  >();

  sorted.forEach((tp, index) => {
    const creditShare = credits.get(tp.id) ?? 0;
    const attributedValue = conversionValue * creditShare;

    // Calculate days to conversion
    let daysToConversion: number | undefined;
    if (conversionAt) {
      daysToConversion =
        (conversionAt.getTime() - tp.occurredAt.getTime()) /
        (1000 * 60 * 60 * 24);
    }

    attributionResults.push({
      touchpointId: tp.id,
      model,
      creditShare,
      attributedValue,
      positionInJourney: index + 1,
      totalJourneyTouchpoints: sorted.length,
      daysToConversion,
    });

    // Aggregate by platform
    const existing = platformCredits.get(tp.platform);
    if (existing) {
      existing.creditShare += creditShare;
      existing.attributedValue += attributedValue;
      existing.touchpointCount += 1;
    } else {
      platformCredits.set(tp.platform, {
        creditShare,
        attributedValue,
        touchpointCount: 1,
      });
    }
  });

  // Convert platform map to array
  const platformBreakdown = Array.from(platformCredits.entries()).map(
    ([platform, data]) => ({
      platform,
      ...data,
    })
  );

  return {
    journeyId: journey.id,
    model,
    touchpoints: attributionResults,
    totalValue: conversionValue,
    platformBreakdown,
  };
}

/**
 * Calculate attribution using all models for comparison
 */
export function calculateAllModels(
  journey: Journey
): JourneyAttributionResult[] {
  const models: TouchAttributionModel[] = [
    "first_touch",
    "last_touch",
    "linear",
    "time_decay",
    "position_based",
  ];

  return models.map(model => calculateJourneyAttribution(journey, model));
}

// ============================================================================
// Database Operations
// ============================================================================

/**
 * Load journey with touchpoints from database
 */
export async function loadJourney(journeyId: string): Promise<Journey | null> {
  return withPgClient(async client => {
    // Load journey
    const journeyResult = await client.query<{
      id: string;
      org_id: string;
      visitor_id: string;
      customer_id: string | null;
      first_touch_at: Date;
      conversion_at: Date | null;
      conversion_value: string | null;
      conversion_type: string | null;
    }>(
      `SELECT id, org_id, visitor_id, customer_id, first_touch_at,
              conversion_at, conversion_value, conversion_type
       FROM customer_journeys WHERE id = $1`,
      [journeyId]
    );

    if (journeyResult.rows.length === 0) {
      return null;
    }

    const row = journeyResult.rows[0];

    // Load touchpoints
    const touchpointsResult = await client.query<{
      id: string;
      platform: string;
      campaign_id: string | null;
      campaign_name: string | null;
      ad_group_id: string | null;
      ad_group_name: string | null;
      touchpoint_type: "impression" | "click" | "view_through";
      occurred_at: Date;
      cost: string | null;
    }>(
      `SELECT id, platform, campaign_id, campaign_name, ad_group_id, ad_group_name,
              touchpoint_type, occurred_at, cost
       FROM ad_touchpoints
       WHERE org_id = $1 AND visitor_id = $2
       ORDER BY occurred_at`,
      [row.org_id, row.visitor_id]
    );

    const touchpoints: Touchpoint[] = touchpointsResult.rows.map(tp => ({
      id: tp.id,
      platform: tp.platform,
      campaignId: tp.campaign_id ?? undefined,
      campaignName: tp.campaign_name ?? undefined,
      adGroupId: tp.ad_group_id ?? undefined,
      adGroupName: tp.ad_group_name ?? undefined,
      touchpointType: tp.touchpoint_type,
      occurredAt: tp.occurred_at,
      cost: tp.cost ? parseFloat(tp.cost) : undefined,
    }));

    return {
      id: row.id,
      orgId: row.org_id,
      visitorId: row.visitor_id,
      customerId: row.customer_id ?? undefined,
      touchpoints,
      firstTouchAt: row.first_touch_at,
      conversionAt: row.conversion_at ?? undefined,
      conversionValue: row.conversion_value
        ? parseFloat(row.conversion_value)
        : undefined,
      conversionType: row.conversion_type ?? undefined,
    };
  });
}

/**
 * Persist attribution results to database
 */
export async function persistAttribution(
  journeyId: string,
  attribution: JourneyAttributionResult
): Promise<void> {
  return withPgClient(async client => {
    // Delete existing attributions for this journey/model
    await client.query(
      `DELETE FROM touch_attribution WHERE journey_id = $1 AND model = $2`,
      [journeyId, attribution.model]
    );

    // Insert new attributions
    for (const ta of attribution.touchpoints) {
      await client.query(
        `INSERT INTO touch_attribution (
           journey_id, touchpoint_id, model, credit_share, attributed_value,
           position_in_journey, total_journey_touchpoints, days_to_conversion
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          journeyId,
          ta.touchpointId,
          ta.model,
          ta.creditShare,
          ta.attributedValue ?? 0,
          ta.positionInJourney,
          ta.totalJourneyTouchpoints,
          ta.daysToConversion ?? null,
        ]
      );
    }
  });
}

/**
 * Calculate and persist attribution for a journey
 */
export async function attributeJourney(
  journeyId: string,
  model: TouchAttributionModel
): Promise<JourneyAttributionResult | null> {
  const journey = await loadJourney(journeyId);

  if (!journey) {
    return null;
  }

  const attribution = calculateJourneyAttribution(journey, model);
  await persistAttribution(journeyId, attribution);

  return attribution;
}

/**
 * Get aggregated platform attribution for an org
 */
export async function getOrgPlatformAttribution(
  orgId: string,
  model: TouchAttributionModel,
  dateFrom: string,
  dateTo: string
): Promise<
  Array<{
    platform: string;
    totalCreditShare: number;
    totalAttributedValue: number;
    journeyCount: number;
    avgTouchpointsPerJourney: number;
  }>
> {
  return withPgClient(async client => {
    const result = await client.query<{
      platform: string;
      total_credit: string;
      total_value: string;
      journey_count: string;
      avg_touchpoints: string;
    }>(
      `SELECT
         t.platform,
         SUM(ta.credit_share) as total_credit,
         SUM(ta.attributed_value) as total_value,
         COUNT(DISTINCT ta.journey_id) as journey_count,
         AVG(ta.total_journey_touchpoints) as avg_touchpoints
       FROM touch_attribution ta
       JOIN ad_touchpoints t ON t.id = ta.touchpoint_id
       JOIN customer_journeys cj ON cj.id = ta.journey_id
       WHERE ta.org_id = $1
         AND ta.model = $2
         AND cj.conversion_at >= $3::date
         AND cj.conversion_at < $4::date + interval '1 day'
       GROUP BY t.platform
       ORDER BY total_value DESC`,
      [orgId, model, dateFrom, dateTo]
    );

    return result.rows.map(row => ({
      platform: row.platform,
      totalCreditShare: parseFloat(row.total_credit),
      totalAttributedValue: parseFloat(row.total_value),
      journeyCount: parseInt(row.journey_count, 10),
      avgTouchpointsPerJourney: parseFloat(row.avg_touchpoints),
    }));
  });
}

/**
 * Get journey length distribution for an org
 */
export async function getJourneyLengthDistribution(
  orgId: string,
  dateFrom: string,
  dateTo: string
): Promise<
  Array<{
    touchpointCount: number;
    journeyCount: number;
    avgConversionValue: number;
    avgDaysToConversion: number;
  }>
> {
  return withPgClient(async client => {
    const result = await client.query<{
      touchpoint_count: number;
      journey_count: string;
      avg_value: string;
      avg_days: string;
    }>(
      `SELECT
         total_touchpoints as touchpoint_count,
         COUNT(*) as journey_count,
         AVG(conversion_value) as avg_value,
         AVG(journey_duration_hours / 24) as avg_days
       FROM customer_journeys
       WHERE org_id = $1
         AND status = 'converted'
         AND conversion_at >= $2::date
         AND conversion_at < $3::date + interval '1 day'
       GROUP BY total_touchpoints
       ORDER BY total_touchpoints`,
      [orgId, dateFrom, dateTo]
    );

    return result.rows.map(row => ({
      touchpointCount: row.touchpoint_count,
      journeyCount: parseInt(row.journey_count, 10),
      avgConversionValue: parseFloat(row.avg_value) || 0,
      avgDaysToConversion: parseFloat(row.avg_days) || 0,
    }));
  });
}

/**
 * Compare attribution models for an org
 */
export async function compareAttributionModels(
  orgId: string,
  dateFrom: string,
  dateTo: string
): Promise<
  Array<{
    model: TouchAttributionModel;
    platformBreakdown: Array<{
      platform: string;
      creditShare: number;
      attributedValue: number;
    }>;
  }>
> {
  const models: TouchAttributionModel[] = [
    "first_touch",
    "last_touch",
    "linear",
    "time_decay",
    "position_based",
  ];

  const results = await Promise.all(
    models.map(async model => {
      const platformData = await getOrgPlatformAttribution(
        orgId,
        model,
        dateFrom,
        dateTo
      );
      return {
        model,
        platformBreakdown: platformData.map(p => ({
          platform: p.platform,
          creditShare: p.totalCreditShare,
          attributedValue: p.totalAttributedValue,
        })),
      };
    })
  );

  return results;
}
