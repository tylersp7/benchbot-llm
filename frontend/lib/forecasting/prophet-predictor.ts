/**
 * Prophet-style Predictor Implementation
 *
 * REASONING:
 * Implements a Prophet-inspired forecasting approach for marketing metrics.
 * Prophet (by Meta) excels at handling multiple seasonality patterns,
 * holiday effects, and trend changes - all common in marketing data.
 *
 * This implementation uses a decomposition approach similar to Prophet:
 * y(t) = trend(t) + seasonality(t) + holiday(t) + noise(t)
 *
 * Since the actual Prophet library requires Python, this TypeScript
 * implementation captures the core concepts in a compatible way.
 */

import { computeMAPE } from "../accuracy-metrics";

export interface ProphetConfig {
  changePointPriorScale: number; // Flexibility of trend changes (default: 0.05)
  seasonalityPriorScale: number; // Strength of seasonality component
  yearlySeasonality: boolean;
  weeklySeasonality: boolean;
  dailySeasonality: boolean;
  holidays?: Holiday[];
}

export interface Holiday {
  name: string;
  date: string; // ISO date string
  lowerWindow: number; // Days before
  upperWindow: number; // Days after
}

export interface ProphetPrediction {
  values: number[];
  trend: number[];
  weekly: number[];
  yearly: number[];
  holiday: number[];
  confidence: number;
  confidenceIntervals: { lower: number[]; upper: number[] };
  mape?: number;
}

interface DataPoint {
  ds: Date;
  y: number;
}

export class ProphetPredictor {
  private config: ProphetConfig;

  constructor(config: Partial<ProphetConfig> = {}) {
    this.config = {
      changePointPriorScale: config.changePointPriorScale ?? 0.05,
      seasonalityPriorScale: config.seasonalityPriorScale ?? 10,
      yearlySeasonality: config.yearlySeasonality ?? true,
      weeklySeasonality: config.weeklySeasonality ?? true,
      dailySeasonality: config.dailySeasonality ?? false,
      holidays: config.holidays ?? [],
    };
  }

  /**
   * Predict future values using Prophet-style decomposition
   * @param dates Array of dates corresponding to data points
   * @param values Historical data values
   * @param periods Number of periods to forecast
   * @param frequency 'daily' | 'weekly' | 'monthly'
   */
  predict(
    dates: Date[],
    values: number[],
    periods: number,
    frequency: "daily" | "weekly" | "monthly" = "daily"
  ): ProphetPrediction {
    if (values.length < 10) {
      return this.fallbackPredict(values, periods);
    }

    try {
      // Prepare data points
      const data: DataPoint[] = dates.map((ds, i) => ({ ds, y: values[i] }));

      // Fit components
      const trendParams = this.fitTrend(data);
      const weeklyParams = this.config.weeklySeasonality
        ? this.fitWeeklySeasonality(data)
        : null;
      const yearlyParams = this.config.yearlySeasonality
        ? this.fitYearlySeasonality(data)
        : null;
      const holidayEffects = this.fitHolidayEffects(data);

      // Generate future dates
      const futureDates = this.generateFutureDates(
        dates[dates.length - 1],
        periods,
        frequency
      );

      // Predict components
      const predictions: number[] = [];
      const trendComponent: number[] = [];
      const weeklyComponent: number[] = [];
      const yearlyComponent: number[] = [];
      const holidayComponent: number[] = [];

      for (const futureDate of futureDates) {
        const trend = this.predictTrend(futureDate, trendParams, dates[0]);
        const weekly = weeklyParams
          ? this.predictWeeklySeason(futureDate, weeklyParams)
          : 0;
        const yearly = yearlyParams
          ? this.predictYearlySeason(futureDate, yearlyParams)
          : 0;
        const holiday = this.predictHolidayEffect(futureDate, holidayEffects);

        trendComponent.push(trend);
        weeklyComponent.push(weekly);
        yearlyComponent.push(yearly);
        holidayComponent.push(holiday);
        predictions.push(trend + weekly + yearly + holiday);
      }

      // Calculate confidence intervals
      const residuals = this.calculateResiduals(
        data,
        trendParams,
        weeklyParams,
        yearlyParams
      );
      const stdDev = this.calculateStdDev(residuals);
      const confidenceIntervals = this.calculateConfidenceIntervals(
        predictions,
        stdDev,
        periods
      );

      // Calculate in-sample MAPE
      const fittedValues = data.map(d => {
        const trend = this.predictTrend(d.ds, trendParams, dates[0]);
        const weekly = weeklyParams
          ? this.predictWeeklySeason(d.ds, weeklyParams)
          : 0;
        const yearly = yearlyParams
          ? this.predictYearlySeason(d.ds, yearlyParams)
          : 0;
        return trend + weekly + yearly;
      });
      const mape = computeMAPE(values, fittedValues);

      // Confidence based on MAPE and data quantity
      const dataQualityFactor = Math.min(1, values.length / 90); // Max at 90 days of data
      // Default to 50% accuracy factor if MAPE is null (insufficient data)
      const accuracyFactor = mape !== null ? 1 - Math.min(mape / 100, 1) : 0.5;
      const confidence = 0.5 * dataQualityFactor + 0.5 * accuracyFactor;

      return {
        values: predictions.map(v => Math.max(0, v)), // Ensure non-negative
        trend: trendComponent,
        weekly: weeklyComponent,
        yearly: yearlyComponent,
        holiday: holidayComponent,
        confidence,
        confidenceIntervals,
        mape: mape ?? undefined,
      };
    } catch (error) {
      console.error("Prophet prediction failed:", error);
      return this.fallbackPredict(values, periods);
    }
  }

