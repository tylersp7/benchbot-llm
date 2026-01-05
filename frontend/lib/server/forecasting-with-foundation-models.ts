/**
 * BenchBot Forecasting Service with Foundation Models Integration
 *
 * REASONING:
 * Extends forecasting service with TimeGPT and Chronos support for ultra-short series.
 * Maintains complete backward compatibility while adding new capabilities.
 *
 * DESIGN DECISIONS:
 * - Automatic fallback hierarchy: Foundation Models → Transfer Learning → Traditional
 * - Feature flag controlled (FOUNDATION_MODELS_ENABLED)
 * - Cost-aware provider selection
 * - Transparent to existing API consumers
 */

import type { CSVRow as _CSVRow } from "../type-guards";
import type {
  TrendProjection,
  ForecastingResult,
  ForecastingGenerateOptions,
} from "../forecasting";
import { ForecastingServiceWithTransferLearning } from "./forecasting-with-transfer-learning";
import {
  foundationModelManager,
  shouldUseFoundationModels,
} from "./foundation-models/manager";
import type { ForecastOutput } from "./foundation-models/base";

// ============================================================================
// Enhanced Forecasting Service with Foundation Models
// ============================================================================

export class ForecastingServiceWithFoundationModels extends ForecastingServiceWithTransferLearning {
  private foundationModelsEnabled: boolean;
  private readonly foundationMetricMap: Record<string, string>;

  constructor() {
    super();

    // Check if foundation models enabled
    const devMode = process.env.FORECAST_DEV_MODE === "true";
    this.foundationModelsEnabled =
      devMode || process.env.FOUNDATION_MODELS_ENABLED === "true";

    this.foundationMetricMap = {
      spend: "spend",
      impressions: "impressions",
      clicks: "clicks",
      conversions: "conversions",
      leads: "leads",
    };
  }

  /**
   * Generate forecast with foundation model support
   *
   * LOGIC FLOW:
   * 1. Extract time series data
   * 2. For each metric:
   *    a. If <10 points → Try foundation models
   *    b. If 10-30 points → Try transfer learning
   *    c. If >30 points → Use traditional methods
   * 3. Blend and validate results
   * 4. Return comprehensive forecasting result
   */
  override async generateForecast(
    orgId: string,
    industry: string = "general",
    geo: string = "global",
    periods: string[] = ["7_day", "14_day", "30_day"],
    options: ForecastingGenerateOptions = {}
  ): Promise<ForecastingResult> {
    const metricsData = await this.fetchNormalizedMetrics(orgId, options);
    const allProjections: TrendProjection[] = [];

    // Process each metric
    for (const [metricName, data] of Object.entries(metricsData)) {
      const foundationMetric = this.normalizeMetricForFoundation(metricName);

      const metricProjections = await this.generateMetricProjections(
        metricName,
        foundationMetric,
        data,
        periods,
        industry,
        options
      );

      allProjections.push(...metricProjections);
    }

    // Generate industry benchmarks
    const industryBenchmarks = await this.generateIndustryBenchmarks(
      metricsData,
      industry,
      geo
    );

    // Generate insights
    const forecastInsights = this.generateForecastInsights(
      allProjections,
      industryBenchmarks
    );

    // Identify danger zones and opportunities
    const dangerZones = this.identifyDangerZones(allProjections);
    const growthOpportunities = this.identifyGrowthOpportunities(
      allProjections,
      industryBenchmarks
    );

    // Determine overall trend
    const overallTrend = this.determineOverallTrend(allProjections);

    return {
      trend_projections: allProjections,
      industry_benchmarks: industryBenchmarks,
      forecast_insights: forecastInsights,
      danger_zones: dangerZones,
      growth_opportunities: growthOpportunities,
      overall_trend: overallTrend,
    };
  }

