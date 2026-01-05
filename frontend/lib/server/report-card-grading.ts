/**
 * Report Card Grading Engine
 *
 * Calculates weekly performance grades (A-F) for organizations.
 * Grades are based on 4 weighted component scores:
 * - Efficiency (40%): CPA improvement and ROAS gains
 * - Volume (20%): Conversion growth without overspending
 * - Waste (20%): Spend efficiency (penalizes spend without results)
 * - Stability (20%): Metric consistency (penalizes extreme swings)
 *
 * DESIGN DECISIONS:
 * - Uses week-over-week changes, not absolute values
 * - Scores normalized 0-100 for each component
 * - Grade boundaries align with academic scale (90+ = A, etc.)
 * - Recommendations are ranked by impact and locked for free tier
 */

import { getPool } from "./db";

// ============================================================================
// Types
// ============================================================================

export interface WeeklyMetrics {
  totalSpend: number;
  totalConversions: number;
  avgCpa: number | null;
  avgRoas: number | null;
  totalImpressions: number;
  totalClicks: number;
}

export interface WeekOverWeekChange {
  spendChangePct: number | null;
  conversionsChangePct: number | null;
  cpaChangePct: number | null;
  roasChangePct: number | null;
}

export interface ComponentScores {
  efficiencyScore: number; // 0-100
  volumeScore: number; // 0-100
  wasteScore: number; // 0-100
  stabilityScore: number; // 0-100
}

export interface WhatChangedItem {
  type: "improvement" | "decline" | "neutral";
  message: string;
}

export interface Recommendation {
  title: string;
  action: string;
  impact: string;
  locked: boolean;
}

export interface ReportCardGrade {
  grade: "A" | "B" | "C" | "D" | "F";
  score: number;
  componentScores: ComponentScores;
  metrics: WeeklyMetrics;
  changes: WeekOverWeekChange;
  whatChanged: WhatChangedItem[];
  recommendations: Recommendation[];
}

// ============================================================================
// Constants
// ============================================================================

/**
 * Weight configuration for component scores.
 * Efficiency is weighted highest because it directly impacts ROI.
 */
export const SCORE_WEIGHTS = {
  efficiency: 0.4,
  volume: 0.2,
  waste: 0.2,
  stability: 0.2,
} as const;

/**
 * Grade boundaries (inclusive lower bound).
 */
export const GRADE_BOUNDARIES = {
  A: 90,
  B: 80,
  C: 70,
  D: 60,
  F: 0,
} as const;

/**
 * Thresholds for detecting significant changes.
 */
const CHANGE_THRESHOLDS = {
  significant: 0.1, // 10% change is notable
  extreme: 0.3, // 30% change is extreme
  minSpend: 100, // Minimum spend to avoid divide-by-zero issues
} as const;

// ============================================================================
// Grade Calculation
// ============================================================================

/**
 * Convert numeric score (0-100) to letter grade.
 */
export function scoreToGrade(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= GRADE_BOUNDARIES.A) return "A";
  if (score >= GRADE_BOUNDARIES.B) return "B";
  if (score >= GRADE_BOUNDARIES.C) return "C";
  if (score >= GRADE_BOUNDARIES.D) return "D";
  return "F";
}

/**
 * Calculate efficiency score (40% weight).
 *
 * Rewards:
 * - CPA decreasing (lower cost per acquisition)
 * - ROAS increasing (better return on ad spend)
 *
 * Scoring:
 * - Baseline score of 70 (neutral)
 * - CPA down 10% = +15 points
 * - ROAS up 10% = +15 points
 * - CPA up 10% = -15 points
 * - ROAS down 10% = -15 points
 */
