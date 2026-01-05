/**
 * BenchBot Forecasting Service with Transfer Learning Integration
 *
 * REASONING:
 * Extends the existing forecasting service with transfer learning capabilities.
 * Maintains backward compatibility while adding enhanced accuracy for low-data campaigns.
 *
 * DESIGN DECISIONS:
 * - Automatic fallback to traditional methods if transfer learning unavailable
 * - Ensemble blending of transfer learning + traditional forecasts for robustness
 * - Feature flag controlled (FORECAST_TRANSFER_LEARNING env var)
 */

import type { CSVRow as _CSVRow } from "../type-guards";
import type {
  TrendProjection,
  ForecastingResult,
  ForecastingGenerateOptions,
} from "../forecasting";
import { ForecastingService } from "../forecasting";
import {
  FineTuningEngine,
  shouldUseTransferLearning,
} from "./transfer-learning-finetune";
import type { CampaignTimeSeries } from "./transfer-learning-finetune";

// ============================================================================
// Enhanced Forecasting Service
// ============================================================================

export class ForecastingServiceWithTransferLearning extends ForecastingService {
  private fineTuningEngine: FineTuningEngine | null = null;
  private transferLearningEnabled: boolean;

  constructor() {
    super();

    // Check if transfer learning is enabled via feature flag
    this.transferLearningEnabled =
      process.env.FORECAST_TRANSFER_LEARNING === "true" ||
      process.env.FORECAST_TRANSFER_LEARNING === "1";

    if (this.transferLearningEnabled) {
      this.fineTuningEngine = new FineTuningEngine();
    }
  }

  /**
   * Generate forecast with optional transfer learning enhancement
   *
   * LOGIC:
   * 1. Check data availability and transfer learning eligibility
   * 2. If eligible: Generate transfer learning predictions
   * 3. Always generate traditional forecasts as fallback
   * 4. Blend predictions for robustness (if both available)
   * 5. Return enhanced forecasting result
   */
  override async generateForecast(
    orgId: string,
    industry: string = "general",
    geo: string = "global",
    periods: string[] = ["7_day", "14_day", "30_day"],
    options: ForecastingGenerateOptions = {}
  ): Promise<ForecastingResult> {
    // Fetch time series data from the database
    const metricsData = await this.fetchNormalizedMetrics(orgId, options);

    // Generate traditional forecasts (always as fallback)
    const traditionalProjections = this.generateTrendProjections(
      metricsData,
      periods
    );

    // Try transfer learning if enabled and eligible
    let enhancedProjections: TrendProjection[] = traditionalProjections;

    if (this.fineTuningEngine && this.shouldUseTransferLearning(metricsData)) {
      try {
        const tlProjections = await this.generateTransferLearningProjections(
          metricsData,
          periods,
          industry,
          options
        );

        // Blend transfer learning with traditional for robustness
        enhancedProjections = this.blendProjections(
          tlProjections,
          traditionalProjections
        );
      } catch (error) {
        // Transfer learning failed, fall back to traditional
        console.error(
          "Transfer learning failed, using traditional forecasts:",
          error
        );
        enhancedProjections = traditionalProjections;
      }
    }

    // Generate industry benchmarks
    const industryBenchmarks = await this.generateIndustryBenchmarks(
      metricsData,
      industry
    );

    // Generate insights and recommendations
    const forecastInsights = this.generateForecastInsights(
      enhancedProjections,
      industryBenchmarks
    );

    // Identify danger zones and opportunities
    const dangerZones = this.identifyDangerZones(enhancedProjections);
    const growthOpportunities = this.identifyGrowthOpportunities(
      enhancedProjections,
      industryBenchmarks
    );

    // Determine overall trend
    const overallTrend = this.determineOverallTrend(enhancedProjections);

    return {
      trend_projections: enhancedProjections,
      industry_benchmarks: industryBenchmarks,
      forecast_insights: forecastInsights,
      danger_zones: dangerZones,
      growth_opportunities: growthOpportunities,
      overall_trend: overallTrend,
    };
  }

  /**
   * Check if transfer learning should be used for any metrics
   *
   * CRITERIA: At least one metric has <30 data points
   */
  private shouldUseTransferLearning(
    metricsData: Record<string, number[]>
  ): boolean {
    return Object.values(metricsData).some(data =>
      shouldUseTransferLearning(data.length)
    );
  }