  /**
   * Generate projections for a single metric
   *
   * STRATEGY:
   * - <10 points: Foundation models (TimeGPT/Chronos)
   * - 10-30 points: Transfer learning
   * - >30 points: Traditional methods
   */
  private async generateMetricProjections(
    metricName: string,
    foundationMetric: string | null,
    data: number[],
    periods: string[],
    industry: string,
    options: ForecastingGenerateOptions
  ): Promise<TrendProjection[]> {
    const projections: TrendProjection[] = [];
    const { orgId, campaignId } = options;

    for (const period of periods) {
      const [periodToken] = period.split("_");
      const parsedHorizon = Number.parseInt(periodToken ?? "", 10);
      const horizon =
        Number.isFinite(parsedHorizon) && parsedHorizon > 0
          ? parsedHorizon
          : data.length;

      // Try foundation models for ultra-short series
      if (
        this.foundationModelsEnabled &&
        foundationMetric !== null &&
        shouldUseFoundationModels(data.length) &&
        orgId &&
        campaignId
      ) {
        try {
          const fmMetric = foundationMetric as string;
          const fmProjection = await this.generateFoundationModelProjection(
            metricName,
            fmMetric,
            data,
            period,
            horizon,
            orgId,
            campaignId
          );

          if (fmProjection) {
            projections.push(fmProjection);
            continue; // Successfully used foundation model
          }
        } catch (error) {
          console.warn(
            `Foundation model failed for ${metricName}, falling back:`,
            error
          );
          // Continue to fallback options
        }
      }

      // Fall back to traditional forecasting (includes transfer learning)
      const traditionalProjection = await this.generateTraditionalProjection(
        metricName,
        data,
        period,
        horizon,
        industry,
        options
      );

      projections.push(traditionalProjection);
    }

    return projections;
  }

  /**
   * Generate forecast using foundation models (TimeGPT/Chronos)
   */
  private async generateFoundationModelProjection(
    metricName: string,
    foundationMetric: string,
    data: number[],
    period: string,
    horizon: number,
    orgId: string,
    campaignId: string
  ): Promise<TrendProjection | null> {
    // Select best provider
    const provider = await foundationModelManager.selectProvider(
      data.length,
      orgId
    );

    if (!provider) {
      return null; // No provider available
    }

    // Generate forecast
    const fmOutput: ForecastOutput = await provider.forecast(
      {
        series: data,
        horizon,
        frequency: "D",
        level: [80, 90],
      },
      orgId,
      campaignId,
      foundationMetric
    );

    // Convert to TrendProjection format
    return this.convertFoundationModelOutput(
      fmOutput,
      metricName,
      period,
      data
    );
  }

  /**
   * Generate traditional forecast (transfer learning or statistical)
   */
  private async generateTraditionalProjection(
    metricName: string,
    data: number[],
    period: string,
    _horizon: number,
    _industry: string,
    options: ForecastingGenerateOptions = {}
  ): Promise<TrendProjection> {
    const {
      orgId: _orgId,
      campaignId: _campaignId,
      channel: _channel,
    } = options;
    void _orgId;
    void _campaignId;
    void _channel;

    // Use parent class logic (transfer learning + traditional)
    const metricsData = { [metricName]: data };
    const traditionalProjections = this.generateTrendProjections(metricsData, [
      period,
    ]);

    const [firstProjection] = traditionalProjections;
    if (!firstProjection) {
      throw new Error(
        `Failed to generate traditional projection for metric ${metricName}`
      );
    }

    return firstProjection;
  }

  /**
   * Normalize metric names to supported foundation-model identifiers
   */
  private normalizeMetricForFoundation(metricName: string): string | null {
    const key = metricName.toLowerCase();
    const mapped = this.foundationMetricMap[key];

    if (mapped) {
      return mapped;
    }

    if (process.env.FORECAST_DEV_MODE === "true") {
      return key;
    }

    return null;
  }

