import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger, Logger } from "@/lib/logger";
import { runReportGeneration, RawCSVRow } from "@/lib/server/reporting";
import {
  SimplifyReportContent,
  MetricsData,
  RecommendationContext,
} from "@/lib/server/simplify-content";
import {
  refreshExternalSignals,
  getSignalsForForecasting,
  loadExternalSignals,
} from "@/lib/server/external-signals-service";
import type {
  SimplifiedDashboardData,
  SimplifiedForecastBlock,
  SimplifiedRecommendation,
  ContextSignal,
  WeeklyTip,
} from "@/types/simplified-dashboard";
import { getLlmOrchestrator } from "@/lib/llm";
import { cacheGet, cacheSet } from "@/lib/redis/cache";
import { isRedisAvailable } from "@/lib/redis/config";
import {
  getOrgLimits,
  getUpgradeCTA,
  type SubscriptionTier,
} from "@/lib/server/tier-limits";

// SWR timing constants (in seconds)
const SWR_STALE_TTL = 60; // Return cached, start background refresh
const SWR_MAX_TTL = 300; // Maximum cache age before forcing recompute

interface CachedDashboardData {
  payload: { ok: boolean; data: SimplifiedDashboardData };
  cachedAt: number;
}

const MIN_DAYS_FOR_FORECASTING = 7;

interface OnboardingContext {
  industry?: string;
  primaryGoal?: string;
  budgetRange?: string;
  experienceLevel?: string;
}

/**
 * Fetch onboarding context for personalized recommendations
 */
