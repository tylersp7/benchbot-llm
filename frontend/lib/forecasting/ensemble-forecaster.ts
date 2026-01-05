/**
 * Ensemble Forecaster
 *
 * REASONING:
 * Combines predictions from multiple forecasting models (ARIMA, LSTM, Prophet)
 * using weighted averaging based on historical accuracy and confidence scores.
 *
 * Ensemble methods typically outperform individual models by:
 * - Reducing variance and model-specific biases
 * - Capturing different patterns (linear vs non-linear, short vs long-term)
 * - Providing more robust uncertainty estimates
 */

import { ARIMAPredictor } from "./arima-predictor";
import { LSTMPredictor } from "./lstm-predictor";
import { ProphetPredictor } from "./prophet-predictor";
import { computeMAPE } from "../accuracy-metrics";

export interface ModelWeight {
  arima: number;
  lstm: number;
  prophet: number;
}

export interface EnsemblePrediction {
  values: number[];
  confidence: number;
  confidenceIntervals: { lower: number[]; upper: number[] };
  modelContributions: {
    arima: { values: number[]; confidence: number; weight: number };
    lstm: { values: number[]; confidence: number; weight: number };
    prophet: { values: number[]; confidence: number; weight: number };
  };
  mape?: number;
}

export interface EnsembleConfig {
  useARIMA: boolean;
  useLSTM: boolean;
  useProphet: boolean;
  weightingStrategy: "equal" | "confidence" | "accuracy" | "adaptive";
  minConfidenceThreshold: number;
}

export class EnsembleForecaster {
  private arimaPredictor: ARIMAPredictor;
  private lstmPredictor: LSTMPredictor;
  private prophetPredictor: ProphetPredictor;
  private config: EnsembleConfig;
  private historicalAccuracy: Map<string, number[]>;

  constructor(config: Partial<EnsembleConfig> = {}) {
    this.config = {
      useARIMA: config.useARIMA ?? true,
      useLSTM: config.useLSTM ?? true,
      useProphet: config.useProphet ?? true,
      weightingStrategy: config.weightingStrategy ?? "adaptive",
      minConfidenceThreshold: config.minConfidenceThreshold ?? 0.1,
    };

    this.arimaPredictor = new ARIMAPredictor();
    this.lstmPredictor = new LSTMPredictor();
    this.prophetPredictor = new ProphetPredictor();
    this.historicalAccuracy = new Map();
  }

  /**
   * Generate ensemble forecast
   * @param dates Array of dates corresponding to data points
   * @param values Historical data values
   * @param periods Number of periods to forecast
   */
  async predict(
    dates: Date[],
    values: number[],
    periods: number
  ): Promise<EnsemblePrediction> {
    const modelResults: {
      name: string;
      values: number[];
      confidence: number;
      mape?: number;
    }[] = [];

    // Get predictions from each enabled model
    if (this.config.useARIMA) {
      const arima = this.arimaPredictor.predict(values, periods);
      modelResults.push({
        name: "arima",
        values: arima.values,
        confidence: arima.confidence,
        mape: arima.mape,
      });
    }

    if (this.config.useLSTM) {
      const lstm = await this.lstmPredictor.predict(values, periods);
      modelResults.push({
        name: "lstm",
        values: lstm.values,
        confidence: lstm.confidence,
      });
    }

    if (this.config.useProphet) {
      const prophet = this.prophetPredictor.predict(dates, values, periods);
      modelResults.push({
        name: "prophet",
        values: prophet.values,
        confidence: prophet.confidence,
        mape: prophet.mape,
      });
    }

    // Calculate weights
    const weights = this.calculateWeights(modelResults);

    // Combine predictions
    const ensembleValues = this.weightedAverage(
      modelResults.map(r => r.values),
      Object.values(weights)
    );

    // Calculate ensemble confidence
    const ensembleConfidence = this.calculateEnsembleConfidence(
      modelResults,
      weights
    );

    // Calculate confidence intervals
    const confidenceIntervals = this.calculateEnsembleIntervals(
      modelResults,
      weights,
      ensembleValues
    );

    // Calculate ensemble MAPE if we have holdout data
    const ensembleMape = this.estimateEnsembleMAPE(modelResults, weights);

    return {
      values: ensembleValues,
      confidence: ensembleConfidence,
      confidenceIntervals,
      modelContributions: {
        arima: {
          values: modelResults.find(r => r.name === "arima")?.values || [],
          confidence:
            modelResults.find(r => r.name === "arima")?.confidence || 0,
          weight: weights.arima,
        },
        lstm: {
          values: modelResults.find(r => r.name === "lstm")?.values || [],
          confidence:
            modelResults.find(r => r.name === "lstm")?.confidence || 0,
          weight: weights.lstm,
        },
        prophet: {
          values: modelResults.find(r => r.name === "prophet")?.values || [],
          confidence:
            modelResults.find(r => r.name === "prophet")?.confidence || 0,
          weight: weights.prophet,
        },
      },
      mape: ensembleMape,
    };
  }

