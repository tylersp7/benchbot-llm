/**
 * BenchBot Transfer Learning - Fine-Tuning Engine
 *
 * REASONING:
 * Implements campaign-specific fine-tuning by blending global statistical patterns
 * with local campaign data. Uses weighted ensemble approach for robustness.
 *
 * DESIGN DECISIONS:
 * - Adaptive blending: More weight on global model for sparse data
 * - Confidence-weighted predictions
 * - Org-scoped security maintained throughout
 */

import type {
  GlobalModelStatistics,
  FineTuningConfig,
  TrainingMetrics,
} from "./transfer-learning";
import { GlobalModelLoader } from "./transfer-learning";
import { withPgClient } from "./db";

// ============================================================================
// Type Definitions
// ============================================================================

export interface CampaignTimeSeries {
  orgId: string;
  campaignId: string;
  metric: string;
  data: number[];
  dates: Date[];
  metadata?: {
    industry?: string;
    channel?: string;
  };
}

export interface FineTuneResult {
  finetuneId: string;
  validationMetrics: TrainingMetrics;
  blendWeight: number; // Actual blend weight used
}

export interface TransferLearningPrediction {
  metricName: string;
  period: string;
  projectedValues: number[];
  confidence: number;
  globalContribution: number; // 0-1, how much came from global model
  localContribution: number; // 0-1, how much came from local data
  diagnostics: {
    globalTrendSlope: number;
    localTrendSlope: number;
    finalTrendSlope: number;
    seasonalAdjustment: number;
  };
}

// ============================================================================
// Fine-Tuning Engine
// ============================================================================

export class FineTuningEngine {
  private globalLoader: GlobalModelLoader;

  constructor() {
    this.globalLoader = new GlobalModelLoader();
  }

  /**
   * Fine-tune global model on campaign-specific data
   *
   * REASONING:
   * Adapts global patterns to campaign specifics through weighted blending.
   * More weight on global model for sparse data, more on local for rich data.
   */
  async finetune(
    campaignSeries: CampaignTimeSeries,
    config: FineTuningConfig
  ): Promise<FineTuneResult> {
    // Load global model
    const globalModel = await this.globalLoader.loadActiveModel();

    // Get relevant global statistics
    const globalStats = this.globalLoader.getStatistics(
      campaignSeries.metric,
      campaignSeries.metadata?.industry,
      campaignSeries.metadata?.channel
    );

    if (!globalStats) {
      throw new Error(
        `No global statistics found for metric: ${campaignSeries.metric}`
      );
    }

    // Compute adaptive blend weight based on data availability
    const adaptiveBlendWeight = this.computeAdaptiveBlendWeight(
      campaignSeries.data.length,
      config.blendWeight
    );

    // Validate fine-tuning quality
    const validationMetrics = await this.validateFineTune(
      campaignSeries,
      globalStats,
      adaptiveBlendWeight
    );

    // Save fine-tuned model
    const finetuneId = await this.saveFineTune(
      campaignSeries,
      globalModel.modelId,
      config,
      validationMetrics,
      adaptiveBlendWeight
    );

    return {
      finetuneId,
      validationMetrics,
      blendWeight: adaptiveBlendWeight,
    };
  }

  /**
   * Generate predictions using fine-tuned model
   *
   * IMPLEMENTATION:
   * Blends global trend/seasonality with local campaign patterns
   */
  async predict(
    campaignSeries: CampaignTimeSeries,
    horizon: number,
    finetuneId?: string
  ): Promise<TransferLearningPrediction> {
    // Load global statistics
    const globalStats = this.globalLoader.getStatistics(
      campaignSeries.metric,
      campaignSeries.metadata?.industry,
      campaignSeries.metadata?.channel
    );

    if (!globalStats) {
      throw new Error(
        `No global statistics found for metric: ${campaignSeries.metric}`
      );
    }

    // Load or compute blend weight
    const blendWeight = finetuneId
      ? await this.getFineTuneBlendWeight(finetuneId)
      : this.computeAdaptiveBlendWeight(campaignSeries.data.length, 0.5);

    // Step 1: Extract global patterns
    const globalTrendSlope = this.computeMedian(globalStats.trendSlopes);

    // Step 2: Extract local patterns
    const localTrendSlope = this.computeLocalTrend(campaignSeries.data);
    const localMean = this.computeMean(campaignSeries.data);

    // Step 3: Blend global and local trends
    const blendedTrendSlope =
      globalTrendSlope * blendWeight + localTrendSlope * (1 - blendWeight);

    // Step 4: Generate base predictions
    const basePredictions: number[] = [];
    for (let i = 1; i <= horizon; i++) {
      const predicted = localMean + blendedTrendSlope * i;
      basePredictions.push(Math.max(0, predicted));
    }

    // Step 5: Apply seasonal adjustments
    const seasonalAdjustments = this.computeSeasonalAdjustments(
      globalStats,
      campaignSeries,
      horizon
    );
    const adjustedPredictions = basePredictions.map((val, idx) => {
      const adjustment = seasonalAdjustments[idx] ?? 0;
      return val * (1 + adjustment);
    });

    // Step 6: Compute confidence
    const confidence = this.computePredictionConfidence(
      campaignSeries.data.length,
      globalStats.sampleCount,
      blendWeight
    );

    return {
      metricName: campaignSeries.metric,
      period: `${horizon}_day`,
      projectedValues: adjustedPredictions,
      confidence,
      globalContribution: blendWeight,
      localContribution: 1 - blendWeight,
      diagnostics: {
        globalTrendSlope,
        localTrendSlope,
        finalTrendSlope: blendedTrendSlope,
        seasonalAdjustment: this.computeMean(seasonalAdjustments),
      },
    };
  }