  /**
   * Fit piecewise linear trend with changepoints
   */
  private fitTrend(data: DataPoint[]): TrendParams {
    const n = data.length;
    const firstDate = data[0].ds.getTime();
    const lastDate = data[n - 1].ds.getTime();
    const timeRange = lastDate - firstDate;

    // Simple linear regression for base trend
    let sumX = 0,
      sumY = 0,
      sumXY = 0,
      sumX2 = 0;
    for (let i = 0; i < n; i++) {
      const t = (data[i].ds.getTime() - firstDate) / timeRange;
      sumX += t;
      sumY += data[i].y;
      sumXY += t * data[i].y;
      sumX2 += t * t;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // Detect potential changepoints (simplified - look for significant trend changes)
    const changePoints: ChangePoint[] = [];
    const windowSize = Math.max(7, Math.floor(n / 10));

    for (let i = windowSize; i < n - windowSize; i++) {
      const leftSlope = this.calculateLocalSlope(data.slice(i - windowSize, i));
      const rightSlope = this.calculateLocalSlope(
        data.slice(i, i + windowSize)
      );

      if (
        Math.abs(rightSlope - leftSlope) >
        Math.abs(slope) * this.config.changePointPriorScale * 10
      ) {
        changePoints.push({
          date: data[i].ds,
          delta: rightSlope - leftSlope,
        });
      }
    }

    return { intercept, slope, changePoints };
  }

  private calculateLocalSlope(segment: DataPoint[]): number {
    if (segment.length < 2) return 0;
    const n = segment.length;
    const firstTime = segment[0].ds.getTime();
    let sumX = 0,
      sumY = 0,
      sumXY = 0,
      sumX2 = 0;

    for (let i = 0; i < n; i++) {
      const t = (segment[i].ds.getTime() - firstTime) / (1000 * 60 * 60 * 24);
      sumX += t;
      sumY += segment[i].y;
      sumXY += t * segment[i].y;
      sumX2 += t * t;
    }

    return (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX || 1);
  }

  /**
   * Fit weekly seasonality using Fourier series
   */
  private fitWeeklySeasonality(data: DataPoint[]): SeasonalityParams {
    const K = 3; // Number of Fourier terms
    const period = 7; // Days in a week
    return this.fitFourierSeasonality(data, period, K);
  }

  /**
   * Fit yearly seasonality using Fourier series
   */
  private fitYearlySeasonality(data: DataPoint[]): SeasonalityParams {
    const K = 10; // More terms for yearly patterns
    const period = 365.25; // Days in a year
    return this.fitFourierSeasonality(data, period, K);
  }

  private fitFourierSeasonality(
    data: DataPoint[],
    period: number,
    K: number
  ): SeasonalityParams {
    // Detrend data first
    const mean = data.reduce((s, d) => s + d.y, 0) / data.length;
    const detrended = data.map(d => ({ ...d, y: d.y - mean }));

    // Fit Fourier coefficients
    const coefficients: { a: number; b: number }[] = [];

    for (let k = 1; k <= K; k++) {
      let sumA = 0,
        sumB = 0;
      for (const d of detrended) {
        const dayOfCycle = this.getDaysSinceEpoch(d.ds);
        const angle = (2 * Math.PI * k * dayOfCycle) / period;
        sumA += d.y * Math.cos(angle);
        sumB += d.y * Math.sin(angle);
      }
      coefficients.push({
        a: (2 * sumA) / data.length,
        b: (2 * sumB) / data.length,
      });
    }

    return { period, coefficients };
  }

  private getDaysSinceEpoch(date: Date): number {
    return Math.floor(date.getTime() / (1000 * 60 * 60 * 24));
  }

  /**
   * Fit holiday effects
   */
  private fitHolidayEffects(data: DataPoint[]): Map<string, number> {
    const effects = new Map<string, number>();

    for (const holiday of this.config.holidays || []) {
      const holidayDate = new Date(holiday.date);
      const relevantData = data.filter(d => {
        const daysDiff = Math.floor(
          (d.ds.getTime() - holidayDate.getTime()) / (1000 * 60 * 60 * 24)
        );
        return (
          daysDiff >= holiday.lowerWindow && daysDiff <= holiday.upperWindow
        );
      });

      if (relevantData.length > 0) {
        const holidayMean =
          relevantData.reduce((s, d) => s + d.y, 0) / relevantData.length;
        const overallMean = data.reduce((s, d) => s + d.y, 0) / data.length;
        effects.set(holiday.name, holidayMean - overallMean);
      }
    }

    return effects;
  }

  /**
   * Predict trend for a future date
   */
  private predictTrend(
    date: Date,
    params: TrendParams,
    startDate: Date
  ): number {
    const timeRange = 1000 * 60 * 60 * 24 * 365; // Normalize to year
    const t = (date.getTime() - startDate.getTime()) / timeRange;

    let trend = params.intercept + params.slope * t;

    // Apply changepoints
    for (const cp of params.changePoints) {
      if (date > cp.date) {
        const cpT = (date.getTime() - cp.date.getTime()) / timeRange;
        trend += cp.delta * cpT;
      }
    }

    return trend;
  }

  /**
   * Predict weekly seasonality component
   */
  private predictWeeklySeason(date: Date, params: SeasonalityParams): number {
    const dayOfCycle = this.getDaysSinceEpoch(date);
    let seasonal = 0;

    for (let k = 0; k < params.coefficients.length; k++) {
      const angle = (2 * Math.PI * (k + 1) * dayOfCycle) / params.period;
      seasonal += params.coefficients[k].a * Math.cos(angle);
      seasonal += params.coefficients[k].b * Math.sin(angle);
    }

    return (seasonal * this.config.seasonalityPriorScale) / 10;
  }

  /**
   * Predict yearly seasonality component
   */
  private predictYearlySeason(date: Date, params: SeasonalityParams): number {
    const dayOfCycle = this.getDaysSinceEpoch(date);
    let seasonal = 0;

    for (let k = 0; k < params.coefficients.length; k++) {
      const angle = (2 * Math.PI * (k + 1) * dayOfCycle) / params.period;
      seasonal += params.coefficients[k].a * Math.cos(angle);
      seasonal += params.coefficients[k].b * Math.sin(angle);
    }

    return (seasonal * this.config.seasonalityPriorScale) / 10;
  }

  /**
   * Predict holiday effect
   */
  private predictHolidayEffect(
    date: Date,
    effects: Map<string, number>
  ): number {
    for (const holiday of this.config.holidays || []) {
      const holidayDate = new Date(holiday.date);
      const daysDiff = Math.floor(
        (date.getTime() - holidayDate.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (daysDiff >= holiday.lowerWindow && daysDiff <= holiday.upperWindow) {
        return effects.get(holiday.name) || 0;
      }
    }
    return 0;
  }

  /**
   * Calculate residuals for confidence intervals
   */
  private calculateResiduals(
    data: DataPoint[],
    trendParams: TrendParams,
    weeklyParams: SeasonalityParams | null,
    yearlyParams: SeasonalityParams | null
  ): number[] {
    const startDate = data[0].ds;
    return data.map(d => {
      const predicted =
        this.predictTrend(d.ds, trendParams, startDate) +
        (weeklyParams ? this.predictWeeklySeason(d.ds, weeklyParams) : 0) +
        (yearlyParams ? this.predictYearlySeason(d.ds, yearlyParams) : 0);
      return d.y - predicted;
    });
  }

  private calculateStdDev(values: number[]): number {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance =
      values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }

  private calculateConfidenceIntervals(
    predictions: number[],
    stdDev: number,
    periods: number
  ): { lower: number[]; upper: number[] } {
    const zScore = 1.96; // 95% confidence interval

    return {
      lower: predictions.map((p, i) =>
        Math.max(0, p - zScore * stdDev * Math.sqrt(1 + i / periods))
      ),
      upper: predictions.map(
        (p, i) => p + zScore * stdDev * Math.sqrt(1 + i / periods)
      ),
    };
  }

  private generateFutureDates(
    lastDate: Date,
    periods: number,
    frequency: string
  ): Date[] {
    const dates: Date[] = [];
    const current = new Date(lastDate);

    for (let i = 0; i < periods; i++) {
      switch (frequency) {
        case "daily":
          current.setDate(current.getDate() + 1);
          break;
        case "weekly":
          current.setDate(current.getDate() + 7);
          break;
        case "monthly":
          current.setMonth(current.getMonth() + 1);
          break;
      }
      dates.push(new Date(current));
    }

    return dates;
  }

  private fallbackPredict(
    values: number[],
    periods: number
  ): ProphetPrediction {
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const predictions = Array(periods).fill(avg);

    return {
      values: predictions,
      trend: predictions,
      weekly: Array(periods).fill(0),
      yearly: Array(periods).fill(0),
      holiday: Array(periods).fill(0),
      confidence: 0.1,
      confidenceIntervals: {
        lower: predictions.map(p => p * 0.8),
        upper: predictions.map(p => p * 1.2),
      },
    };
  }
}

// Type definitions
interface TrendParams {
  intercept: number;
  slope: number;
  changePoints: ChangePoint[];
}

interface ChangePoint {
  date: Date;
  delta: number;
}

interface SeasonalityParams {
  period: number;
  coefficients: { a: number; b: number }[];
}
