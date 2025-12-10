/**
 * BenchBot Forecasting System - TypeScript Implementation
 *
 * REASONING:
 * Ported from Python backend to provide client-side forecasting capabilities
 * without requiring backend infrastructure. Focuses on core algorithms that
 * provide strategic "what to do next" insights.
 *
 * DESIGN DECISIONS:
 * - Moving average predictor for trend-based forecasting
 * - Linear regression for statistical predictions
 * - Industry benchmarking with static JSON data
 * - Confidence scoring based on historical variance
 */

import type { CSVRow } from "./type-guards";
import { withPgClient } from "@/lib/server/db";

export interface TrendProjection {
  metric_name: string;
  period: string; // "7_day", "14_day", "30_day"
  method: string; // "moving_average", "linear_regression"
  projected_values: number[];
  confidence: number;
  trend_direction: "increasing" | "decreasing" | "stable";
  growth_rate: number; // percentage change
  quantiles?: {
    p10: number[];
    p50: number[];
    p90: number[];
  };
  backtest?: {
    mae?: number;
    sMAPE?: number;
    coverage?: number;
  };
  diagnostics?: {
    residualStd?: number;
    changePoints?: number[];
    anomalies?: number[];
    seasonalAdjustment?: number;
    intervalScaleApplied?: number;
    foundationModel?: {
      provider: string;
      modelVersion?: string;
      latencyMs?: number;
      costUsd?: number;
      cacheHit?: boolean;
      tokensUsed?: number;
    };
    transferLearning?: {
      seasonalAdjustment?: number;
      globalContribution?: number;
      localContribution?: number;
    };
    ensemble?: {
      method1: string;
      method2: string;
      weight1: number;
      weight2: number;
    };
  };
}

export interface IndustryBenchmark {
  metric_name: string;
  industry: string;
  current_value: number;
  percentile: number; // 0-100, where user ranks
  benchmark_data: {
    p25: number;
    p50: number;
    p75: number;
    p90: number;
  };
  performance_assessment:
    | "excellent"
    | "good"
    | "average"
    | "needs_improvement";
  recommendations: string[];
}

export interface ForecastInsight {
  type: "opportunity" | "warning" | "trend";
  title: string;
  description: string;
  metrics_involved: string[];
  confidence: number;
  recommended_actions: string[];
  time_horizon: "immediate" | "short_term" | "mid_term";
}

export interface ForecastingResult {
  trend_projections: TrendProjection[];
  industry_benchmarks: IndustryBenchmark[];
  forecast_insights: ForecastInsight[];
  danger_zones: string[];
  growth_opportunities: string[];
  overall_trend: "positive" | "negative" | "stable";
}

export interface ForecastingGenerateOptions {
  orgId?: string;
  campaignId?: string;
  channel?: string;
}

interface BacktestStats {
  residualStd: number;
  mae: number;
  sMAPE: number;
  coverage: number;
}

/**
 * Moving Average Predictor
 *
 * REASONING:
 * Simple but effective algorithm for trend-based forecasting.
 * Works well with marketing data that often has clear trends.
 */
class MovingAveragePredictor {
  private windowSize: number;

  constructor(windowSize: number = 7) {
    this.windowSize = windowSize;
  }

  predict(
    data: number[],
    periods: number
  ): { values: number[]; confidence: number } {
    if (data.length === 0) {
      return {
        values: Array(periods).fill(0),
        confidence: 0.1,
      };
    }

    if (data.length < this.windowSize) {
      // Not enough data, use simple average
      const avg =
        data.reduce((sum, val) => sum + val, 0) / Math.max(1, data.length);
      return {
        values: Array(periods).fill(avg),
        confidence: 0.3, // Low confidence due to insufficient data
      };
    }

    // Calculate recent mean and trend
    const recentData = data.slice(-this.windowSize);
    const recentMean =
      recentData.reduce((sum, val) => sum + val, 0) / recentData.length;

    // Calculate trend using linear regression on recent window
    const trend = this.calculateTrend(recentData);

    // Generate projections
    const projections: number[] = [];
    for (let i = 1; i <= periods; i++) {
      const projected = recentMean + trend * i;
      projections.push(Math.max(0, projected)); // Ensure non-negative values
    }

    // Calculate confidence based on historical variance
    const confidence = this.calculateConfidence(data, recentMean);

    return { values: projections, confidence };
  }

