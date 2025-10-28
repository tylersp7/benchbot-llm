/**
 * BenchBot Foundation Models - Dev Mode Provider
 *
 * REASONING:
 * Offers a deterministic, offline-friendly provider so engineers can
 * exercise the foundation-model flow without hitting external APIs
 * or mutating budget tables.
 *
 * DESIGN DECISIONS:
 * - Generates simple moving-average forecasts with slight trend extension
 * - Never touches the database (no caching or usage tracking)
 * - Always available and free
 */

import type {
  IFoundationModelProvider,
  ForecastInput,
  ForecastOutput,
  FoundationModelProvider,
} from "./base";
import { validateForecastInput } from "./base";

const clamp = (value: number, min: number) => (value < min ? min : value);

export class DevFoundationProvider implements IFoundationModelProvider {
  readonly name: FoundationModelProvider = "dev";

  async forecast(
    input: ForecastInput,
    _orgId: string,
    _campaignId: string,
    metric: string
  ): Promise<ForecastOutput> {
    const validation = this.validateInput(input);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    if (input.series.length === 0) {
      throw new Error("Series data is required for dev provider forecasts");
    }

    const recentWindow = Math.min(5, input.series.length);
    const recentSlice = input.series.slice(-recentWindow);

    if (recentSlice.length === 0) {
      throw new Error("Unable to compute recent slice for forecasting");
    }
    const recentAverage =
      recentSlice.reduce((sum, value) => sum + value, 0) / recentSlice.length;

    const lastValue = input.series[input.series.length - 1] ?? recentAverage;
    const sliceStart = recentSlice[0] ?? recentAverage;
    const sliceEnd = recentSlice[recentSlice.length - 1] ?? sliceStart;

    const slope =
      recentSlice.length > 1
        ? (sliceEnd - sliceStart) / (recentSlice.length - 1)
        : 0;

    const predictions = Array.from({ length: input.horizon }, (_, idx) => {
      const projected = lastValue + slope * (idx + 1);
      return clamp(projected, 0);
    }).map(value => (Number.isFinite(value) ? value : clamp(recentAverage, 0)));

    const lower = predictions.map(value => clamp(value * 0.9, 0));
    const upper = predictions.map(value => value * 1.1);

    return {
      predictions,
      confidenceIntervals: [
        {
          lower,
          median: predictions,
          upper,
          level: 80,
        },
      ],
      metadata: {
        provider: this.name,
        latencyMs: 5,
        costUsd: 0,
        cacheHit: false,
        modelVersion: `dev-local-${metric}`,
      },
    };
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async estimateCost(_input: ForecastInput): Promise<number> {
    return 0;
  }

  validateInput(input: ForecastInput): { valid: boolean; error?: string } {
    return validateForecastInput(input);
  }
}

export const devProvider = new DevFoundationProvider();
