/**
 * Health Check Scoring Engine
 *
 * Calculates health scores using heuristic benchmarks.
 * No external API calls - all scoring is deterministic based on industry norms.
 */

import type {
  HealthCheckInput,
  Confidence,
  Industry,
  PrimaryGoal,
  Platform,
  IndustryBenchmarks,
  GoalPlatformFit,
} from "@/types/health-check";

// ============================================================================
// INDUSTRY BENCHMARKS
// ============================================================================

/**
 * Industry benchmark data based on aggregated advertising performance data.
 * Values represent typical ranges for healthy ad accounts.
 */
export const INDUSTRY_BENCHMARKS: Record<Industry, IndustryBenchmarks> = {
  ecommerce: {
    avgCpa: 35,
    avgRoas: 4.0,
    avgCtr: 1.8,
    avgCvr: 2.5,
    minEffectiveSpend: 3000,
    optimalSpendRange: [10000, 100000],
  },
  local_services: {
    avgCpa: 50,
    avgRoas: 3.0,
    avgCtr: 2.5,
    avgCvr: 4.0,
    minEffectiveSpend: 1500,
    optimalSpendRange: [5000, 50000],
  },
  b2b: {
    avgCpa: 120,
    avgRoas: 2.5,
    avgCtr: 1.2,
    avgCvr: 1.5,
    minEffectiveSpend: 5000,
    optimalSpendRange: [15000, 150000],
  },
  saas: {
    avgCpa: 150,
    avgRoas: 3.5,
    avgCtr: 1.5,
    avgCvr: 2.0,
    minEffectiveSpend: 5000,
    optimalSpendRange: [20000, 200000],
  },
  healthcare: {
    avgCpa: 80,
    avgRoas: 2.0,
    avgCtr: 1.0,
    avgCvr: 1.8,
    minEffectiveSpend: 3000,
    optimalSpendRange: [10000, 75000],
  },
  finance: {
    avgCpa: 100,
    avgRoas: 2.5,
    avgCtr: 1.3,
    avgCvr: 1.5,
    minEffectiveSpend: 5000,
    optimalSpendRange: [15000, 100000],
  },
  education: {
    avgCpa: 40,
    avgRoas: 3.0,
    avgCtr: 2.0,
    avgCvr: 3.0,
    minEffectiveSpend: 2000,
    optimalSpendRange: [5000, 50000],
  },
  other: {
    avgCpa: 60,
    avgRoas: 3.0,
    avgCtr: 1.5,
    avgCvr: 2.0,
    minEffectiveSpend: 2500,
    optimalSpendRange: [8000, 80000],
  },
};

// ============================================================================
// GOAL-PLATFORM FIT MATRIX
// ============================================================================

/**
 * How well each platform fits each goal (0-1 scale).
 * Based on platform strengths and typical use cases.
 */
export const GOAL_PLATFORM_FIT: Record<PrimaryGoal, GoalPlatformFit> = {
  leads: {
    google: 0.85, // Search intent is strong for leads
    meta: 0.75, // Lead gen forms work well
    both: 0.95, // Full funnel coverage
  },
  purchases: {
    google: 0.8, // Shopping ads, search
    meta: 0.9, // Strong for DTC e-commerce
    both: 0.95, // Best coverage
  },
  calls: {
    google: 0.95, // Call extensions, local search
    meta: 0.6, // Less optimal for calls
    both: 0.85, // Google dominant
  },
  installs: {
    google: 0.75, // UAC campaigns
    meta: 0.9, // Strong for app installs
    both: 0.9, // Meta often leads
  },
  awareness: {
    google: 0.6, // Display/YouTube
    meta: 0.9, // Reach campaigns excel
    both: 0.85, // Meta often leads
  },
};

// ============================================================================
// SCORING FUNCTIONS
// ============================================================================

interface ScoreComponents {
  spendScore: number;
  platformFitScore: number;
  efficiencyScore: number;
  overallScore: number;
}

/**
 * Calculate spend scale score (0-100)
 * Rewards being in optimal range, penalizes under/over spending
 */
function calculateSpendScore(
  monthlySpend: number,
  benchmarks: IndustryBenchmarks
): number {
  const { minEffectiveSpend, optimalSpendRange } = benchmarks;
  const [optimalMin, optimalMax] = optimalSpendRange;

  // Under minimum effective spend
  if (monthlySpend < minEffectiveSpend) {
    const ratio = monthlySpend / minEffectiveSpend;
    return Math.round(40 * ratio); // Max 40 if below minimum
  }

  // In optimal range
  if (monthlySpend >= optimalMin && monthlySpend <= optimalMax) {
    return (
      90 +
      Math.round((10 * (monthlySpend - optimalMin)) / (optimalMax - optimalMin))
    );
  }

  // Between minimum and optimal
  if (monthlySpend < optimalMin) {
    const ratio =
      (monthlySpend - minEffectiveSpend) / (optimalMin - minEffectiveSpend);
    return 40 + Math.round(50 * ratio); // 40-90
  }

  // Above optimal (diminishing returns warning)
  const overRatio = monthlySpend / optimalMax;
  if (overRatio <= 2) {
    return 100 - Math.round(15 * (overRatio - 1)); // 85-100
  }

  // Way over optimal
  return Math.max(70, 100 - Math.round(30 * (overRatio - 1)));
}

