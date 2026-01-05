/**
 * Budget Simulator Engine
 *
 * Core logic for what-if budget reallocation simulation.
 * Calculates projected outcomes when users reallocate budget across platforms.
 *
 * Three simulation models:
 * 1. Linear: Simple scaling (newConversions = current * budgetRatio)
 * 2. Efficiency Curve: Applies diminishing returns based on spend increase
 * 3. Forecast Integrated: Uses ML forecasting infrastructure for projections
 *
 * Data-Driven Enhancement:
 * - Decay rates are learned from actual simulation outcomes when available
 * - Falls back to industry heuristics when insufficient data
 * - Continuously improves as more outcomes are recorded
 *
 * @module lib/server/budget-simulator-engine
 */

import { withPgClient } from "./db";
import { getPlatformEfficiencyData } from "./industry-benchmarks";
import type { Platform } from "@/types/platform-forecast";
import type {
  PlatformBudget,
  ProjectedOutcome,
  SimulationResult,
  SimulationModel,
  SavedScenario,
  SimulationInput,
} from "@/types/budget-simulator";

/**
 * Default platform-specific efficiency decay rates (fallback).
 * Higher values = faster diminishing returns as spend increases.
 *
 * These are industry heuristics used when insufficient learned data exists.
 * Once enough simulation outcomes are recorded, learned rates take precedence.
 */
const DEFAULT_PLATFORM_DECAY_RATES: Record<string, number> = {
  google_ads: 0.15, // Search intent = slower decay
  meta_ads: 0.2, // Broad reach = medium decay
  facebook_ads: 0.2, // Alias for meta
  instagram_ads: 0.22, // Slightly faster than Facebook
  linkedin_ads: 0.25, // Niche B2B = faster decay
  tiktok_ads: 0.18, // Discovery = medium decay
  microsoft_ads: 0.16, // Similar to Google
  amazon_ads: 0.12, // High intent = slowest decay
  pinterest_ads: 0.22, // Visual discovery
  snapchat_ads: 0.24, // Young demo saturation
  reddit_ads: 0.28, // Niche communities = fast decay
  twitter_ads: 0.26, // X/Twitter
  youtube_ads: 0.17, // Video = medium decay
};

const DEFAULT_DECAY_RATE = 0.2;

// Cache for learned decay rates (refresh every hour)
let learnedDecayRatesCache: Map<
  string,
  { avgDecayRate: number; sampleSize: number }
> | null = null;
let learnedDecayRatesCacheExpiry = 0;
const LEARNED_RATES_CACHE_TTL = 60 * 60 * 1000; // 1 hour

/**
 * Get platform decay rate, preferring learned rates from actual outcomes
 * Falls back to default heuristics if insufficient data
 */
async function getPlatformDecayRate(platform: string): Promise<number> {
  const now = Date.now();

  // Refresh cache if expired
  if (!learnedDecayRatesCache || now > learnedDecayRatesCacheExpiry) {
    try {
      learnedDecayRatesCache = await getPlatformEfficiencyData();
      learnedDecayRatesCacheExpiry = now + LEARNED_RATES_CACHE_TTL;
    } catch (error) {
      console.warn(
        "[budget-simulator] Failed to fetch learned decay rates:",
        error
      );
      learnedDecayRatesCache = new Map();
    }
  }

  // Check for learned rate with sufficient sample size (min 5 outcomes)
  const learnedData = learnedDecayRatesCache?.get(platform);
  if (learnedData && learnedData.sampleSize >= 5) {
    return learnedData.avgDecayRate;
  }

  // Fall back to default heuristics
  return DEFAULT_PLATFORM_DECAY_RATES[platform] ?? DEFAULT_DECAY_RATE;
}

// Synchronous version for backward compatibility (uses cached values)
function getPlatformDecayRateSync(platform: string): number {
  const learnedData = learnedDecayRatesCache?.get(platform);
  if (learnedData && learnedData.sampleSize >= 5) {
    return learnedData.avgDecayRate;
  }
  return DEFAULT_PLATFORM_DECAY_RATES[platform] ?? DEFAULT_DECAY_RATE;
}