async function getOnboardingContext(orgId: string): Promise<OnboardingContext> {
  try {
    const result = await withPgClient(async client => {
      return client.query<{
        industry: string | null;
        primary_goal: string | null;
        budget_range: string | null;
        experience_level: string | null;
      }>(
        `SELECT industry, primary_goal, budget_range, experience_level
         FROM user_onboarding_answers
         WHERE org_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [orgId]
      );
    });
    const row = result.rows[0];
    return {
      industry: row?.industry ?? undefined,
      primaryGoal: row?.primary_goal ?? undefined,
      budgetRange: row?.budget_range ?? undefined,
      experienceLevel: row?.experience_level ?? undefined,
    };
  } catch {
    return {};
  }
}

/**
 * Calculate aggregated metrics from raw data for recommendations
 */
function calculateMetrics(
  rows: Array<{
    spend: number;
    impressions: number;
    clicks: number;
    conversions: number;
    revenue: number;
  }>
): MetricsData {
  if (rows.length === 0) return {};

  const maxMetric = 1_000_000_000_000;
  const clampMetric = (value: number) => {
    if (!Number.isFinite(value)) return 0;
    const absValue = Math.abs(value);
    if (absValue > maxMetric) {
      return Math.sign(value) * maxMetric;
    }
    return value;
  };

  const totals = rows.reduce(
    (acc, row) => ({
      spend: acc.spend + (row.spend || 0),
      impressions: acc.impressions + (row.impressions || 0),
      clicks: acc.clicks + (row.clicks || 0),
      conversions: acc.conversions + (row.conversions || 0),
      revenue: acc.revenue + (row.revenue || 0),
    }),
    { spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0 }
  );

  const spend = clampMetric(totals.spend);
  const impressions = clampMetric(totals.impressions);
  const clicks = clampMetric(totals.clicks);
  const conversions = clampMetric(totals.conversions);
  const revenue = clampMetric(totals.revenue);

  const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const cpc = clicks > 0 ? spend / clicks : 0;
  const cpa = conversions > 0 ? spend / conversions : 0;
  const roas = spend > 0 ? revenue / spend : 0;

  return {
    spend: Math.round(spend * 100) / 100,
    impressions: Math.round(impressions),
    clicks: Math.round(clicks),
    conversions: Math.round(conversions),
    revenue: Math.round(revenue * 100) / 100,
    ctr: Math.round(ctr * 100) / 100,
    cpc: Math.round(cpc * 100) / 100,
    cpa: Math.round(cpa * 100) / 100,
    roas: Math.round(roas * 100) / 100,
  };
}

/**
 * Generate recommendations with explainability
 */
async function generateRecommendations(
  metrics: MetricsData,
  context: OnboardingContext,
  logger: Logger
): Promise<SimplifiedRecommendation[]> {
  try {
    const service = new SimplifyReportContent();
    const recContext: RecommendationContext = {
      industry: context.industry,
      goal: context.primaryGoal,
      userExperienceLevel: context.experienceLevel as
        | "beginner"
        | "intermediate"
        | "advanced"
        | undefined,
    };

    const recommendations =
      await service.generateRecommendationsWithExplainability(
        metrics,
        recContext
      );
    logger.info("Generated recommendations with explainability", {
      context: { count: recommendations.length },
    });
    return recommendations;
  } catch (error) {
    logger.error(
      "Error generating recommendations:",
      error instanceof Error ? error : undefined
    );
    return [];
  }
}

/**
 * Store forecast snapshot for accuracy tracking
 * Per spec: 7-day horizon snapshots stored for accuracy comparison
 */
async function storeForecastSnapshot(
  orgId: string,
  forecast: SimplifiedForecastBlock,
  logger: Logger
): Promise<void> {
  try {
    const today = new Date().toISOString().slice(0, 10);
    await withPgClient(async client => {
      // Store 7-day forecast snapshot
      if (forecast.sevenDay.value !== undefined) {
        const sevenDayEnd = new Date();
        sevenDayEnd.setDate(sevenDayEnd.getDate() + 7);
        await client.query(
          `INSERT INTO forecast_snapshots (
            org_id, metric_key, source_type, forecast_horizon_days,
            forecast_start_date, forecast_end_date, forecast_values_json,
            confidence_score, model_version, readiness_flags_json
          ) VALUES ($1, $2, 'simplified', 7, $3::date, $4::date, $5::jsonb, $6, 'simplified-v1', $7::jsonb)`,
          [
            orgId,
            forecast.sevenDay.metric,
            today,
            sevenDayEnd.toISOString().slice(0, 10),
            JSON.stringify({
              projection: forecast.sevenDay.projection,
              value: forecast.sevenDay.value,
              trend: forecast.sevenDay.trend,
            }),
            forecast.confidence ?? null,
            JSON.stringify({
              isReady: forecast.isReady,
              dataPointsAvailable: forecast.dataPointsAvailable,
            }),
          ]
        );
      }

      // Store 30-day forecast snapshot
      if (forecast.thirtyDay.value !== undefined) {
        const thirtyDayEnd = new Date();
        thirtyDayEnd.setDate(thirtyDayEnd.getDate() + 30);
        await client.query(
          `INSERT INTO forecast_snapshots (
            org_id, metric_key, source_type, forecast_horizon_days,
            forecast_start_date, forecast_end_date, forecast_values_json,
            confidence_score, model_version, readiness_flags_json
          ) VALUES ($1, $2, 'simplified', 30, $3::date, $4::date, $5::jsonb, $6, 'simplified-v1', $7::jsonb)`,
          [
            orgId,
            forecast.thirtyDay.metric,
            today,
            thirtyDayEnd.toISOString().slice(0, 10),
            JSON.stringify({
              projection: forecast.thirtyDay.projection,
              value: forecast.thirtyDay.value,
              trend: forecast.thirtyDay.trend,
            }),
            forecast.confidence ?? null,
            JSON.stringify({
              isReady: forecast.isReady,
              dataPointsAvailable: forecast.dataPointsAvailable,
            }),
          ]
        );
      }
    });
    logger.info("Stored forecast snapshot", {
      context: { orgId, metric: forecast.sevenDay.metric },
    });
  } catch (err) {
    // Log but don't throw - snapshot storage shouldn't block the response
    logger.warn("Failed to store forecast snapshot", {
      context: { orgId, error: err },
    });
  }
}

/**
 * Store recommendations in the database for history and tracking
 */
async function storeRecommendations(
  orgId: string,
  recommendations: SimplifiedRecommendation[],
  logger: Logger
): Promise<void> {
  if (recommendations.length === 0) return;

  try {
    await withPgClient(async client => {
      for (const rec of recommendations) {
        await client.query(
          `INSERT INTO recommendations (
            org_id, title, action_text, reason_text, supporting_signals,
            confidence, priority, source_type, expected_impact_range
          ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9::jsonb)`,
          [
            orgId,
            rec.title,
            rec.reason, // Using reason as action_text
            rec.explainability?.methodology ?? rec.reason,
            JSON.stringify(rec.explainability?.supportingMetrics ?? []),
            mapConfidence(rec.explainability?.confidence),
            rec.priority ?? 50,
            "simplified",
            JSON.stringify({ estimatedImpact: rec.estimatedImpact }),
          ]
        );
      }
    });
    logger.info("Stored recommendations", {
      context: { orgId, count: recommendations.length },
    });
  } catch (err) {
    logger.warn("Failed to store recommendations", {
      context: { orgId, error: err },
    });
  }
}

/**
 * Map numeric confidence (0-100) to text confidence level
 */
function mapConfidence(confidence?: number): "low" | "medium" | "high" | null {
  if (confidence === undefined) return null;
  if (confidence >= 80) return "high";
  if (confidence >= 50) return "medium";
  return "low";
}

/**
 * Generate weekly tips from recommendations
 * Per spec: "Auto-suggest 2-3 weekly improvements"
 */
function generateWeeklyTips(
  recommendations: SimplifiedRecommendation[]
): WeeklyTip[] {
  // Skip the top priority recommendation (used for turbo card)
  // Take next 2-3 recommendations and convert to quick tips format
  const sortedRecs = [...recommendations].sort(
    (a, b) => (a.priority ?? 99) - (b.priority ?? 99)
  );
  const tipsRecs = sortedRecs.slice(1, 4); // Skip first, take up to 3 more

  return tipsRecs.map((rec, idx) => ({
    id: rec.id || `tip-${idx}`,
    text: rec.title,
    category: rec.category || "general",
    actionUrl: rec.action?.url,
    reason: rec.explainability?.dataSignal || rec.reason,
  }));
}

function sanitizeMetricValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "N/A";
  const numeric =
    typeof value === "number" ? value : Number.parseFloat(String(value));
  if (!Number.isFinite(numeric)) return "N/A";
  const maxMagnitude = 1_000_000_000_000;
  if (Math.abs(numeric) > maxMagnitude) return "N/A";
  return String(value);
}

function sanitizeExplainabilityText(text?: string): string | undefined {
  if (!text) return undefined;
  const numericToken = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi;
  return text.replace(numericToken, match => {
    const numeric = Number.parseFloat(match);
    if (!Number.isFinite(numeric)) return "N/A";
    if (Math.abs(numeric) > 1_000_000_000_000) return "N/A";
    return match;
  });
}

function sanitizeRecommendation(
  recommendation: SimplifiedRecommendation
): SimplifiedRecommendation {
  const explainability = recommendation.explainability
    ? {
        ...recommendation.explainability,
        dataSignal:
          sanitizeExplainabilityText(
            recommendation.explainability.dataSignal
          ) ?? recommendation.explainability.dataSignal,
        methodology:
          sanitizeExplainabilityText(
            recommendation.explainability.methodology
          ) ?? recommendation.explainability.methodology,
        supportingMetrics: recommendation.explainability.supportingMetrics?.map(
          metric => ({
            ...metric,
            value: sanitizeMetricValue(metric.value),
          })
        ),
      }
    : undefined;

  return {
    ...recommendation,
    reason:
      sanitizeExplainabilityText(recommendation.reason) ?? recommendation.reason,
    explainability,
  };
}

/**
 * Apply tier gating to recommendations
 * - First N recommendations are unlocked (based on tier)
 * - Remaining are locked with requiredTier set
 */
function applyTierGating(
  recommendations: SimplifiedRecommendation[],
  maxUnlocked: number
): SimplifiedRecommendation[] {
  // Sort by priority first to ensure most important are unlocked
  const sorted = [...recommendations].sort(
    (a, b) => (a.priority ?? 99) - (b.priority ?? 99)
  );

  return sorted.map((rec, index) => {
    // -1 means unlimited (Pro/Enterprise)
    const isLocked = maxUnlocked !== -1 && index >= maxUnlocked;

    // Determine required tier based on position
    let requiredTier: "free" | "essentials" | "pro" = "free";
    if (index >= 1) requiredTier = "essentials"; // 2nd+ recommendation
    if (index >= 3) requiredTier = "pro"; // 4th+ recommendation

    return {
      ...rec,
      locked: isLocked,
      requiredTier: isLocked ? requiredTier : undefined,
      // Redact details for locked recommendations
      ...(isLocked
        ? {
            reason: "Upgrade to unlock this recommendation",
            estimatedImpact: "Upgrade to see impact",
            explainability: undefined,
            action: undefined,
          }
        : {}),
    };
  });
}

/**
 * Get the turbo recommendation (highest priority)
 * Per spec: "One recommendation at a time" for prominent display
 */
function getTurboRecommendation(
  recommendations: SimplifiedRecommendation[]
): SimplifiedRecommendation | undefined {
  if (recommendations.length === 0) return undefined;
  const sorted = [...recommendations].sort(
    (a, b) => (a.priority ?? 99) - (b.priority ?? 99)
  );
  return sorted[0];
}

/**
 * Generate LLM-enhanced narrative for forecast explanation
 * Per Multi-LLM Spec Call C: Enhance deterministic forecasts with natural language
 */
async function generateLlmNarrative(
  orgId: string,
  userId: string,
  forecast: SimplifiedForecastBlock,
  recommendations: SimplifiedRecommendation[],
  onboardingContext: OnboardingContext,
  logger: Logger
): Promise<string | null> {
  try {
    const orchestrator = getLlmOrchestrator();

    // Build forecasts array for LLM (DeterministicForecast type)
    const forecasts: Array<{
      platform: string;
      horizonDays: number;
      kpis: { spend: number };
      confidence: number;
    }> = [];
    if (forecast.sevenDay.value !== undefined) {
      forecasts.push({
        platform: "aggregate",
        horizonDays: 7,
        kpis: { spend: forecast.sevenDay.value },
        confidence: forecast.confidence ?? 0.5,
      });
    }
    if (forecast.thirtyDay.value !== undefined) {
      forecasts.push({
        platform: "aggregate",
        horizonDays: 30,
        kpis: { spend: forecast.thirtyDay.value },
        confidence: forecast.confidence ?? 0.5,
      });
    }

    // Note: recommendations param omitted as it requires DeterministicRecommendation type
    // which is more complex than SimplifiedRecommendation
    const result = await orchestrator.getForecastNarrative({
      org: {
        orgId,
        userId,
        tier: "simplified",
      },
      business: {
        industryTags: onboardingContext.industry
          ? [onboardingContext.industry]
          : undefined,
        goals: onboardingContext.primaryGoal
          ? [
              onboardingContext.primaryGoal as
                | "store_visits"
                | "lead_generation"
                | "brand_awareness"
                | "ecommerce_sales"
                | "booked_calls"
                | "pipeline_growth"
                | "lower_cpa"
                | "higher_roas",
            ]
          : undefined,
      },
      forecasts,
    });

    // Combine intro and items into a narrative string
    const narrative = result.intro || "";
    logger.info("Generated LLM forecast narrative", {
      context: { orgId, narrativeLength: narrative.length },
    });
    return narrative || null;
  } catch (error) {
    // LLM narrative is optional enhancement - don't fail the request
    logger.warn(
      "Failed to generate LLM narrative, using deterministic explanation",
      { context: { error } }
    );
    return null;
  }
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const logger = createLogger();
  logger.setContext("route", "pages/api/dashboard/simplified-data");

  try {
    const { orgId, userId } = await authenticateApiRequest(req);

    // Stale-While-Revalidate cache check
    // - Fresh (< 60s): Return cached immediately
    // - Stale (60s-300s): Return cached, trigger background refresh
    // - Expired (> 300s): Wait for fresh data
    const skipCache = req.query.refresh === "true";
    let triggerBackgroundRefresh = false;

    if (!skipCache && isRedisAvailable()) {
      const cached = await cacheGet<CachedDashboardData>(
        orgId,
        "dashboard-simplified",
        {} // No additional params - response is per-org
      );

      if (cached.data) {
        const ageSeconds = (Date.now() - cached.data.cachedAt) / 1000;
        const isStale = ageSeconds > SWR_STALE_TTL;
        const isExpired = ageSeconds > SWR_MAX_TTL;

        if (!isExpired) {
          // Data is usable - return immediately
          logger.info("Returning cached simplified dashboard data", {
            context: {
              orgId,
              latencyMs: cached.latencyMs,
              age: Math.round(ageSeconds),
              stale: isStale,
            },
          });

          res.setHeader("X-Cache", isStale ? "STALE" : "HIT");
          res.setHeader("X-Cache-Age", `${Math.round(ageSeconds)}s`);
          res.setHeader("X-Cache-Latency", `${cached.latencyMs}ms`);
          // Browser caching - shorter for cached responses
          res.setHeader(
            "Cache-Control",
            "private, max-age=30, stale-while-revalidate=120"
          );

          if (isStale) {
            // Trigger background refresh after sending response
            // We'll do this by making a self-request with refresh=true
            res.setHeader("X-Cache-Revalidating", "true");
            triggerBackgroundRefresh = true;
          }

          // Send cached response immediately
          res.status(200).json(cached.data.payload);

          // Trigger background refresh if stale (fire-and-forget)
          if (triggerBackgroundRefresh) {
            setImmediate(() => {
              const refreshUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/dashboard/simplified-data?refresh=true`;
              fetch(refreshUrl, {
                method: "GET",
                headers: {
                  Cookie: req.headers.cookie || "",
                  Authorization: req.headers.authorization || "",
                },
              }).catch(err => {
                logger.warn("Background SWR refresh failed", {
                  context: { orgId, error: err },
                });
              });
            });
          }
          return;
        }
        // Data is expired - fall through to compute fresh
        logger.info("Cache expired, computing fresh data", {
          context: { orgId, age: Math.round(ageSeconds) },
        });
      }
    }

    res.setHeader("X-Cache", skipCache ? "BYPASS" : "MISS");

    // Run onboarding context fetch in parallel with main data query
    // This saves ~50-100ms by not waiting sequentially
    const onboardingContextPromise = getOnboardingContext(orgId);

    const dbRows = await withPgClient(async client => {
      // Combined query: Get max date from either table in a single round-trip
      // This replaces 2 sequential queries with 1
      const latestDate = await client.query<{ max_date: string | null }>(
        `SELECT COALESCE(
          (SELECT MAX(date) FROM normalized_metrics_unified WHERE org_id = $1),
          (SELECT MAX(day) FROM facts_daily WHERE org_id = $1)
        ) AS max_date`,
        [orgId]
      );
      const maxDate = latestDate.rows[0]?.max_date ?? null;

      const windowAnchor = maxDate ?? new Date().toISOString().slice(0, 10);

      const result = await client.query<{
        date: string;
        spend: number;
        impressions: number;
        clicks: number;
        conversions: number;
        revenue: number;
      }>(
        `SELECT date,
                COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value END), 0) AS spend,
                COALESCE(SUM(CASE WHEN metric_type = 'impressions' THEN metric_value END), 0) AS impressions,
                COALESCE(SUM(CASE WHEN metric_type = 'clicks' THEN metric_value END), 0) AS clicks,
                COALESCE(SUM(CASE WHEN metric_type = 'conversions' THEN metric_value END), 0) AS conversions,
                COALESCE(SUM(CASE WHEN metric_type = 'revenue' THEN metric_value END), 0) AS revenue
           FROM normalized_metrics_unified
          WHERE org_id = $1
            AND date >= $2::date - INTERVAL '30 days'
            AND date <= $2::date
          GROUP BY date
          ORDER BY date ASC`,
        [orgId, windowAnchor]
      );
      if (result.rows.length > 0) {
        return result.rows;
      }

      const fallback = await client.query<{
        date: string;
        spend: number;
        impressions: number;
        clicks: number;
        conversions: number;
        revenue: number;
      }>(
        `SELECT day as date,
                COALESCE(SUM(spend), 0) AS spend,
                COALESCE(SUM(impressions), 0) AS impressions,
                COALESCE(SUM(clicks), 0) AS clicks,
                COALESCE(SUM(conversions), 0) AS conversions,
                COALESCE(SUM(revenue), 0) AS revenue
           FROM facts_daily
          WHERE org_id = $1
            AND day >= $2::date - INTERVAL '30 days'
            AND day <= $2::date
          GROUP BY day
          ORDER BY day ASC`,
        [orgId, windowAnchor]
      );
      return fallback.rows;
    });

    const data: RawCSVRow[] = dbRows.map(row => ({
      Date: row.date,
      Spend: row.spend,
      Impressions: row.impressions,
      Clicks: row.clicks,
      Conversions: row.conversions,
      Revenue: row.revenue,
    }));

    // Calculate data readiness
    const uniqueDates = new Set(dbRows.map(row => row.date));
    const dataPointsAvailable = uniqueDates.size;
    const isReady = dataPointsAvailable >= MIN_DAYS_FOR_FORECASTING;

    const getReadinessMessage = (days: number): string => {
      if (days === 0) return "Connect your data sources to enable forecasting";
      if (days < MIN_DAYS_FOR_FORECASTING) {
        const remaining = MIN_DAYS_FOR_FORECASTING - days;
        return `Need ${remaining} more day${remaining === 1 ? "" : "s"} of data for reliable forecasts`;
      }
      return "Your forecasts are based on sufficient historical data";
    };

    const fallbackForecast: SimplifiedForecastBlock = {
      sevenDay: { metric: "spend", projection: "N/A", trend: "neutral" },
      thirtyDay: { metric: "spend", projection: "N/A", trend: "neutral" },
      explanation: isReady
        ? "Generating forecasts..."
        : "Not enough data to generate reliable forecasts yet",
      isReady,
      readinessMessage: getReadinessMessage(dataPointsAvailable),
      dataPointsAvailable,
      minDataPointsRequired: MIN_DAYS_FOR_FORECASTING,
    };

    const fallback: SimplifiedDashboardData = {
      performanceSummary: {
        traffic: { value: "N/A", change: "0%", changeType: "neutral" },
        costEfficiency: {
          status: "unknown",
          details: "No simplified data available yet",
        },
        roiForecast: { value: "N/A", period: "7d" },
        focusToday: "Add data to see insights",
      },
      forecastBlock: fallbackForecast,
      recommendations: [],
    };

    if (data.length === 0) {
      return res.status(200).json({
        ok: true,
        data: fallback,
        message: "No data available for your organization.",
      });
    }

    const reportOutput = await runReportGeneration(
      data,
      "My Organization", // Client name can be dynamic, or a placeholder for simplified view
      undefined, // No analyst notes for this simple endpoint
      true, // Enable forecasting for simplified view
      "general", // Industry can be dynamic, or a placeholder
      "simplified", // Force simplified mode
      orgId,
      userId,
      logger
    );

    // Build forecast block with readiness info
    const baseForecast =
      reportOutput.simplified_report?.forecastBlock ?? fallbackForecast;
    const forecastWithReadiness: SimplifiedForecastBlock = {
      ...baseForecast,
      isReady,
      readinessMessage: getReadinessMessage(dataPointsAvailable),
      dataPointsAvailable,
      minDataPointsRequired: MIN_DAYS_FOR_FORECASTING,
      // Calculate confidence based on data availability (simple heuristic)
      confidence: isReady
        ? Math.min(
            95,
            50 + (dataPointsAvailable - MIN_DAYS_FOR_FORECASTING) * 3
          )
        : Math.round((dataPointsAvailable / MIN_DAYS_FOR_FORECASTING) * 40),
    };

    // Refresh external signals in background (async, don't block response)
    // Await the parallel promise we started earlier
    const onboardingContext = await onboardingContextPromise;
    refreshExternalSignals(orgId, {
      industry: onboardingContext.industry,
    }).catch(err => {
      logger.warn("Failed to refresh external signals:", {
        context: { error: err },
      });
    });

    // Get external signals for forecasting context
    let externalSignalsContext: {
      seasonalityFactor: number;
      events: string[];
    } = {
      seasonalityFactor: 1.0,
      events: [],
    };
    try {
      externalSignalsContext = await getSignalsForForecasting(
        orgId,
        new Date().toISOString().slice(0, 10)
      );
    } catch (err) {
      logger.warn("Failed to get external signals for forecasting:", {
        context: { error: err },
      });
    }

    // Store forecast snapshot for accuracy tracking (async, don't block response)
    if (isReady && forecastWithReadiness.sevenDay.projection !== "N/A") {
      storeForecastSnapshot(orgId, forecastWithReadiness, logger).catch(err => {
        logger.error("Failed to store forecast snapshot:", err);
      });
    }

    // Generate recommendations with explainability
    const metrics = calculateMetrics(dbRows);
    const recommendations = await generateRecommendations(
      metrics,
      onboardingContext,
      logger
    );

    // Store recommendations for history tracking (async, don't block response)
    if (recommendations.length > 0) {
      storeRecommendations(orgId, recommendations, logger).catch(err => {
        logger.warn("Failed to store recommendations:", {
          context: { error: err },
        });
      });
    }

    // Use generated recommendations if available, otherwise fall back to report output
    const finalRecommendations =
      recommendations.length > 0
        ? recommendations
        : (reportOutput.simplified_report?.recommendations ??
          fallback.recommendations);
    const sanitizedRecommendations = finalRecommendations.map(
      sanitizeRecommendation
    );

    // Apply tier gating to recommendations
    const orgLimits = await getOrgLimits(orgId);
    const gatedRecommendations = applyTierGating(
      sanitizedRecommendations,
      orgLimits.maxRecommendationsUnlocked
    );

    // Add external signals context to forecast explanation
    if (
      externalSignalsContext.events.length > 0 &&
      forecastWithReadiness.explanation
    ) {
      forecastWithReadiness.explanation += ` Note: ${externalSignalsContext.events.join(", ")} may impact these forecasts.`;
    }

    // Generate LLM-enhanced narrative for forecast (optional enhancement)
    // Per Multi-LLM Spec: Call C enhances deterministic forecasts with natural language
    if (isReady && forecastWithReadiness.sevenDay.projection !== "N/A") {
      const llmNarrative = await generateLlmNarrative(
        orgId,
        userId,
        forecastWithReadiness,
        finalRecommendations,
        onboardingContext,
        logger
      );
      if (llmNarrative) {
        // Replace deterministic explanation with LLM narrative
        forecastWithReadiness.explanation = llmNarrative;
      }
    }

    // Load external signals for context chips display
    let contextSignals: ContextSignal[] = [];
    try {
      const today = new Date().toISOString().slice(0, 10);
      const storedSignals = await loadExternalSignals(orgId, {
        startDate: today,
        endDate: today,
        limit: 10,
      });

      contextSignals = storedSignals.map((signal): ContextSignal => {
        // Determine impact based on signal value
        let impact: "positive" | "negative" | "neutral" = "neutral";
        if (signal.signalValue > 1.1) impact = "positive";
        else if (signal.signalValue < 0.9) impact = "negative";

        // Generate user-friendly label
        let label = "";
        let type: ContextSignal["type"] = "trend";
        let details = "";

        switch (signal.signalType) {
          case "seasonality":
            type = "seasonality";
            const event = signal.metadata?.event as string | undefined;
            if (event) {
              label = event;
              details = `Expected ${Math.round((signal.signalValue - 1) * 100)}% impact`;
            } else if (signal.category === "weekend") {
              label = "Weekend pattern";
            } else if (signal.category === "month_end") {
              label = "Month-end push";
              impact = "positive";
            } else if (signal.category === "holiday") {
              label = "Holiday period";
            } else if (signal.category === "retail_peak") {
              label = "Retail peak";
              impact = "positive";
            } else if (signal.category === "summer_slowdown") {
              label = "Summer slowdown";
              impact = "negative";
            } else {
              label = signal.category || "Seasonal factor";
            }
            break;

          case "fred":
            type = "economic";
            if (signal.category === "cpi") {
              label = `Inflation ${signal.signalValue.toFixed(1)}%`;
            } else if (signal.category === "consumer_sentiment") {
              const sentiment =
                signal.signalValue >= 70
                  ? "strong"
                  : signal.signalValue >= 50
                    ? "moderate"
                    : "weak";
              label = `Consumer sentiment: ${sentiment}`;
              impact =
                signal.signalValue >= 60
                  ? "positive"
                  : signal.signalValue < 50
                    ? "negative"
                    : "neutral";
            } else if (signal.category === "unemployment") {
              label = `Unemployment ${signal.signalValue.toFixed(1)}%`;
              impact =
                signal.signalValue < 4
                  ? "positive"
                  : signal.signalValue > 5
                    ? "negative"
                    : "neutral";
            } else {
              label = `Economic: ${signal.category}`;
            }
            break;

          case "google_trends":
            type = "trend";
            if (signal.signalValue > 1.1) {
              label = "Search interest rising";
              impact = "positive";
            } else if (signal.signalValue < 0.9) {
              label = "Search interest declining";
              impact = "negative";
            } else {
              label = "Search interest stable";
            }
            break;

          default:
            label = signal.category || signal.signalType;
        }

        return { type, label, impact, details };
      });
    } catch (err) {
      logger.warn("Failed to load context signals:", {
        context: { error: err },
      });
    }

    // Generate turbo recommendation and weekly tips (use unlocked recommendations only)
    const unlockedRecommendations = gatedRecommendations.filter(r => !r.locked);
    const turboRecommendation = getTurboRecommendation(unlockedRecommendations);
    const weeklyTips = generateWeeklyTips(unlockedRecommendations);

    const merged: SimplifiedDashboardData = {
      performanceSummary:
        reportOutput.simplified_report?.performanceSummary ??
        fallback.performanceSummary,
      forecastBlock: forecastWithReadiness,
      recommendations: gatedRecommendations,
      contextSignals: contextSignals.length > 0 ? contextSignals : undefined,
      turboRecommendation,
      weeklyTips: weeklyTips.length > 0 ? weeklyTips : undefined,
    };

    const responsePayload = { ok: true, data: merged };

    // Cache the successful response with timestamp for SWR (fire-and-forget)
    const cachedData: CachedDashboardData = {
      payload: responsePayload,
      cachedAt: Date.now(),
    };
    cacheSet(
      orgId,
      "dashboard-simplified",
      {},
      cachedData,
      { ttl: SWR_MAX_TTL } // Use max TTL for Redis expiry
    ).catch(err => {
      logger.warn("Failed to cache simplified dashboard data", {
        context: { orgId, error: err },
      });
    });

    // Add browser caching headers (shorter than server cache to ensure freshness)
    res.setHeader(
      "Cache-Control",
      "private, max-age=30, stale-while-revalidate=120"
    );
    res.status(200).json(responsePayload);
  } catch (error) {
    logger.error(
      "Error fetching simplified dashboard data:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