/**
 * Calculate platform-goal fit score (0-100)
 */
function calculatePlatformFitScore(
  platforms: Platform[],
  goal: PrimaryGoal
): number {
  const fit = GOAL_PLATFORM_FIT[goal];

  // Normalize platforms array
  const hasBoth = platforms.includes("both");
  const hasGoogle = platforms.includes("google") || hasBoth;
  const hasMeta = platforms.includes("meta") || hasBoth;

  if (hasGoogle && hasMeta) {
    return Math.round(fit.both * 100);
  }

  if (hasGoogle) {
    return Math.round(fit.google * 100);
  }

  if (hasMeta) {
    return Math.round(fit.meta * 100);
  }

  // No platforms selected (shouldn't happen with validation)
  return 50;
}

/**
 * Calculate efficiency score based on provided metrics (0-100)
 * Returns null if no metrics provided
 */
function calculateEfficiencyScore(
  input: HealthCheckInput,
  benchmarks: IndustryBenchmarks
): number | null {
  const { advancedMetrics } = input;

  if (!advancedMetrics) {
    return null;
  }

  const scores: number[] = [];

  // CPA score (lower is better)
  if (advancedMetrics.cpa !== undefined && advancedMetrics.cpa > 0) {
    const cpaRatio = benchmarks.avgCpa / advancedMetrics.cpa;
    const cpaScore = Math.min(100, Math.max(0, 50 + 50 * (cpaRatio - 0.5)));
    scores.push(cpaScore);
  }

  // ROAS score (higher is better)
  if (advancedMetrics.roas !== undefined && advancedMetrics.roas > 0) {
    const roasRatio = advancedMetrics.roas / benchmarks.avgRoas;
    const roasScore = Math.min(100, Math.max(0, 50 + 50 * (roasRatio - 0.5)));
    scores.push(roasScore);
  }

  // CTR score (higher is better)
  if (advancedMetrics.ctr !== undefined && advancedMetrics.ctr > 0) {
    const ctrRatio = advancedMetrics.ctr / benchmarks.avgCtr;
    const ctrScore = Math.min(100, Math.max(0, 50 + 40 * (ctrRatio - 0.5)));
    scores.push(ctrScore);
  }

  // CVR score (higher is better)
  if (advancedMetrics.cvr !== undefined && advancedMetrics.cvr > 0) {
    const cvrRatio = advancedMetrics.cvr / benchmarks.avgCvr;
    const cvrScore = Math.min(100, Math.max(0, 50 + 40 * (cvrRatio - 0.5)));
    scores.push(cvrScore);
  }

  if (scores.length === 0) {
    return null;
  }

  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

/**
 * Calculate overall health score (0-100)
 */
export function calculateScore(input: HealthCheckInput): ScoreComponents {
  const benchmarks = INDUSTRY_BENCHMARKS[input.industry];

  const spendScore = calculateSpendScore(input.monthlyAdSpend, benchmarks);
  const platformFitScore = calculatePlatformFitScore(
    input.platforms,
    input.primaryGoal
  );
  const efficiencyScore = calculateEfficiencyScore(input, benchmarks);

  // Weight the components
  let overallScore: number;

  if (efficiencyScore !== null) {
    // With efficiency metrics: 30% spend, 20% platform, 50% efficiency
    overallScore = Math.round(
      spendScore * 0.3 + platformFitScore * 0.2 + efficiencyScore * 0.5
    );
  } else {
    // Without efficiency metrics: 60% spend, 40% platform
    overallScore = Math.round(spendScore * 0.6 + platformFitScore * 0.4);
  }

  return {
    spendScore,
    platformFitScore,
    efficiencyScore: efficiencyScore ?? 0,
    overallScore: Math.min(100, Math.max(0, overallScore)),
  };
}

/**
 * Determine confidence level based on available data
 */
export function calculateConfidence(input: HealthCheckInput): Confidence {
  const { advancedMetrics } = input;

  if (!advancedMetrics) {
    return "low";
  }

  const metricsProvided = [
    advancedMetrics.cpa,
    advancedMetrics.roas,
    advancedMetrics.ctr,
    advancedMetrics.cvr,
  ].filter(m => m !== undefined && m > 0).length;

  if (metricsProvided >= 3) {
    return "high";
  }

  if (metricsProvided >= 1) {
    return "medium";
  }

  return "low";
}

/**
 * Get score grade (A-F) for display
 */
export function getScoreGrade(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

/**
 * Get score color for UI
 */
export function getScoreColor(score: number): string {
  if (score >= 80) return "green";
  if (score >= 60) return "yellow";
  return "red";
}

// ============================================================================
// EXPORTS
// ============================================================================

export type { ScoreComponents };