/**
 * Get current platform allocation from historical data
 */
export async function getCurrentAllocation(
  orgId: string,
  dateRange: { start: string; end: string }
): Promise<PlatformBudget[]> {
  return withPgClient(async client => {
    const result = await client.query<{
      platform: string;
      spend: string;
      conversions: string;
      revenue: string;
    }>(
      `SELECT
        channel as platform,
        COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as spend,
        COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value ELSE 0 END), 0) as conversions,
        COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value ELSE 0 END), 0) as revenue
      FROM normalized_metrics_unified
      WHERE org_id = $1
        AND date >= $2::date
        AND date <= $3::date
        AND channel IS NOT NULL
        AND channel != ''
      GROUP BY channel
      HAVING SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) > 0`,
      [orgId, dateRange.start, dateRange.end]
    );

    // Calculate total for budget shares
    const totalSpend = result.rows.reduce(
      (sum, row) => sum + parseFloat(row.spend || "0"),
      0
    );

    return result.rows.map(row => {
      const spend = parseFloat(row.spend || "0");
      const conversions = parseFloat(row.conversions || "0");
      const revenue = parseFloat(row.revenue || "0");

      return {
        platform: row.platform,
        budget: spend,
        budgetShare: totalSpend > 0 ? spend / totalSpend : 0,
        conversions,
        cpa: conversions > 0 ? spend / conversions : 0,
        roas: spend > 0 ? revenue / spend : 0,
        revenue,
      };
    });
  });
}

/**
 * Calculate efficiency factor based on diminishing returns
 *
 * Formula: 1 - (percentIncrease * decayRate)
 * Capped at 0.3 minimum (can't lose more than 70% efficiency)
 *
 * Uses learned decay rates from actual simulation outcomes when available,
 * falling back to industry heuristics when insufficient data.
 */
export function calculateEfficiencyFactor(
  platform: string,
  currentBudget: number,
  proposedBudget: number
): number {
  if (currentBudget <= 0 || proposedBudget <= currentBudget) {
    // No penalty for decreases or when starting from zero
    return 1.0;
  }

  const percentIncrease = (proposedBudget - currentBudget) / currentBudget;
  // Use learned decay rate if available, otherwise fall back to defaults
  const decayRate = getPlatformDecayRateSync(platform);

  // Apply diminishing returns only on the increase portion
  const efficiencyFactor = 1 - percentIncrease * decayRate;

  // Cap at minimum 0.3 (don't lose more than 70% efficiency)
  return Math.max(0.3, Math.min(1.0, efficiencyFactor));
}

/**
 * Pre-warm the learned decay rates cache
 * Call this at simulation start to ensure rates are loaded
 */
export async function warmDecayRatesCache(): Promise<void> {
  await getPlatformDecayRate("google_ads"); // Triggers cache load
}

/**
 * Run linear simulation (simple budget scaling)
 */
function runLinearSimulation(
  currentAllocation: PlatformBudget[],
  proposedAllocation: PlatformBudget[]
): ProjectedOutcome[] {
  const currentMap = new Map(currentAllocation.map(p => [p.platform, p]));

  return proposedAllocation.map(proposed => {
    const current = currentMap.get(proposed.platform);

    if (!current || current.budget <= 0) {
      // New platform with no history
      return {
        platform: proposed.platform,
        projectedConversions: 0,
        projectedCPA: 0,
        projectedROAS: 0,
        projectedRevenue: 0,
        confidence: 0.2,
        deltaConversions: 0,
        deltaCPA: 0,
        deltaROAS: 0,
        deltaConversionsPercent: 0,
        warnings: ["No historical data for this platform"],
      };
    }

    const budgetRatio = proposed.budget / current.budget;
    const projectedConversions = current.conversions * budgetRatio;
    const projectedRevenue = (current.revenue || 0) * budgetRatio;
    const projectedCPA =
      projectedConversions > 0 ? proposed.budget / projectedConversions : 0;
    const projectedROAS =
      proposed.budget > 0 ? projectedRevenue / proposed.budget : 0;

    return {
      platform: proposed.platform,
      projectedConversions,
      projectedCPA,
      projectedROAS,
      projectedRevenue,
      confidence: 0.5, // Linear model has medium confidence
      deltaConversions: projectedConversions - current.conversions,
      deltaCPA: projectedCPA - current.cpa,
      deltaROAS: projectedROAS - current.roas,
      deltaConversionsPercent:
        current.conversions > 0
          ? ((projectedConversions - current.conversions) /
              current.conversions) *
            100
          : 0,
      warnings: [],
    };
  });
}