  private calculateTrend(data: number[]): number {
    const n = data.length;
    const xSum = (n * (n + 1)) / 2; // Sum of 1,2,3,...,n
    const ySum = data.reduce((sum, val) => sum + val, 0);
    const xySum = data.reduce((sum, val, idx) => sum + val * (idx + 1), 0);
    const xxSum = (n * (n + 1) * (2 * n + 1)) / 6; // Sum of squares
    const denominator = n * xxSum - xSum * xSum;
    if (denominator === 0) {
      return 0;
    }
    const slope = (n * xySum - xSum * ySum) / denominator;
    return slope || 0;
  }

  private calculateConfidence(data: number[], mean: number): number {
    if (data.length < 2) return 0.3;

    // Calculate coefficient of variation (CV)
    const variance =
      data.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / data.length;
    const stdDev = Math.sqrt(variance);
    const cv = mean > 0 ? stdDev / mean : 1;

    // Convert CV to confidence (lower variance = higher confidence)
    // CV of 0.1 = 90% confidence, CV of 0.5 = 50% confidence, etc.
    const confidence = Math.max(0.1, Math.min(0.95, 1 - cv));
    return confidence;
  }
}

/**
 * Linear Regression Predictor
 *
 * REASONING:
 * Statistical approach for detecting linear trends in marketing data.
 * Provides R-squared confidence measure.
 */
class LinearRegressionPredictor {
  predict(
    data: number[],
    periods: number
  ): { values: number[]; confidence: number } {
    if (data.length < 3) {
      return new MovingAveragePredictor().predict(data, periods);
    }

    const n = data.length;
    const x = Array.from({ length: n }, (_, i) => i + 1);
    const y = data;

    // Calculate regression coefficients
    const xMean = x.reduce((sum, val) => sum + val, 0) / n;
    const yMean = y.reduce((sum, val) => sum + val, 0) / n;

    let numerator = 0;
    let denominator = 0;

    for (let i = 0; i < n; i++) {
      const xVal = x[i]!;
      const yVal = y[i]!;
      numerator += (xVal - xMean) * (yVal - yMean);
      denominator += Math.pow(xVal - xMean, 2);
    }

    const slope = denominator !== 0 ? numerator / denominator : 0;
    const intercept = yMean - slope * xMean;

    // Generate projections
    const projections: number[] = [];
    for (let i = 1; i <= periods; i++) {
      const futureX = n + i;
      const projected = intercept + slope * futureX;
      projections.push(Math.max(0, projected));
    }

    // Calculate R-squared for confidence
    const confidence = this.calculateRSquared(y, x, slope, intercept);

    return { values: projections, confidence };
  }

  private calculateRSquared(
    y: number[],
    x: number[],
    slope: number,
    intercept: number
  ): number {
    const yMean = y.reduce((sum, val) => sum + val, 0) / y.length;

    let totalSumSquares = 0;
    let residualSumSquares = 0;

    for (let i = 0; i < y.length; i++) {
      const xVal = x[i]!;
      const yVal = y[i]!;
      const predicted = intercept + slope * xVal;
      totalSumSquares += Math.pow(yVal - yMean, 2);
      residualSumSquares += Math.pow(yVal - predicted, 2);
    }

    const rSquared =
      totalSumSquares > 0 ? 1 - residualSumSquares / totalSumSquares : 0;
    return Math.max(0, Math.min(1, rSquared));
  }
}

/**
 * Main Forecasting Service
 *
 * REASONING:
 * Orchestrates all forecasting algorithms and provides unified interface.
 * Automatically selects best algorithm based on data characteristics.
 */
export class ForecastingService {
  private movingAveragePredictor: MovingAveragePredictor;
  private linearRegressionPredictor: LinearRegressionPredictor;

  constructor() {
    this.movingAveragePredictor = new MovingAveragePredictor();
    this.linearRegressionPredictor = new LinearRegressionPredictor();
  }