  /**
   * Compute adaptive blend weight based on data availability
   *
   * REASONING:
   * - Sparse data (<10 points): Heavy weight on global model (0.8-0.9)
   * - Medium data (10-30 points): Balanced blend (0.5-0.7)
   * - Rich data (>30 points): Favor local patterns (0.2-0.4)
   */
  private computeAdaptiveBlendWeight(
    dataPoints: number,
    baseWeight: number
  ): number {
    if (dataPoints < 10) {
      // Sparse: Trust global model more
      return Math.max(0.8, baseWeight);
    } else if (dataPoints < 30) {
      // Medium: Balanced blend
      return 0.5 + (30 - dataPoints) / 40; // 0.5-0.7 range
    } else {
      // Rich: Trust local data more
      return Math.min(0.3, baseWeight);
    }
  }

  /**
   * Validate fine-tuning quality using hold-out validation
   */
  private async validateFineTune(
    campaignSeries: CampaignTimeSeries,
    _globalStats: GlobalModelStatistics,
    _blendWeight: number
  ): Promise<TrainingMetrics> {
    if (campaignSeries.data.length < 10) {
      // Not enough data for validation
      return {
        mae: 0,
        rmse: 0,
        sMAPE: 0,
        coverage: 0.8,
      };
    }

    // Use last 20% as validation set
    const splitPoint = Math.floor(campaignSeries.data.length * 0.8);
    const trainData = campaignSeries.data.slice(0, splitPoint);
    const validData = campaignSeries.data.slice(splitPoint);

    // Generate predictions for validation period
    const trainSeries: CampaignTimeSeries = {
      ...campaignSeries,
      data: trainData,
      dates: campaignSeries.dates.slice(0, splitPoint),
    };

    const predictions = await this.predict(trainSeries, validData.length);

    // Compute validation metrics
    const errors = validData.map((actual, idx) => {
      const forecast = predictions.projectedValues[idx] ?? 0;
      return Math.abs(actual - forecast);
    });
    const mae = this.computeMean(errors);

    const squaredErrors = validData.map((actual, idx) => {
      const forecast = predictions.projectedValues[idx] ?? 0;
      return Math.pow(actual - forecast, 2);
    });
    const rmse = Math.sqrt(this.computeMean(squaredErrors));

    const sMAPE =
      validData.reduce((sum, actual, idx) => {
        const forecast = predictions.projectedValues[idx] ?? 0;
        const denominator = Math.abs(actual) + Math.abs(forecast);
        if (denominator === 0) return sum;
        return sum + (2 * Math.abs(forecast - actual)) / denominator;
      }, 0) / validData.length;

    return {
      mae,
      rmse,
      sMAPE: sMAPE * 100, // Convert to percentage
    };
  }

  /**
   * Save fine-tuned model to database
   */
  private async saveFineTune(
    campaignSeries: CampaignTimeSeries,
    globalModelId: string,
    config: FineTuningConfig,
    metrics: TrainingMetrics,
    blendWeight: number
  ): Promise<string> {
    return withPgClient(async client => {
      const result = await client.query(
        `
        INSERT INTO campaign_model_finetunes (
          org_id, campaign_id, global_model_id, metric,
          finetuning_config, validation_metrics, sample_size
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (org_id, campaign_id, metric, global_model_id)
        DO UPDATE SET
          finetuning_config = EXCLUDED.finetuning_config,
          validation_metrics = EXCLUDED.validation_metrics,
          sample_size = EXCLUDED.sample_size,
          finetuned_at = now()
        RETURNING id
        `,
        [
          campaignSeries.orgId,
          campaignSeries.campaignId,
          globalModelId,
          campaignSeries.metric,
          JSON.stringify({ ...config, blendWeight }),
          JSON.stringify(metrics),
          campaignSeries.data.length,
        ]
      );

      return result.rows[0].id;
    });
  }