  /**
   * Calculate model weights based on strategy
   */
  private calculateWeights(
    results: {
      name: string;
      values: number[];
      confidence: number;
      mape?: number;
    }[]
  ): ModelWeight {
    const weights: ModelWeight = { arima: 0, lstm: 0, prophet: 0 };
    const activeModels = results.filter(
      r => r.confidence >= this.config.minConfidenceThreshold
    );

    if (activeModels.length === 0) {
      // Fallback to equal weights if no model meets threshold
      const count = results.length;
      results.forEach(r => {
        weights[r.name as keyof ModelWeight] = 1 / count;
      });
      return weights;
    }

    switch (this.config.weightingStrategy) {
      case "equal":
        activeModels.forEach(r => {
          weights[r.name as keyof ModelWeight] = 1 / activeModels.length;
        });
        break;

      case "confidence":
        // Weight by confidence scores
        const totalConf = activeModels.reduce((s, r) => s + r.confidence, 0);
        activeModels.forEach(r => {
          weights[r.name as keyof ModelWeight] = r.confidence / totalConf;
        });
        break;

      case "accuracy":
        // Weight by inverse MAPE (lower MAPE = higher weight)
        const mapeScores = activeModels.map(r => {
          const mape = r.mape ?? 20; // Default 20% MAPE if unknown
          return 1 / (mape + 1); // Add 1 to avoid division by zero
        });
        const totalScore = mapeScores.reduce((s, m) => s + m, 0);
        activeModels.forEach((r, i) => {
          weights[r.name as keyof ModelWeight] = mapeScores[i] / totalScore;
        });
        break;

      case "adaptive":
      default:
        // Combine confidence and accuracy
        const combinedScores = activeModels.map(r => {
          const mape = r.mape ?? 20;
          const accuracyScore = 1 / (mape + 1);
          return r.confidence * 0.4 + accuracyScore * 10 * 0.6;
        });
        const totalCombined = combinedScores.reduce((s, c) => s + c, 0);
        activeModels.forEach((r, i) => {
          weights[r.name as keyof ModelWeight] =
            combinedScores[i] / (totalCombined || 1);
        });
        break;
    }

    return weights;
  }

  /**
   * Calculate weighted average of predictions
   */
  private weightedAverage(
    predictions: number[][],
    weights: number[]
  ): number[] {
    const periods = predictions[0]?.length || 0;
    const result: number[] = [];

    for (let i = 0; i < periods; i++) {
      let sum = 0;
      let weightSum = 0;

      predictions.forEach((pred, j) => {
        if (pred[i] !== undefined && weights[j] > 0) {
          sum += pred[i] * weights[j];
          weightSum += weights[j];
        }
      });

      result.push(weightSum > 0 ? sum / weightSum : 0);
    }

    return result;
  }

  /**
   * Calculate ensemble confidence
   */
  private calculateEnsembleConfidence(
    results: { name: string; values: number[]; confidence: number }[],
    weights: ModelWeight
  ): number {
    let weightedConf = 0;
    let totalWeight = 0;

    results.forEach(r => {
      const weight = weights[r.name as keyof ModelWeight];
      weightedConf += r.confidence * weight;
      totalWeight += weight;
    });

    // Ensemble confidence is weighted average, with a bonus for agreement
    const baseConf = totalWeight > 0 ? weightedConf / totalWeight : 0;

    // Calculate agreement bonus (if models agree, boost confidence)
    const agreementBonus = this.calculateModelAgreement(results) * 0.1;

    return Math.min(1, baseConf + agreementBonus);
  }