  /**
   * Convert foundation model output to TrendProjection format
   */
  private convertFoundationModelOutput(
    fmOutput: ForecastOutput,
    metricName: string,
    period: string,
    historicalData: number[]
  ): TrendProjection {
    const recentAvg =
      historicalData
        .slice(-Math.min(7, historicalData.length))
        .reduce((sum, val) => sum + val, 0) /
      Math.min(7, historicalData.length);

    const projectedAvg =
      fmOutput.predictions.reduce((sum, val) => sum + val, 0) /
      fmOutput.predictions.length;

    const growthRate =
      recentAvg > 0 ? ((projectedAvg - recentAvg) / recentAvg) * 100 : 0;

    const trendDirection =
      growthRate > 5 ? "increasing" : growthRate < -5 ? "decreasing" : "stable";

    // Extract confidence intervals (use 80% CI if available)
    const ciLevel80 = fmOutput.confidenceIntervals?.find(ci => ci.level === 80);

    const foundationDiagnostics: NonNullable<
      TrendProjection["diagnostics"]
    >["foundationModel"] = {
      provider: fmOutput.metadata.provider,
      latencyMs: fmOutput.metadata.latencyMs,
      cacheHit: fmOutput.metadata.cacheHit,
    };

    if (typeof fmOutput.metadata.costUsd === "number") {
      foundationDiagnostics.costUsd = fmOutput.metadata.costUsd;
    }

    if (fmOutput.metadata.modelVersion) {
      foundationDiagnostics.modelVersion = fmOutput.metadata.modelVersion;
    }

    if (typeof fmOutput.metadata.tokensUsed === "number") {
      foundationDiagnostics.tokensUsed = fmOutput.metadata.tokensUsed;
    }

    const quantiles = ciLevel80
      ? {
          p10: ciLevel80.lower,
          p50: ciLevel80.median,
          p90: ciLevel80.upper,
        }
      : undefined;

    return {
      metric_name: metricName,
      period,
      method: `foundation_model_${fmOutput.metadata.provider}`,
      projected_values: fmOutput.predictions,
      confidence: this.estimateConfidenceFromCI(
        fmOutput.predictions,
        ciLevel80?.lower || fmOutput.predictions,
        ciLevel80?.upper || fmOutput.predictions
      ),
      trend_direction: trendDirection,
      growth_rate: growthRate,
      ...(quantiles ? { quantiles } : {}),
      diagnostics: {
        foundationModel: foundationDiagnostics,
      },
    };
  }

  /**
   * Estimate confidence score from confidence intervals
   */
  private estimateConfidenceFromCI(
    predictions: number[],
    lower: number[],
    upper: number[]
  ): number {
    // Narrow intervals = higher confidence
    const avgWidth =
      predictions.reduce((sum, pred, idx) => {
        const lowerBound = lower[idx] ?? pred;
        const upperBound = upper[idx] ?? pred;
        const width = upperBound - lowerBound;
        const relativeWidth = pred > 0 ? width / pred : width;
        return sum + relativeWidth;
      }, 0) / Math.max(1, predictions.length);

    // Convert relative width to confidence score (0-1)
    // Width of 0.2 (20%) → 0.9 confidence
    // Width of 1.0 (100%) → 0.5 confidence
    const confidence = Math.max(0.3, Math.min(0.95, 1 - avgWidth / 2));
    return confidence;
  }
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create forecasting service with foundation model support
 *
 * USAGE:
 * const service = createForecastingService();
 * const forecast = await service.generateForecast(csvData, industry, periods, {
 *   orgId: 'org_123',
 *   campaignId: 'campaign_456',
 *   channel: 'google_ads'
 * });
 */
export function createForecastingService(): ForecastingServiceWithFoundationModels {
  return new ForecastingServiceWithFoundationModels();
}

/**
 * Check if foundation models are enabled
 */
export function isFoundationModelsEnabled(): boolean {
  return process.env.FOUNDATION_MODELS_ENABLED === "true";
}

/**
 * Get foundation model manager instance
 */
export function getFoundationModelManager() {
  return foundationModelManager;
}