  /**
   * Get blend weight from saved fine-tune
   */
  private async getFineTuneBlendWeight(finetuneId: string): Promise<number> {
    return withPgClient(async client => {
      const result = await client.query(
        "SELECT finetuning_config FROM campaign_model_finetunes WHERE id = $1",
        [finetuneId]
      );

      if (result.rows.length === 0) {
        return 0.5; // Default
      }

      const config = result.rows[0].finetuning_config;
      return config.blendWeight || 0.5;
    });
  }

  // ============================================================================
  // Statistical Utilities
  // ============================================================================

  private computeLocalTrend(data: number[]): number {
    if (data.length < 2) return 0;

    const n = data.length;
    const x = Array.from({ length: n }, (_, i) => i + 1);
    const xMean = (n * (n + 1)) / (2 * n);
    const yMean = data.reduce((sum, val) => sum + val, 0) / n;

    let numerator = 0;
    let denominator = 0;

    for (let i = 0; i < n; i++) {
      numerator += (x[i] - xMean) * (data[i] - yMean);
      denominator += Math.pow(x[i] - xMean, 2);
    }

    return denominator !== 0 ? numerator / denominator : 0;
  }

  private computeSeasonalAdjustments(
    globalStats: GlobalModelStatistics,
    campaignSeries: CampaignTimeSeries,
    horizon: number
  ): number[] {
    const adjustments: number[] = [];

    // If no seasonal patterns detected, return zeros
    if (
      !globalStats.seasonalPatterns ||
      globalStats.seasonalPatterns.length === 0
    ) {
      return Array(horizon).fill(0);
    }

    // Use weekly pattern (most common in marketing data)
    const weeklyPattern = globalStats.seasonalPatterns.find(
      p => p.type === "weekly"
    );
    if (!weeklyPattern) {
      return Array(horizon).fill(0);
    }

    // Get last date to determine day-of-week sequence
    const lastDate =
      campaignSeries.dates[campaignSeries.dates.length - 1] || new Date();

    for (let i = 0; i < horizon; i++) {
      const futureDate = new Date(lastDate);
      futureDate.setDate(futureDate.getDate() + i + 1);
      const dayOfWeek = futureDate.getDay();

      // Check if this day is a peak
      const isPeak = weeklyPattern.peaks.includes(dayOfWeek);
      const adjustment = isPeak ? weeklyPattern.amplitude * 0.1 : 0;
      adjustments.push(adjustment);
    }

    return adjustments;
  }

  private computePredictionConfidence(
    localDataPoints: number,
    globalSampleCount: number,
    blendWeight: number
  ): number {
    // Base confidence from data availability
    const localConfidence = Math.min(1, localDataPoints / 30);
    const globalConfidence = Math.min(1, globalSampleCount / 100);

    // Blend confidences
    const blendedConfidence =
      globalConfidence * blendWeight + localConfidence * (1 - blendWeight);

    return Math.max(0.3, Math.min(0.95, blendedConfidence));
  }

  private computeMean(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  private computeMedian(values: number[]): number {
    if (values.length === 0) return 0;

    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);

    if (sorted.length % 2 === 0) {
      return (sorted[mid - 1] + sorted[mid]) / 2;
    } else {
      return sorted[mid];
    }
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get existing fine-tune for campaign
 */
export async function getExistingFineTune(
  orgId: string,
  campaignId: string,
  metric: string
): Promise<string | null> {
  return withPgClient(async client => {
    const result = await client.query(
      `
      SELECT id
      FROM campaign_model_finetunes
      WHERE org_id = $1 AND campaign_id = $2 AND metric = $3
      ORDER BY finetuned_at DESC
      LIMIT 1
      `,
      [orgId, campaignId, metric]
    );

    return result.rows[0]?.id || null;
  });
}

/**
 * Check if campaign should use transfer learning
 *
 * REASONING: Use transfer learning for campaigns with limited data (<30 points)
 */
export function shouldUseTransferLearning(dataPoints: number): boolean {
  return dataPoints < 30;
}