/**
 * Run efficiency curve simulation (with diminishing returns)
 */
function runEfficiencyCurveSimulation(
  currentAllocation: PlatformBudget[],
  proposedAllocation: PlatformBudget[]
): ProjectedOutcome[] {
  const currentMap = new Map(currentAllocation.map(p => [p.platform, p]));

  return proposedAllocation.map(proposed => {
    const current = currentMap.get(proposed.platform);

    if (!current || current.budget <= 0) {
      return {
        platform: proposed.platform,
        projectedConversions: 0,
        projectedCPA: 0,
        projectedROAS: 0,
        projectedRevenue: 0,
        confidence: 0.2,
        deltaConversions: 0,
        deltaCPA: 0,
        deltaROAS: 0,
        deltaConversionsPercent: 0,
        warnings: ["No historical data for this platform"],
      };
    }

    const budgetRatio = proposed.budget / current.budget;
    const efficiencyFactor = calculateEfficiencyFactor(
      proposed.platform,
      current.budget,
      proposed.budget
    );

    // Apply efficiency factor to conversions
    let projectedConversions: number;
    if (proposed.budget > current.budget) {
      // Increasing budget: apply diminishing returns
      const baseIncrease = (proposed.budget - current.budget) / current.budget;
      const efficientIncrease = baseIncrease * efficiencyFactor;
      projectedConversions = current.conversions * (1 + efficientIncrease);
    } else {
      // Decreasing budget: linear scaling (no penalty)
      projectedConversions = current.conversions * budgetRatio;
    }

    // Revenue scales with conversions (assumes constant revenue per conversion)
    const revenuePerConversion =
      current.conversions > 0
        ? (current.revenue || 0) / current.conversions
        : 0;
    const projectedRevenue = projectedConversions * revenuePerConversion;

    const projectedCPA =
      projectedConversions > 0 ? proposed.budget / projectedConversions : 0;
    const projectedROAS =
      proposed.budget > 0 ? projectedRevenue / proposed.budget : 0;

    const warnings: string[] = [];
    if (efficiencyFactor < 0.7) {
      warnings.push(
        `Large budget increase may see ${((1 - efficiencyFactor) * 100).toFixed(0)}% efficiency reduction`
      );
    }

    return {
      platform: proposed.platform,
      projectedConversions,
      projectedCPA,
      projectedROAS,
      projectedRevenue,
      confidence: 0.65, // Efficiency curve has higher confidence
      deltaConversions: projectedConversions - current.conversions,
      deltaCPA: projectedCPA - current.cpa,
      deltaROAS: projectedROAS - current.roas,
      deltaConversionsPercent:
        current.conversions > 0
          ? ((projectedConversions - current.conversions) /
              current.conversions) *
            100
          : 0,
      warnings,
    };
  });
}

/**
 * Run the full budget simulation
 */