  /**
   * Generate transfer learning enhanced projections
   */
  private async generateTransferLearningProjections(
    metricsData: Record<string, number[]>,
    periods: string[],
    industry: string,
    options: ForecastingGenerateOptions
  ): Promise<TrendProjection[]> {
    const { orgId, campaignId, channel } = options;

    if (!this.fineTuningEngine || !orgId || !campaignId) {
      throw new Error(
        "Transfer learning requires orgId and campaignId in options"
      );
    }

    const projections: TrendProjection[] = [];

    for (const [metricName, data] of Object.entries(metricsData)) {
      // Skip if too much data (traditional methods work well)
      if (!shouldUseTransferLearning(data.length)) {
        continue;
      }

      for (const period of periods) {
        const [periodToken] = period.split("_");
        const parsedHorizon = Number.parseInt(periodToken ?? "", 10);
        const horizon =
          Number.isFinite(parsedHorizon) && parsedHorizon > 0
            ? parsedHorizon
            : data.length;

        // Create campaign time series
        const metadataFields: CampaignTimeSeries["metadata"] = {};
        if (industry !== "general") {
          metadataFields.industry = industry;
        }
        if (channel) {
          metadataFields.channel = channel;
        }
        const metadata =
          Object.keys(metadataFields).length > 0 ? metadataFields : undefined;

        const campaignSeries: CampaignTimeSeries = {
          orgId,
          campaignId,
          metric: metricName,
          data,
          dates: this.generateDateSequence(data.length),
          ...(metadata ? { metadata } : {}),
        };

        try {
          // Generate prediction using transfer learning
          const tlPrediction = await this.fineTuningEngine.predict(
            campaignSeries,
            horizon
          );

          // Convert to TrendProjection format
          const projection: TrendProjection = {
            metric_name: metricName,
            period,
            method: "transfer_learning",
            projected_values: tlPrediction.projectedValues,
            confidence: tlPrediction.confidence,
            trend_direction: this.determineTrendDirection(
              data,
              tlPrediction.projectedValues
            ),
            growth_rate: this.calculateGrowthRate(
              data,
              tlPrediction.projectedValues
            ),
            diagnostics: {
              ...tlPrediction.diagnostics,
              transferLearning: {
                globalContribution: tlPrediction.globalContribution,
                localContribution: tlPrediction.localContribution,
              },
            },
          };

          projections.push(projection);
        } catch (error) {
          // Skip this metric if transfer learning fails
          console.warn(
            `Transfer learning failed for ${metricName}, skipping:`,
            error
          );
        }
      }
    }

    return projections;
  }

  /**
   * Blend transfer learning and traditional projections
   *
   * STRATEGY:
   * - Use TL projection if available and confidence is high
   * - Use traditional projection if TL unavailable
   * - Ensemble both if both available and confidence similar
   */
  private blendProjections(
    tlProjections: TrendProjection[],
    traditionalProjections: TrendProjection[]
  ): TrendProjection[] {
    const blended: TrendProjection[] = [];
    const tlMap = new Map<string, TrendProjection>();

    // Index TL projections by metric+period
    for (const proj of tlProjections) {
      const key = `${proj.metric_name}::${proj.period}`;
      tlMap.set(key, proj);
    }

    // Blend each traditional projection
    for (const tradProj of traditionalProjections) {
      const key = `${tradProj.metric_name}::${tradProj.period}`;
      const tlProj = tlMap.get(key);

      if (!tlProj) {
        // No TL available, use traditional
        blended.push(tradProj);
        continue;
      }

      // Check confidence difference
      const confidenceDiff = Math.abs(tlProj.confidence - tradProj.confidence);

      if (confidenceDiff > 0.2) {
        // Significant difference, use higher confidence
        blended.push(
          tlProj.confidence > tradProj.confidence ? tlProj : tradProj
        );
      } else {
        // Similar confidence, ensemble both
        const ensembled = this.ensembleProjections(tlProj, tradProj);
        blended.push(ensembled);
      }
    }

    return blended;
  }

  /**
   * Ensemble two projections with confidence weighting
   */
  private ensembleProjections(
    proj1: TrendProjection,
    proj2: TrendProjection
  ): TrendProjection {
    const totalConfidence = proj1.confidence + proj2.confidence;
    const weight1 = proj1.confidence / totalConfidence;
    const weight2 = proj2.confidence / totalConfidence;

    // Weighted average of projected values
    const ensembledValues = proj1.projected_values.map((val, idx) => {
      const val2 = proj2.projected_values[idx] || val;
      return val * weight1 + val2 * weight2;
    });

    // Ensemble growth rate
    const ensembledGrowthRate =
      proj1.growth_rate * weight1 + proj2.growth_rate * weight2;

    return {
      ...proj1,
      method: "ensemble",
      projected_values: ensembledValues,
      confidence: Math.max(proj1.confidence, proj2.confidence),
      growth_rate: ensembledGrowthRate,
      diagnostics: {
        ...proj1.diagnostics,
        ensemble: {
          method1: proj1.method,
          method2: proj2.method,
          weight1,
          weight2,
        },
      },
    };
  }

  /**
   * Generate date sequence for campaign data
   */
  private generateDateSequence(length: number): Date[] {
    const dates: Date[] = [];
    const today = new Date();

    for (let i = length - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      dates.push(date);
    }

    return dates;
  }
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create forecasting service with optional transfer learning
 *
 * USAGE:
 * const service = createForecastingService();
 * const forecast = await service.generateForecast(csvData, industry, periods, {
 *   orgId: 'org_123',
 *   campaignId: 'campaign_456',
 *   channel: 'google_ads'
 * });
 */
export function createForecastingService(): ForecastingServiceWithTransferLearning {
  return new ForecastingServiceWithTransferLearning();
}

/**
 * Check if transfer learning is enabled
 */
export function isTransferLearningEnabled(): boolean {
  return (
    process.env.FORECAST_TRANSFER_LEARNING === "true" ||
    process.env.FORECAST_TRANSFER_LEARNING === "1"
  );
}