  /**
   * Generate comprehensive forecasting analysis for CSV data
   *
   * DESIGN DECISIONS:
   * - Focus on key marketing metrics: CTR, CVR, CPA, Spend, Conversions
   * - Provide 7, 14, and 30-day projections
   * - Automatic algorithm selection based on data quality
   * - Industry benchmarking for performance context
   */
  async generateForecast(
    orgId: string,
    industry: string = "general",
    geo: string = "global",
    periods: string[] = ["7_day", "14_day", "30_day"],
    options: ForecastingGenerateOptions = {}
  ): Promise<ForecastingResult> {
    const { campaignId, channel } = options;
    void campaignId;
    void channel;

    // Fetch time series data for key metrics from the database
    const metricsData = await this.fetchNormalizedMetrics(orgId, options);

    // Generate trend projections
    const trendProjections = this.generateTrendProjections(
      metricsData,
      periods
    );

    // Generate industry benchmarks
    const industryBenchmarks = await this.generateIndustryBenchmarks(
      metricsData,
      industry,
      geo
    );

    // Generate insights and recommendations
    const forecastInsights = this.generateForecastInsights(
      trendProjections,
      industryBenchmarks
    );

    // Identify danger zones and opportunities
    const dangerZones = this.identifyDangerZones(trendProjections);
    const growthOpportunities = this.identifyGrowthOpportunities(
      trendProjections,
      industryBenchmarks
    );

    // Determine overall trend
    const overallTrend = this.determineOverallTrend(trendProjections);

    return {
      trend_projections: trendProjections,
      industry_benchmarks: industryBenchmarks,
      forecast_insights: forecastInsights,
      danger_zones: dangerZones,
      growth_opportunities: growthOpportunities,
      overall_trend: overallTrend,
    };
  }

  protected async fetchNormalizedMetrics(
    orgId: string,
    options: ForecastingGenerateOptions = {}
  ): Promise<Record<string, number[]>> {
    const { campaignId, channel } = options;
    return withPgClient(async client => {
      const queryParts: string[] = [];
      const queryValues: (string | number)[] = [orgId];

      if (campaignId) {
        queryValues.push(campaignId);
        queryParts.push(`campaign = $${queryValues.length}`);
      }
      if (channel) {
        queryValues.push(channel);
        queryParts.push(`channel = $${queryValues.length}`);
      }

      const whereClause = queryParts.length ? `AND ${queryParts.join(" AND ")}` : "";

      const result = await client.query<{ metric_type: string; metric_value: number }>(
        `SELECT metric_type, metric_value
           FROM normalized_metrics_unified
          WHERE org_id = $1 ${whereClause}
          ORDER BY date ASC`,
        queryValues
      );

      const metricsData: Record<string, number[]> = {};
      for (const row of result.rows) {
        if (!metricsData[row.metric_type]) {
          metricsData[row.metric_type] = [];
        }
        metricsData[row.metric_type]!.push(row.metric_value);
      }
      return metricsData;
    });
  }

  protected extractMetricsTimeSeries(
    csvData: CSVRow[]
  ): Record<string, number[]> {
    const metricsData: Record<string, number[]> = {};

    // Key metrics to forecast
    const targetMetrics = [
      "CTR",
      "CVR",
      "CPA",
      "Spend",
      "Conversions",
      "Clicks",
      "Impressions",
    ];

    for (const metric of targetMetrics) {
      const values: number[] = [];

      for (const row of csvData) {
        const raw = row[metric];
        const parsed =
          typeof raw === "number"
            ? raw
            : typeof raw === "string"
              ? Number.parseFloat(raw.replace(/,/g, ""))
              : NaN;

        if (Number.isFinite(parsed) && parsed >= 0) {
          values.push(parsed);
        }
      }

      if (values.length > 0) {
        metricsData[metric] = values;
      }
    }

    return metricsData;
  }