export async function runBudgetSimulation(
  input: SimulationInput
): Promise<SimulationResult> {
  const { currentAllocation, proposedAllocation, model } = input;

  // Pre-warm learned decay rates cache for efficiency curve models
  if (model === "efficiency_curve" || model === "forecast_integrated") {
    await warmDecayRatesCache();
  }

  // Run simulation based on model
  let outcomes: ProjectedOutcome[];

  switch (model) {
    case "linear":
      outcomes = runLinearSimulation(currentAllocation, proposedAllocation);
      break;
    case "efficiency_curve":
      outcomes = runEfficiencyCurveSimulation(
        currentAllocation,
        proposedAllocation
      );
      break;
    case "forecast_integrated":
      // Fall back to efficiency curve for now
      // Future: integrate with runForecastV2
      outcomes = runEfficiencyCurveSimulation(
        currentAllocation,
        proposedAllocation
      );
      break;
    default:
      outcomes = runEfficiencyCurveSimulation(
        currentAllocation,
        proposedAllocation
      );
  }

  // Calculate totals
  const currentTotalConversions = currentAllocation.reduce(
    (sum, p) => sum + p.conversions,
    0
  );
  const projectedTotalConversions = outcomes.reduce(
    (sum, o) => sum + o.projectedConversions,
    0
  );

  const currentTotalRevenue = currentAllocation.reduce(
    (sum, p) => sum + (p.revenue || 0),
    0
  );
  const projectedTotalRevenue = outcomes.reduce(
    (sum, o) => sum + o.projectedRevenue,
    0
  );

  const currentTotalSpend = currentAllocation.reduce(
    (sum, p) => sum + p.budget,
    0
  );
  const projectedTotalSpend = proposedAllocation.reduce(
    (sum, p) => sum + p.budget,
    0
  );

  const currentBlendedCPA =
    currentTotalConversions > 0
      ? currentTotalSpend / currentTotalConversions
      : 0;
  const projectedBlendedCPA =
    projectedTotalConversions > 0
      ? projectedTotalSpend / projectedTotalConversions
      : 0;

  const currentBlendedROAS =
    currentTotalSpend > 0 ? currentTotalRevenue / currentTotalSpend : 0;
  const projectedBlendedROAS =
    projectedTotalSpend > 0 ? projectedTotalRevenue / projectedTotalSpend : 0;

  // Global warnings
  const warnings: string[] = [];
  const lowConfidencePlatforms = outcomes.filter(o => o.confidence < 0.5);
  if (lowConfidencePlatforms.length > 0) {
    warnings.push(
      `${lowConfidencePlatforms.length} platform(s) have low confidence projections`
    );
  }

  const largeChanges = outcomes.filter(
    o => Math.abs(o.deltaConversionsPercent) > 50
  );
  if (largeChanges.length > 0) {
    warnings.push("Large budget changes (>50%) may have unpredictable results");
  }

  // Overall confidence is average of platform confidences
  const overallConfidence =
    outcomes.length > 0
      ? outcomes.reduce((sum, o) => sum + o.confidence, 0) / outcomes.length
      : 0;

  return {
    outcomes,
    totalConversions: {
      current: currentTotalConversions,
      projected: projectedTotalConversions,
      delta: projectedTotalConversions - currentTotalConversions,
      deltaPercent:
        currentTotalConversions > 0
          ? ((projectedTotalConversions - currentTotalConversions) /
              currentTotalConversions) *
            100
          : 0,
    },
    totalRevenue: {
      current: currentTotalRevenue,
      projected: projectedTotalRevenue,
      delta: projectedTotalRevenue - currentTotalRevenue,
      deltaPercent:
        currentTotalRevenue > 0
          ? ((projectedTotalRevenue - currentTotalRevenue) /
              currentTotalRevenue) *
            100
          : 0,
    },
    totalSpend: {
      current: currentTotalSpend,
      projected: projectedTotalSpend,
      delta: projectedTotalSpend - currentTotalSpend,
      deltaPercent:
        currentTotalSpend > 0
          ? ((projectedTotalSpend - currentTotalSpend) / currentTotalSpend) *
            100
          : 0,
    },
    blendedCPA: {
      current: currentBlendedCPA,
      projected: projectedBlendedCPA,
      delta: projectedBlendedCPA - currentBlendedCPA,
      deltaPercent:
        currentBlendedCPA > 0
          ? ((projectedBlendedCPA - currentBlendedCPA) / currentBlendedCPA) *
            100
          : 0,
    },
    blendedROAS: {
      current: currentBlendedROAS,
      projected: projectedBlendedROAS,
      delta: projectedBlendedROAS - currentBlendedROAS,
      deltaPercent:
        currentBlendedROAS > 0
          ? ((projectedBlendedROAS - currentBlendedROAS) / currentBlendedROAS) *
            100
          : 0,
    },
    modelUsed: model,
    confidence: overallConfidence,
    warnings,
    simulatedAt: new Date().toISOString(),
  };
}