export function calculateEfficiencyScore(changes: WeekOverWeekChange): number {
  let score = 70; // Baseline: "doing okay"

  // CPA changes (inverted - lower is better)
  if (changes.cpaChangePct !== null) {
    const cpaImpact = -changes.cpaChangePct * 150; // -10% CPA = +15 points
    score += Math.max(-30, Math.min(30, cpaImpact));
  }

  // ROAS changes (higher is better)
  if (changes.roasChangePct !== null) {
    const roasImpact = changes.roasChangePct * 150; // +10% ROAS = +15 points
    score += Math.max(-30, Math.min(30, roasImpact));
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Calculate volume score (20% weight).
 *
 * Rewards conversion growth that doesn't outpace spend growth.
 * Ideal: conversions up more than spend, or conversions up with spend flat.
 *
 * Scoring:
 * - Baseline score of 70
 * - Conversions up without spend spike = bonus
 * - Conversions flat = neutral
 * - Conversions down = penalty
 */
export function calculateVolumeScore(changes: WeekOverWeekChange): number {
  let score = 70;

  const convChange = changes.conversionsChangePct ?? 0;
  const spendChange = changes.spendChangePct ?? 0;

  // Conversion growth is good
  score += convChange * 100; // +10% conversions = +10 points

  // But if spend grew faster, reduce the bonus
  if (convChange > 0 && spendChange > convChange) {
    score -= (spendChange - convChange) * 50; // Penalty for inefficient scaling
  }

  // Bonus if conversions grew without spend increase
  if (convChange > 0.05 && spendChange <= 0) {
    score += 10; // Efficiency bonus
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Calculate waste score (20% weight).
 *
 * Penalizes spend increases that don't produce results.
 * Rewards spend optimization.
 *
 * Scoring:
 * - Baseline score of 70
 * - Spend up + conversions flat/down = penalty
 * - Spend down + conversions stable = bonus
 */
export function calculateWasteScore(changes: WeekOverWeekChange): number {
  let score = 70;

  const convChange = changes.conversionsChangePct ?? 0;
  const spendChange = changes.spendChangePct ?? 0;

  // Wasteful: spend up but conversions not
  if (spendChange > CHANGE_THRESHOLDS.significant && convChange <= 0) {
    score -= spendChange * 150; // -10% for every 10% wasteful spend
  }

  // Efficient: spend down but conversions stable/up
  if (spendChange < 0 && convChange >= -0.05) {
    score += Math.abs(spendChange) * 100; // Bonus for efficiency
  }

  // Very wasteful: major spend increase with declining results
  if (spendChange > CHANGE_THRESHOLDS.extreme && convChange < 0) {
    score -= 20; // Additional penalty
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Calculate stability score (20% weight).
 *
 * Penalizes extreme swings in any direction.
 * Consistency is valued - volatile metrics are harder to optimize.
 *
 * Scoring:
 * - Baseline score of 85 (stability is the default)
 * - Extreme changes (>30%) in any metric = penalty
 * - Multiple extreme changes = larger penalty
 */
export function calculateStabilityScore(changes: WeekOverWeekChange): number {
  let score = 85;

  const metrics = [
    changes.spendChangePct,
    changes.conversionsChangePct,
    changes.cpaChangePct,
    changes.roasChangePct,
  ];

  for (const change of metrics) {
    if (change !== null && Math.abs(change) > CHANGE_THRESHOLDS.extreme) {
      score -= 10; // Penalty per extreme swing
    } else if (
      change !== null &&
      Math.abs(change) > CHANGE_THRESHOLDS.significant
    ) {
      score -= 3; // Minor penalty for significant but not extreme
    }
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Calculate all component scores and overall weighted score.
 */
export function calculateComponentScores(
  changes: WeekOverWeekChange
): ComponentScores {
  return {
    efficiencyScore: calculateEfficiencyScore(changes),
    volumeScore: calculateVolumeScore(changes),
    wasteScore: calculateWasteScore(changes),
    stabilityScore: calculateStabilityScore(changes),
  };
}

/**
 * Calculate final weighted score from component scores.
 */
export function calculateOverallScore(components: ComponentScores): number {
  const score =
    components.efficiencyScore * SCORE_WEIGHTS.efficiency +
    components.volumeScore * SCORE_WEIGHTS.volume +
    components.wasteScore * SCORE_WEIGHTS.waste +
    components.stabilityScore * SCORE_WEIGHTS.stability;

  return Math.round(score);
}

// ============================================================================
// What Changed Detection
// ============================================================================

/**
 * Generate "What Changed" bullets based on metric changes.
 * Always returns max 3 items, prioritized by significance.
 */
export function generateWhatChanged(
  changes: WeekOverWeekChange,
  metrics: WeeklyMetrics
): WhatChangedItem[] {
  const items: WhatChangedItem[] = [];

  // CPA changes
  if (changes.cpaChangePct !== null) {
    if (changes.cpaChangePct < -CHANGE_THRESHOLDS.significant) {
      items.push({
        type: "improvement",
        message: `CPA improved ${Math.abs(changes.cpaChangePct * 100).toFixed(0)}% to $${metrics.avgCpa?.toFixed(2) ?? "N/A"}`,
      });
    } else if (changes.cpaChangePct > CHANGE_THRESHOLDS.significant) {
      items.push({
        type: "decline",
        message: `CPA increased ${(changes.cpaChangePct * 100).toFixed(0)}% to $${metrics.avgCpa?.toFixed(2) ?? "N/A"}`,
      });
    }
  }

  // ROAS changes
  if (changes.roasChangePct !== null) {
    if (changes.roasChangePct > CHANGE_THRESHOLDS.significant) {
      items.push({
        type: "improvement",
        message: `ROAS improved ${(changes.roasChangePct * 100).toFixed(0)}% to ${metrics.avgRoas?.toFixed(2) ?? "N/A"}x`,
      });
    } else if (changes.roasChangePct < -CHANGE_THRESHOLDS.significant) {
      items.push({
        type: "decline",
        message: `ROAS dropped ${Math.abs(changes.roasChangePct * 100).toFixed(0)}% to ${metrics.avgRoas?.toFixed(2) ?? "N/A"}x`,
      });
    }
  }

  // Conversion changes
  if (changes.conversionsChangePct !== null) {
    if (changes.conversionsChangePct > CHANGE_THRESHOLDS.significant) {
      items.push({
        type: "improvement",
        message: `Conversions up ${(changes.conversionsChangePct * 100).toFixed(0)}% (${metrics.totalConversions} total)`,
      });
    } else if (changes.conversionsChangePct < -CHANGE_THRESHOLDS.significant) {
      items.push({
        type: "decline",
        message: `Conversions down ${Math.abs(changes.conversionsChangePct * 100).toFixed(0)}% (${metrics.totalConversions} total)`,
      });
    }
  }

  // Spend changes
  if (changes.spendChangePct !== null) {
    if (Math.abs(changes.spendChangePct) > CHANGE_THRESHOLDS.significant) {
      const direction = changes.spendChangePct > 0 ? "up" : "down";
      items.push({
        type: "neutral",
        message: `Spend ${direction} ${Math.abs(changes.spendChangePct * 100).toFixed(0)}% to $${metrics.totalSpend.toFixed(0)}`,
      });
    }
  }

  // If nothing changed significantly, add a neutral message
  if (items.length === 0) {
    items.push({
      type: "neutral",
      message: "Metrics remained stable week-over-week",
    });
  }

  // Return top 3 prioritized by type (improvements first, then declines, then neutral)
  return items
    .sort((a, b) => {
      const priority = { improvement: 0, decline: 1, neutral: 2 };
      return priority[a.type] - priority[b.type];
    })
    .slice(0, 3);
}

// ============================================================================
// Recommendation Generation
// ============================================================================

/**
 * Generate recommendations based on scores and metrics.
 * Returns top recommendations with locking for free tier.
 */
export function generateRecommendations(
  components: ComponentScores,
  changes: WeekOverWeekChange,
  tier: "free" | "essentials" | "pro"
): Recommendation[] {
  const recommendations: Recommendation[] = [];

  // Low efficiency score recommendations
  if (components.efficiencyScore < 70) {
    if (changes.cpaChangePct !== null && changes.cpaChangePct > 0.1) {
      recommendations.push({
        title: "Review high-CPA campaigns",
        action: "Pause or restructure campaigns with CPA above your target",
        impact: "Could reduce CPA by 15-25%",
        locked: tier === "free",
      });
    }
    if (changes.roasChangePct !== null && changes.roasChangePct < -0.1) {
      recommendations.push({
        title: "Optimize for ROAS recovery",
        action: "Shift budget to your top-performing ad sets",
        impact: "Typical ROAS improvement of 20-40%",
        locked: tier === "free",
      });
    }
  }

  // Low volume score recommendations
  if (components.volumeScore < 70) {
    recommendations.push({
      title: "Scale what works",
      action: "Increase budget on campaigns with stable or improving CPA",
      impact: "Grow conversions without efficiency loss",
      locked: tier === "free",
    });
  }

  // High waste score recommendations
  if (components.wasteScore < 60) {
    recommendations.push({
      title: "Cut wasteful spend",
      action: "Identify and pause campaigns with declining conversion rates",
      impact: "Reduce wasted spend by 20-30%",
      locked: tier === "free",
    });
  }

  // Low stability recommendations
  if (components.stabilityScore < 70) {
    recommendations.push({
      title: "Stabilize performance",
      action:
        "Review recent changes and consider rolling back volatile experiments",
      impact: "More predictable week-over-week results",
      locked: tier === "free",
    });
  }

  // If no issues detected, suggest optimization
  if (recommendations.length === 0) {
    recommendations.push({
      title: "Continue current strategy",
      action: "Your metrics are stable - consider testing new audiences",
      impact: "Potential for incremental growth",
      locked: false,
    });
  }

  // Limit to top 3 recommendations
  return recommendations.slice(0, 3);
}

// ============================================================================
// Data Fetching
// ============================================================================

/**
 * Fetch weekly metrics for an organization.
 */
export async function fetchWeeklyMetrics(
  orgId: string,
  weekStart: Date,
  weekEnd: Date
): Promise<WeeklyMetrics | null> {
  const pool = getPool();

  const { rows } = await pool.query(
    `SELECT
       COALESCE(SUM(spend), 0) as total_spend,
       COALESCE(SUM(conversions), 0) as total_conversions,
       COALESCE(SUM(impressions), 0) as total_impressions,
       COALESCE(SUM(clicks), 0) as total_clicks,
       CASE WHEN SUM(conversions) > 0 THEN SUM(spend) / SUM(conversions) ELSE NULL END as avg_cpa,
       CASE WHEN SUM(spend) > 0 THEN SUM(revenue) / SUM(spend) ELSE NULL END as avg_roas
     FROM daily_aggregated
     WHERE org_id = $1
       AND date >= $2
       AND date <= $3`,
    [orgId, weekStart, weekEnd]
  );

  if (!rows[0] || rows[0].total_spend === 0) {
    return null;
  }

  return {
    totalSpend: parseFloat(rows[0].total_spend),
    totalConversions: parseInt(rows[0].total_conversions, 10),
    totalImpressions: parseInt(rows[0].total_impressions, 10),
    totalClicks: parseInt(rows[0].total_clicks, 10),
    avgCpa: rows[0].avg_cpa ? parseFloat(rows[0].avg_cpa) : null,
    avgRoas: rows[0].avg_roas ? parseFloat(rows[0].avg_roas) : null,
  };
}

/**
 * Calculate week-over-week changes.
 */
export function calculateWoWChanges(
  current: WeeklyMetrics,
  previous: WeeklyMetrics | null
): WeekOverWeekChange {
  if (!previous || previous.totalSpend < CHANGE_THRESHOLDS.minSpend) {
    return {
      spendChangePct: null,
      conversionsChangePct: null,
      cpaChangePct: null,
      roasChangePct: null,
    };
  }

  const pctChange = (curr: number, prev: number): number | null => {
    if (prev === 0) return curr > 0 ? 1 : null;
    return (curr - prev) / prev;
  };

  return {
    spendChangePct: pctChange(current.totalSpend, previous.totalSpend),
    conversionsChangePct: pctChange(
      current.totalConversions,
      previous.totalConversions
    ),
    cpaChangePct:
      current.avgCpa !== null && previous.avgCpa !== null
        ? pctChange(current.avgCpa, previous.avgCpa)
        : null,
    roasChangePct:
      current.avgRoas !== null && previous.avgRoas !== null
        ? pctChange(current.avgRoas, previous.avgRoas)
        : null,
  };
}

// ============================================================================
// Main Entry Point
// ============================================================================

/**
 * Generate a complete report card grade for an organization.
 *
 * @param orgId - Organization ID
 * @param weekStart - Start of the grading period
 * @param weekEnd - End of the grading period
 * @param tier - Subscription tier (affects recommendation locking)
 */
export async function generateReportCard(
  orgId: string,
  weekStart: Date,
  weekEnd: Date,
  tier: "free" | "essentials" | "pro" = "free"
): Promise<ReportCardGrade | null> {
  // Calculate previous week dates
  const prevWeekStart = new Date(weekStart);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);
  const prevWeekEnd = new Date(weekEnd);
  prevWeekEnd.setDate(prevWeekEnd.getDate() - 7);

  // Fetch metrics for both weeks
  const [currentMetrics, previousMetrics] = await Promise.all([
    fetchWeeklyMetrics(orgId, weekStart, weekEnd),
    fetchWeeklyMetrics(orgId, prevWeekStart, prevWeekEnd),
  ]);

  // Need at least current week data
  if (!currentMetrics) {
    return null;
  }

  // Calculate changes
  const changes = calculateWoWChanges(currentMetrics, previousMetrics);

  // Calculate component scores
  const componentScores = calculateComponentScores(changes);

  // Calculate overall score and grade
  const overallScore = calculateOverallScore(componentScores);
  const grade = scoreToGrade(overallScore);

  // Generate what changed bullets
  const whatChanged = generateWhatChanged(changes, currentMetrics);

  // Generate recommendations
  const recommendations = generateRecommendations(
    componentScores,
    changes,
    tier
  );

  return {
    grade,
    score: overallScore,
    componentScores,
    metrics: currentMetrics,
    changes,
    whatChanged,
    recommendations,
  };
}

/**
 * Save a report card to the database.
 */
export async function saveReportCard(
  orgId: string,
  weekStart: Date,
  weekEnd: Date,
  reportCard: ReportCardGrade
): Promise<string> {
  const pool = getPool();

  const { rows } = await pool.query(
    `INSERT INTO weekly_report_cards (
       org_id, week_start, week_end,
       grade, score,
       efficiency_score, volume_score, waste_score, stability_score,
       total_spend, total_conversions, avg_cpa, avg_roas,
       spend_change_pct, conversions_change_pct, cpa_change_pct, roas_change_pct,
       what_changed, recommendations
     ) VALUES (
       $1, $2, $3,
       $4, $5,
       $6, $7, $8, $9,
       $10, $11, $12, $13,
       $14, $15, $16, $17,
       $18, $19
     )
     ON CONFLICT (org_id, week_start) DO UPDATE SET
       grade = EXCLUDED.grade,
       score = EXCLUDED.score,
       efficiency_score = EXCLUDED.efficiency_score,
       volume_score = EXCLUDED.volume_score,
       waste_score = EXCLUDED.waste_score,
       stability_score = EXCLUDED.stability_score,
       total_spend = EXCLUDED.total_spend,
       total_conversions = EXCLUDED.total_conversions,
       avg_cpa = EXCLUDED.avg_cpa,
       avg_roas = EXCLUDED.avg_roas,
       spend_change_pct = EXCLUDED.spend_change_pct,
       conversions_change_pct = EXCLUDED.conversions_change_pct,
       cpa_change_pct = EXCLUDED.cpa_change_pct,
       roas_change_pct = EXCLUDED.roas_change_pct,
       what_changed = EXCLUDED.what_changed,
       recommendations = EXCLUDED.recommendations
     RETURNING id`,
    [
      orgId,
      weekStart,
      weekEnd,
      reportCard.grade,
      reportCard.score,
      reportCard.componentScores.efficiencyScore,
      reportCard.componentScores.volumeScore,
      reportCard.componentScores.wasteScore,
      reportCard.componentScores.stabilityScore,
      reportCard.metrics.totalSpend,
      reportCard.metrics.totalConversions,
      reportCard.metrics.avgCpa,
      reportCard.metrics.avgRoas,
      reportCard.changes.spendChangePct,
      reportCard.changes.conversionsChangePct,
      reportCard.changes.cpaChangePct,
      reportCard.changes.roasChangePct,
      JSON.stringify(reportCard.whatChanged),
      JSON.stringify(reportCard.recommendations),
    ]
  );

  return rows[0].id;
}