  protected generateTrendProjections(
    metricsData: Record<string, number[]>,
    periods: string[]
  ): TrendProjection[] {
    const projections: TrendProjection[] = [];

    for (const [metricName, data] of Object.entries(metricsData)) {
      for (const period of periods) {
        const [periodToken] = period.split("_");
        const parsedPeriods = Number.parseInt(periodToken ?? "", 10);
        const horizon = Number.isFinite(parsedPeriods) && parsedPeriods > 0 ? parsedPeriods : Math.max(1, data.length);

        // Select best predictor based on data characteristics
        const predictor = this.selectBestPredictor(data);
        const prediction = predictor.predict(data, horizon);

        const values = prediction.values ?? [];
        const trendDirection = this.determineTrendDirection(
          data,
          values
        );
        const growthRate = this.calculateGrowthRate(data, values);
        const backtestStats = this.computeBacktestStats(
          data,
          predictor,
          horizon
        );
        const quantiles = this.computeQuantiles(
          metricName,
          data,
          values,
          backtestStats
        );
        const changePoints = this.detectChangePoints(data, backtestStats);
        const anomalies = this.detectAnomalies(data, backtestStats);

        const projection: TrendProjection = {
          metric_name: metricName,
          period,
          method:
            predictor instanceof MovingAveragePredictor
              ? "moving_average"
              : "linear_regression",
          projected_values: values,
          confidence: Number.isFinite(prediction.confidence)
            ? Math.max(0, Math.min(1, prediction.confidence))
            : 0,
          trend_direction: trendDirection,
          growth_rate: Number.isFinite(growthRate) ? growthRate : 0,
          quantiles,
        };

        if (backtestStats) {
          projection.backtest = {
            mae: backtestStats.mae,
            sMAPE: backtestStats.sMAPE,
            coverage: backtestStats.coverage,
          };
        }

        const diagnostics: TrendProjection["diagnostics"] = {};
        if (backtestStats?.residualStd !== undefined) {
          diagnostics.residualStd = backtestStats.residualStd;
        }
        if (changePoints.length > 0) {
          diagnostics.changePoints = changePoints;
        }
        if (anomalies.length > 0) {
          diagnostics.anomalies = anomalies;
        }
        if (Object.keys(diagnostics).length > 0) {
          projection.diagnostics = diagnostics;
        }

        projections.push(projection);
      }
    }

    return projections;
  }

  private computeBacktestStats(
    data: number[],
    predictor: MovingAveragePredictor | LinearRegressionPredictor,
    horizon: number
  ): BacktestStats | null {
    if (data.length < 6) {
      return null;
    }

    const evaluationWindow = Math.min(
      Math.max(horizon, 5),
      Math.max(0, data.length - 3)
    );
    if (evaluationWindow <= 0) {
      return null;
    }

    const startIndex = data.length - evaluationWindow;
    const residuals: number[] = [];
    const actuals: number[] = [];
    const predictions: number[] = [];

    for (let index = startIndex; index < data.length; index += 1) {
      const history = data.slice(0, index);
      if (history.length < 3) {
        continue;
      }
      const forecastValues = predictor.predict(history, 1).values;
      const forecast = forecastValues[0] ?? history[history.length - 1] ?? 0;
      const actual = data[index] ?? 0;
      predictions.push(forecast);
      actuals.push(actual);
      residuals.push(actual - forecast);
    }

    if (actuals.length === 0) {
      return null;
    }

    const mae =
      residuals.reduce((sum, value) => sum + Math.abs(value), 0) /
      actuals.length;

    const sMAPE =
      actuals.reduce((sum, actual, idx) => {
        const forecast = predictions[idx] ?? 0;
        const denominator = Math.abs(actual) + Math.abs(forecast);
        if (denominator === 0) {
          return sum;
        }
        return sum + (2 * Math.abs(forecast - actual)) / denominator;
      }, 0) / actuals.length;

    const residualStd = this.calculateStd(residuals);
    const zScore = 1.2815515655446004; // q10 / q90 bounds

    const coverageHits = actuals.reduce((count, actual, idx) => {
      const forecast = predictions[idx] ?? 0;
      const lower = forecast - zScore * residualStd;
      const upper = forecast + zScore * residualStd;
      if (actual >= lower && actual <= upper) {
        return count + 1;
      }
      return count;
    }, 0);

    const coverage = coverageHits / actuals.length;

    return {
      residualStd: residualStd || 0,
      mae,
      sMAPE,
      coverage,
    };
  }

  private computeQuantiles(
    metricName: string,
    historical: number[],
    predictions: number[],
    backtestStats: BacktestStats | null
  ): { p10: number[]; p50: number[]; p90: number[] } {
    const zScore = 1.2815515655446004;
    const recentWindow = historical.slice(-Math.min(28, historical.length));
    const baselineStd = this.calculateStd(recentWindow);
    const residualStd =
      (backtestStats?.residualStd ?? 0) > 0
        ? (backtestStats?.residualStd ?? 0)
        : baselineStd ||
          (predictions.length > 0 ? Math.abs(predictions[0] ?? 0) * 0.05 : 0.1);

    const clamp = (value: number) => this.clampForecast(metricName, value);

    const p50 = predictions.map(value => Number(clamp(value).toFixed(3)));
    const p10 = predictions.map(value =>
      Number(clamp(value - zScore * residualStd).toFixed(3))
    );
    const p90 = predictions.map(value =>
      Number(clamp(value + zScore * residualStd).toFixed(3))
    );

    return { p10, p50, p90 };
  }