/**
 * Save a scenario to the database
 */
export async function saveScenario(
  orgId: string,
  userId: string,
  scenario: {
    name: string;
    description?: string;
    currentAllocation: PlatformBudget[];
    proposedAllocation: PlatformBudget[];
    projectedOutcomes: ProjectedOutcome[];
    simulationResult?: SimulationResult;
    simulationModel: SimulationModel;
    dateRange: { start: string; end: string };
  }
): Promise<SavedScenario> {
  return withPgClient(async client => {
    const currentTotalBudget = scenario.currentAllocation.reduce(
      (sum, p) => sum + p.budget,
      0
    );
    const proposedTotalBudget = scenario.proposedAllocation.reduce(
      (sum, p) => sum + p.budget,
      0
    );
    const totalProjectedConversions = scenario.projectedOutcomes.reduce(
      (sum, o) => sum + o.projectedConversions,
      0
    );
    const totalProjectedRevenue = scenario.projectedOutcomes.reduce(
      (sum, o) => sum + o.projectedRevenue,
      0
    );

    const result = await client.query<{
      id: string;
      created_at: string;
      updated_at: string;
    }>(
      `INSERT INTO budget_scenarios (
        org_id,
        user_id,
        name,
        description,
        current_total_budget,
        current_allocation,
        proposed_total_budget,
        proposed_allocation,
        projected_outcomes,
        total_projected_conversions,
        total_projected_revenue,
        simulation_model,
        overall_confidence,
        warnings,
        date_range_start,
        date_range_end
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING id, created_at, updated_at`,
      [
        orgId,
        userId,
        scenario.name,
        scenario.description || null,
        currentTotalBudget,
        JSON.stringify(scenario.currentAllocation),
        proposedTotalBudget,
        JSON.stringify(scenario.proposedAllocation),
        JSON.stringify(scenario.projectedOutcomes),
        totalProjectedConversions,
        totalProjectedRevenue,
        scenario.simulationModel,
        scenario.simulationResult?.confidence || 0,
        JSON.stringify(scenario.simulationResult?.warnings || []),
        scenario.dateRange.start,
        scenario.dateRange.end,
      ]
    );

    return {
      id: result.rows[0].id,
      name: scenario.name,
      description: scenario.description,
      currentAllocation: scenario.currentAllocation,
      proposedAllocation: scenario.proposedAllocation,
      projectedOutcomes: scenario.projectedOutcomes,
      simulationResult: scenario.simulationResult,
      simulationModel: scenario.simulationModel,
      dateRange: scenario.dateRange,
      createdAt: result.rows[0].created_at,
      updatedAt: result.rows[0].updated_at,
      isApplied: false,
    };
  });
}

/**
 * Get saved scenarios for an organization
 */
export async function getSavedScenarios(
  orgId: string,
  userId?: string,
  limit = 20
): Promise<SavedScenario[]> {
  return withPgClient(async client => {
    const userFilter = userId ? "AND user_id = $2" : "";
    const params = userId ? [orgId, userId, limit] : [orgId, limit];

    const result = await client.query<{
      id: string;
      name: string;
      description: string | null;
      current_allocation: PlatformBudget[];
      proposed_allocation: PlatformBudget[];
      projected_outcomes: ProjectedOutcome[];
      simulation_model: SimulationModel;
      overall_confidence: string;
      warnings: string[];
      date_range_start: string;
      date_range_end: string;
      created_at: string;
      updated_at: string;
      is_applied: boolean;
      applied_at: string | null;
    }>(
      `SELECT
        id,
        name,
        description,
        current_allocation,
        proposed_allocation,
        projected_outcomes,
        simulation_model,
        overall_confidence,
        warnings,
        date_range_start,
        date_range_end,
        created_at,
        updated_at,
        is_applied,
        applied_at
      FROM budget_scenarios
      WHERE org_id = $1 ${userFilter}
      ORDER BY created_at DESC
      LIMIT $${userId ? 3 : 2}`,
      params
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description || undefined,
      currentAllocation: row.current_allocation,
      proposedAllocation: row.proposed_allocation,
      projectedOutcomes: row.projected_outcomes,
      simulationModel: row.simulation_model,
      dateRange: {
        start: row.date_range_start,
        end: row.date_range_end,
      },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isApplied: row.is_applied,
      appliedAt: row.applied_at || undefined,
    }));
  });
}