  /**
   * Calculate how much models agree (0 = no agreement, 1 = perfect agreement)
   */
  private calculateModelAgreement(
    results: { name: string; values: number[]; confidence: number }[]
  ): number {
    if (results.length < 2) return 1;

    const predictions = results.map(r => r.values);
    const periods = predictions[0]?.length || 0;
    let totalVariance = 0;
    let totalMean = 0;

    for (let i = 0; i < periods; i++) {
      const values = predictions.map(p => p[i]).filter(v => v !== undefined);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance =
        values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;

      totalVariance += variance;
      totalMean += mean;
    }

    const avgVariance = totalVariance / periods;
    const avgMean = totalMean / periods;

    // Coefficient of variation (lower = more agreement)
    const cv = avgMean > 0 ? Math.sqrt(avgVariance) / avgMean : 1;

    return Math.max(0, 1 - cv);
  }

  /**
   * Calculate ensemble confidence intervals
   */
  private calculateEnsembleIntervals(
    results: { name: string; values: number[] }[],
    weights: ModelWeight,
    ensembleValues: number[]
  ): { lower: number[]; upper: number[] } {
    const periods = ensembleValues.length;
    const lower: number[] = [];
    const upper: number[] = [];

    // Calculate prediction spread at each time point
    for (let i = 0; i < periods; i++) {
      const values = results.map(r => r.values[i]).filter(v => v !== undefined);
      const mean = ensembleValues[i];

      // Use standard deviation of model predictions as uncertainty
      const variance =
        values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
      const std = Math.sqrt(variance);

      // 95% confidence interval, widening with forecast horizon
      const horizonFactor = Math.sqrt(1 + i / periods);
      const interval = 1.96 * std * horizonFactor;

      lower.push(Math.max(0, mean - interval));
      upper.push(mean + interval);
    }

    return { lower, upper };
  }

  /**
   * Estimate ensemble MAPE from individual model MAPEs
   */
  private estimateEnsembleMAPE(
    results: { name: string; mape?: number }[],
    weights: ModelWeight
  ): number | undefined {
    const mapes = results
      .filter(r => r.mape !== undefined)
      .map(r => ({
        mape: r.mape!,
        weight: weights[r.name as keyof ModelWeight],
      }));

    if (mapes.length === 0) return undefined;

    // Ensemble MAPE is typically lower than weighted average due to error cancellation
    const weightedMape =
      mapes.reduce((s, m) => s + m.mape * m.weight, 0) /
      mapes.reduce((s, m) => s + m.weight, 0);

    // Apply ensemble improvement factor (typically 10-20% improvement)
    return weightedMape * 0.85;
  }

  /**
   * Update model weights based on actual vs predicted performance
   */
  updateAccuracy(
    modelName: string,
    actual: number[],
    predicted: number[]
  ): void {
    const mape = computeMAPE(actual, predicted);
    // Only record valid MAPE values
    if (mape === null) return;

    const history = this.historicalAccuracy.get(modelName) || [];
    history.push(mape);

    // Keep last 10 accuracy measurements
    if (history.length > 10) history.shift();

    this.historicalAccuracy.set(modelName, history);
  }

  /**
   * Get current model weights
   */
  getModelWeights(): ModelWeight {
    // Use historical accuracy if available
    const mockResults = [
      {
        name: "arima",
        values: [],
        confidence: this.getAverageAccuracy("arima") || 0.7,
      },
      {
        name: "lstm",
        values: [],
        confidence: this.getAverageAccuracy("lstm") || 0.75,
      },
      {
        name: "prophet",
        values: [],
        confidence: this.getAverageAccuracy("prophet") || 0.8,
      },
    ];
    return this.calculateWeights(mockResults);
  }

  private getAverageAccuracy(modelName: string): number | null {
    const history = this.historicalAccuracy.get(modelName);
    if (!history || history.length === 0) return null;

    const avgMape = history.reduce((a, b) => a + b, 0) / history.length;
    return 1 - avgMape / 100; // Convert MAPE to accuracy
  }
}