  private detectChangePoints(
    data: number[],
    backtestStats: BacktestStats | null
  ): number[] {
    if (data.length < 8) {
      return [];
    }

    const recent = data.slice(-4);
    const prior = data.slice(-8, -4);
    const priorAverage = this.average(prior);
    const recentAverage = this.average(recent);

    if (Math.abs(priorAverage) < 1e-6) {
      return [];
    }

    const relativeShift =
      Math.abs(recentAverage - priorAverage) / Math.abs(priorAverage);
    if (relativeShift >= 0.2) {
      return [Math.max(0, data.length - 1)];
    }

    if (backtestStats && backtestStats.residualStd > 0) {
      const latest = data[data.length - 1] ?? recentAverage;
      const expected = recentAverage;
      if (Math.abs(latest - expected) > 2.5 * backtestStats.residualStd) {
        return [Math.max(0, data.length - 1)];
      }
    }

    return [];
  }

  private detectAnomalies(
    data: number[],
    backtestStats: BacktestStats | null
  ): number[] {
    if (!backtestStats || backtestStats.residualStd === 0 || data.length < 6) {
      return [];
    }

    const recentWindow = data.slice(-6);
    const mean = this.average(recentWindow);
    const latest = data[data.length - 1] ?? mean;
    if (Math.abs(latest - mean) > 3 * backtestStats.residualStd) {
      return [Math.max(0, data.length - 1)];
    }

    return [];
  }

  private clampForecast(metricName: string, value: number): number {
    const lowerBound = 0;
    let upperBound = Number.POSITIVE_INFINITY;

    if (["CTR", "CVR"].includes(metricName.toUpperCase())) {
      upperBound = 1;
    }

    if (metricName.toLowerCase().includes("rate")) {
      upperBound = 1;
    }

    const clamped = Math.max(lowerBound, Math.min(upperBound, value));
    return Number.isFinite(clamped) ? clamped : 0;
  }