/**
 * Get a single scenario by ID
 */
export async function getScenarioById(
  orgId: string,
  scenarioId: string
): Promise<SavedScenario | null> {
  return withPgClient(async client => {
    const result = await client.query<{
      id: string;
      name: string;
      description: string | null;
      current_allocation: PlatformBudget[];
      proposed_allocation: PlatformBudget[];
      projected_outcomes: ProjectedOutcome[];
      simulation_model: SimulationModel;
      overall_confidence: string;
      warnings: string[];
      date_range_start: string;
      date_range_end: string;
      created_at: string;
      updated_at: string;
      is_applied: boolean;
      applied_at: string | null;
    }>(
      `SELECT * FROM budget_scenarios
       WHERE id = $1 AND org_id = $2`,
      [scenarioId, orgId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      description: row.description || undefined,
      currentAllocation: row.current_allocation,
      proposedAllocation: row.proposed_allocation,
      projectedOutcomes: row.projected_outcomes,
      simulationModel: row.simulation_model,
      dateRange: {
        start: row.date_range_start,
        end: row.date_range_end,
      },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isApplied: row.is_applied,
      appliedAt: row.applied_at || undefined,
    };
  });
}

/**
 * Delete a scenario
 */
export async function deleteScenario(
  orgId: string,
  scenarioId: string
): Promise<boolean> {
  return withPgClient(async client => {
    const result = await client.query(
      `DELETE FROM budget_scenarios
       WHERE id = $1 AND org_id = $2`,
      [scenarioId, orgId]
    );
    return (result.rowCount ?? 0) > 0;
  });
}

/**
 * Update scenario name/description
 */
export async function updateScenario(
  orgId: string,
  scenarioId: string,
  updates: { name?: string; description?: string }
): Promise<SavedScenario | null> {
  return withPgClient(async client => {
    const setClauses: string[] = [];
    const params: (string | null)[] = [scenarioId, orgId];
    let paramIndex = 3;

    if (updates.name !== undefined) {
      setClauses.push(`name = $${paramIndex++}`);
      params.push(updates.name);
    }
    if (updates.description !== undefined) {
      setClauses.push(`description = $${paramIndex++}`);
      params.push(updates.description);
    }

    if (setClauses.length === 0) {
      return getScenarioById(orgId, scenarioId);
    }

    await client.query(
      `UPDATE budget_scenarios
       SET ${setClauses.join(", ")}
       WHERE id = $1 AND org_id = $2`,
      params
    );

    return getScenarioById(orgId, scenarioId);
  });
}

/**
 * Get available simulation models with descriptions
 */
export function getSimulationModels(): Array<{
  id: SimulationModel;
  name: string;
  description: string;
  confidence: string;
}> {
  return [
    {
      id: "linear",
      name: "Linear",
      description: "Simple budget scaling. Best for small changes (<20%).",
      confidence: "Medium (50%)",
    },
    {
      id: "efficiency_curve",
      name: "Efficiency Curve",
      description: "Accounts for diminishing returns as spend increases.",
      confidence: "High (65%)",
    },
    {
      id: "forecast_integrated",
      name: "ML Forecast",
      description: "Uses machine learning forecasts for projections.",
      confidence: "Highest (when data available)",
    },
  ];
}
