/**
 * Static industry benchmark data for fallback when dynamic data is unavailable.
 * Sourced from aggregated industry reports (2024-2025).
 */

export interface BenchmarkDistribution {
  p25: number;
  p50: number;
  p75: number;
  p90: number;
}

export type IndustryBenchmarks = Record<
  string,
  Record<string, BenchmarkDistribution>
>;

export const STATIC_INDUSTRY_BENCHMARKS: IndustryBenchmarks = {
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

export const DEFAULT_INDUSTRY_FALLBACK = STATIC_INDUSTRY_BENCHMARKS["b2b_saas"];