  private calculateStd(values: number[]): number {
    if (!values.length) {
      return 0;
    }
    const mean = this.average(values);
    const variance =
      values.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) /
      values.length;
    return Math.sqrt(variance);
  }

  private average(values: number[]): number {
    if (!values.length) {
      return 0;
    }
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  private selectBestPredictor(
    data: number[]
  ): MovingAveragePredictor | LinearRegressionPredictor {
    if (data.length < 7) {
      return this.movingAveragePredictor;
    }

    // Test both predictors and select based on stability
    const horizon = Math.max(1, Math.min(7, data.length));
    const maResult = this.movingAveragePredictor.predict(data, horizon);
    const lrResult = this.linearRegressionPredictor.predict(data, horizon);

    // Prefer linear regression for stable trends, moving average for volatile data
    if (
      lrResult.confidence > 0.7 &&
      lrResult.confidence > maResult.confidence
    ) {
      return this.linearRegressionPredictor;
    }

    return this.movingAveragePredictor;
  }

  protected determineTrendDirection(
    historical: number[],
    projected: number[]
  ): "increasing" | "decreasing" | "stable" {
    if (historical.length === 0 || projected.length === 0) return "stable";

    const recentWindow = Math.min(7, historical.length);
    const recentAvg =
      historical.slice(-recentWindow).reduce((sum, val) => sum + val, 0) /
      recentWindow;
    const projectedAvg =
      projected.reduce((sum, val) => sum + val, 0) / projected.length;

    const base = Math.abs(recentAvg);
    if (base < 1e-6) {
      if (projectedAvg > recentAvg + 0.05) return "increasing";
      if (projectedAvg < recentAvg - 0.05) return "decreasing";
      return "stable";
    }

    const changePercent = ((projectedAvg - recentAvg) / base) * 100;

    if (changePercent > 5) return "increasing";
    if (changePercent < -5) return "decreasing";
    return "stable";
  }

  protected calculateGrowthRate(
    historical: number[],
    projected: number[]
  ): number {
    if (historical.length === 0 || projected.length === 0) return 0;

    const recentWindow = Math.min(7, historical.length);
    const recentAvg =
      historical.slice(-recentWindow).reduce((sum, val) => sum + val, 0) /
      recentWindow;
    const projectedAvg =
      projected.reduce((sum, val) => sum + val, 0) / projected.length;

    if (Math.abs(recentAvg) < 1e-6) return 0;
    return ((projectedAvg - recentAvg) / Math.abs(recentAvg)) * 100;
  }

  protected async generateIndustryBenchmarks(
    metricsData: Record<string, number[]>,
    industry: string,
    geo: string = "global"
  ): Promise<IndustryBenchmark[]> {
    const benchmarks: IndustryBenchmark[] = [];
    const industryData = await this.getIndustryBenchmarkData(industry, geo);

    for (const [metricName, data] of Object.entries(metricsData)) {
      if (data.length === 0) continue;

      const currentValue = data[data.length - 1] ?? 0; // Most recent value
      const benchmarkData = industryData[metricName];

      if (!benchmarkData) {
        continue;
      }

      const percentile = this.calculatePercentile(
        currentValue,
        benchmarkData
      );
      const performance = this.assessPerformance(percentile);
      const recommendations = this.getPerformanceRecommendations(
        metricName,
        performance,
        percentile
      );

      benchmarks.push({
        metric_name: metricName,
        industry,
        current_value: currentValue,
        percentile,
        benchmark_data: benchmarkData,
        performance_assessment: performance,
        recommendations,
      });
    }

    return benchmarks;
  }

  protected generateForecastInsights(
    projections: TrendProjection[],
    benchmarks: IndustryBenchmark[]
  ): ForecastInsight[] {
    const insights: ForecastInsight[] = [];

    // Analyze trend patterns
    const increasingMetrics = projections.filter(
      p => p.trend_direction === "increasing" && p.confidence > 0.6
    );
    const decreasingMetrics = projections.filter(
      p => p.trend_direction === "decreasing" && p.confidence > 0.6
    );

    if (increasingMetrics.length > 0) {
      insights.push({
        type: "opportunity",
        title: "Positive Growth Trends Detected",
        description: `${increasingMetrics.map(m => m.metric_name).join(", ")} showing upward trends with good confidence.`,
        metrics_involved: increasingMetrics.map(m => m.metric_name),
        confidence: Math.max(...increasingMetrics.map(m => m.confidence)),
        recommended_actions: [
          "Monitor these metrics closely for continued growth",
          "Consider increasing investment in successful channels",
          "Document winning strategies for replication",
        ],
        time_horizon: "immediate",
      });
    }

    if (decreasingMetrics.length > 0) {
      insights.push({
        type: "warning",
        title: "Declining Performance Alert",
        description: `${decreasingMetrics.map(m => m.metric_name).join(", ")} showing concerning downward trends.`,
        metrics_involved: decreasingMetrics.map(m => m.metric_name),
        confidence: Math.max(...decreasingMetrics.map(m => m.confidence)),
        recommended_actions: [
          "Investigate root causes of decline",
          "Review recent campaign changes",
          "Consider strategy adjustments or budget reallocation",
        ],
        time_horizon: "immediate",
      });
    }

    // Analyze benchmark performance
    const excellentPerformers = benchmarks.filter(
      b => b.performance_assessment === "excellent"
    );
    const underPerformers = benchmarks.filter(
      b => b.performance_assessment === "needs_improvement"
    );

    if (excellentPerformers.length > 0) {
      insights.push({
        type: "opportunity",
        title: "Industry-Leading Performance",
        description: `You're outperforming industry benchmarks in ${excellentPerformers.map(b => b.metric_name).join(", ")}.`,
        metrics_involved: excellentPerformers.map(b => b.metric_name),
        confidence: 0.9,
        recommended_actions: [
          "Share successful strategies across other channels",
          "Consider scaling successful campaigns",
          "Document best practices for team knowledge",
        ],
        time_horizon: "short_term",
      });
    }

    if (underPerformers.length > 0) {
      const metricsInvolved = underPerformers.map(b => b.metric_name);
      const uniqueRecommendations = Array.from(
        new Set(
          underPerformers.flatMap(benchmark =>
            this.getPerformanceRecommendations(
              benchmark.metric_name,
              benchmark.performance_assessment,
              benchmark.percentile
            )
          )
        )
      );

      insights.push({
        type: "warning",
        title: "Metrics Below Industry Benchmarks",
        description: `${metricsInvolved.join(", ")} currently trail industry peers (≤50th percentile).`,
        metrics_involved: metricsInvolved,
        confidence: 0.75,
        recommended_actions:
          uniqueRecommendations.length > 0
            ? uniqueRecommendations.slice(0, 5)
            : [
                "Audit funnel performance to identify bottlenecks",
                "Review creative and targeting against high performers",
                "Set up rapid experiments to close the gap",
              ],
        time_horizon: "short_term",
      });
    }

    return insights;
  }

  protected identifyDangerZones(projections: TrendProjection[]): string[] {
    const dangerZones: string[] = [];

    const criticalDeclines = projections.filter(
      p =>
        p.trend_direction === "decreasing" &&
        p.confidence > 0.7 &&
        Math.abs(p.growth_rate) > 15
    );

    for (const decline of criticalDeclines) {
      dangerZones.push(
        `${decline.metric_name} projected to decline ${Math.abs(decline.growth_rate).toFixed(1)}% over ${decline.period.replace("_", " ")}`
      );
    }

    return dangerZones;
  }

  protected identifyGrowthOpportunities(
    projections: TrendProjection[],
    benchmarks: IndustryBenchmark[]
  ): string[] {
    const opportunities: string[] = [];

    // High confidence growth projections
    const growthProjections = projections.filter(
      p =>
        p.trend_direction === "increasing" &&
        p.confidence > 0.7 &&
        p.growth_rate > 10
    );

    for (const growth of growthProjections) {
      opportunities.push(
        `${growth.metric_name} showing strong ${growth.growth_rate.toFixed(1)}% growth potential over ${growth.period.replace("_", " ")}`
      );
    }

    // Benchmark improvement opportunities
    const improvementOpportunities = benchmarks.filter(
      b => b.performance_assessment === "needs_improvement" && b.percentile < 50
    );

    for (const opp of improvementOpportunities) {
      opportunities.push(
        `${opp.metric_name} has significant room for improvement (currently ${opp.percentile}th percentile for your industry)`
      );
    }

    return opportunities;
  }

  protected determineOverallTrend(
    projections: TrendProjection[]
  ): "positive" | "negative" | "stable" {
    if (projections.length === 0) return "stable";

    const positiveSignals = projections.filter(
      p => p.trend_direction === "increasing" && p.confidence > 0.6
    ).length;
    const negativeSignals = projections.filter(
      p => p.trend_direction === "decreasing" && p.confidence > 0.6
    ).length;

    if (positiveSignals > negativeSignals) return "positive";
    if (negativeSignals > positiveSignals) return "negative";
    return "stable";
  }

  private async fetchIndustryBenchmarks(
    industry: string,
    geo: string
  ): Promise<Record<string, { p25: number; p50: number; p75: number; p90: number }>> {
    return withPgClient(async client => {
      const result = await client.query<{
        metric_type: string;
        p25: number;
        p50: number;
        p75: number;
        p90: number;
        average: number;
      }>(
        `SELECT metric_type, p25, p50, p75, p90, average
           FROM industry_benchmarks
          WHERE industry = $1 AND geo = $2`,
        [industry, geo]
      );

      const benchmarks: Record<string, { p25: number; p50: number; p75: number; p90: number }> = {};
      for (const row of result.rows) {
        benchmarks[row.metric_type] = {
          p25: row.p25,
          p50: row.p50,
          p75: row.p75,
          p90: row.p90,
        };
      }
      return benchmarks;
    });
  }

  private async getIndustryBenchmarkData(
    industry: string,
    geo: string
  ): Promise<Record<string, { p25: number; p50: number; p75: number; p90: number }>> {
    try {
      const dbBenchmarks = await this.fetchIndustryBenchmarks(industry, geo);
      if (Object.keys(dbBenchmarks).length > 0) {
        return dbBenchmarks;
      }
    } catch (error) {
      console.error("Failed to fetch dynamic industry benchmarks, falling back to static data:", error);
    }

    // Fallback to static data if database fetch fails or returns no data
    const benchmarkData: Record<
      string,
      Record<string, { p25: number; p50: number; p75: number; p90: number }>
    > = {
      b2b_saas: {
        CTR: { p25: 0.012, p50: 0.018, p75: 0.025, p90: 0.035 },
        CVR: { p25: 0.015, p50: 0.025, p75: 0.04, p90: 0.06 },
        CPA: { p25: 150, p50: 250, p75: 400, p90: 600 },
      },
      ecommerce: {
        CTR: { p25: 0.008, p50: 0.015, p75: 0.022, p90: 0.032 },
        CVR: { p25: 0.01, p50: 0.02, p75: 0.035, p90: 0.055 },
        CPA: { p25: 80, p50: 120, p75: 180, p90: 250 },
      },
      healthcare: {
        CTR: { p25: 0.01, p50: 0.016, p75: 0.024, p90: 0.034 },
        CVR: { p25: 0.012, p50: 0.022, p75: 0.038, p90: 0.058 },
        CPA: { p25: 200, p50: 350, p75: 500, p90: 750 },
      },
      real_estate: {
        CTR: { p25: 0.006, p50: 0.012, p75: 0.02, p90: 0.03 },
        CVR: { p25: 0.008, p50: 0.015, p75: 0.025, p90: 0.04 },
        CPA: { p25: 300, p50: 500, p75: 800, p90: 1200 },
      },
      professional_services: {
        CTR: { p25: 0.014, p50: 0.02, p75: 0.028, p90: 0.038 },
        CVR: { p25: 0.018, p50: 0.03, p75: 0.045, p90: 0.065 },
        CPA: { p25: 180, p50: 300, p75: 450, p90: 650 },
      },
    };

    const fallback = benchmarkData["b2b_saas"];
    if (!fallback) {
      throw new Error("Benchmark dataset missing default industry baseline");
    }
    return benchmarkData[industry] ?? fallback;
  }

  private calculatePercentile(
    value: number,
    benchmarkData: { p25: number; p50: number; p75: number; p90: number }
  ): number {
    if (value <= benchmarkData.p25) {
      return 25;
    }
    const span25 = benchmarkData.p50 - benchmarkData.p25;
    if (value <= benchmarkData.p50) {
      const ratio = span25 > 0 ? (value - benchmarkData.p25) / span25 : 0;
      return 25 + ratio * 25;
    }
    const span50 = benchmarkData.p75 - benchmarkData.p50;
    if (value <= benchmarkData.p75) {
      const ratio = span50 > 0 ? (value - benchmarkData.p50) / span50 : 0;
      return 50 + ratio * 25;
    }
    const span75 = benchmarkData.p90 - benchmarkData.p75;
    if (value <= benchmarkData.p90) {
      const ratio = span75 > 0 ? (value - benchmarkData.p75) / span75 : 0;
      return 75 + ratio * 15;
    }
    const base = benchmarkData.p90 !== 0 ? benchmarkData.p90 : 1;
    const score = 90 + Math.min(10, ((value - benchmarkData.p90) / base) * 10);
    return Math.max(0, Math.min(100, score));
  }

  private assessPerformance(
    percentile: number
  ): "excellent" | "good" | "average" | "needs_improvement" {
    if (percentile >= 75) return "excellent";
    if (percentile >= 50) return "good";
    if (percentile >= 25) return "average";
    return "needs_improvement";
  }

  private getPerformanceRecommendations(
    metricName: string,
    performance: string,
    percentile: number
  ): string[] {
    const recommendations: string[] = [];
    const roundedPercentile = Math.max(0, Math.round(percentile));

    if (performance === "needs_improvement") {
      recommendations.push(
        `Current performance sits near the ${roundedPercentile}th percentile — focus on closing the gap to peer benchmarks.`
      );
      switch (metricName) {
        case "CTR":
          recommendations.push(
            "Improve ad copy and targeting",
            "A/B test different creative formats",
            "Review audience segmentation"
          );
          break;
        case "CVR":
          recommendations.push(
            "Optimize landing pages",
            "Improve call-to-action placement",
            "Test different offer structures"
          );
          break;
        case "CPA":
          recommendations.push(
            "Optimize bidding strategies",
            "Improve targeting precision",
            "Focus on higher-converting audiences"
          );
          break;
        default:
          recommendations.push(
            "Analyze top performers in your industry",
            "Consider strategy optimization",
            "Review current tactics"
          );
      }
    } else if (performance === "excellent") {
      recommendations.push(
        `Maintain momentum — you're operating around the ${roundedPercentile}th percentile among peers.`
      );
      recommendations.push(
        "Maintain current successful strategies",
        "Scale proven approaches",
        "Share learnings across campaigns"
      );
    }

    return recommendations;
  }
}
