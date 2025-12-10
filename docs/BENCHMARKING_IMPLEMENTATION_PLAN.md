# Benchmarking Feature Implementation Plan

This document outlines the implementation plan for the new industry benchmarking feature in FunnelLift AI.

## 1. Objective

The goal of this feature is to provide users with valuable context for their performance metrics by comparing them against anonymized, aggregated data from other companies in the same industry and geographic region. This will replace the current system of static, hardcoded benchmarks with a dynamic and more accurate solution.

## 2. Implementation Plan

The implementation will be divided into the following phases:

### Phase 1: Database Schema

A new table named `industry_benchmarks` will be created to store the aggregated benchmark data.

#### `industry_benchmarks` Table Schema:

*   `id` (SERIAL PRIMARY KEY)
*   `industry` (TEXT, NOT NULL) - e.g., "b2b_saas", "ecommerce"
*   `geo` (TEXT, NOT NULL) - e.g., "US", "AZ", "global"
*   `metric_type` (TEXT, NOT NULL) - e.g., "ctr", "cvr", "cpa"
*   `p25` (DOUBLE PRECISION) - 25th percentile
*   `p50` (DOUBLE PRECISION) - 50th percentile (median)
*   `p75` (DOUBLE PRECISION) - 75th percentile
*   `p90` (DOUBLE PRECISION) - 90th percentile
*   `average` (DOUBLE PRECISION) - The average value for the metric
*   `sample_size` (INTEGER) - The number of organizations included in the benchmark calculation
*   `created_at` (TIMESTAMPTZ, default: `now()`)
*   `updated_at` (TIMESTAMPTZ, default: `now()`)

**Indexes**: A unique composite index will be created on `(industry, geo, metric_type)` to prevent duplicate entries.

### Phase 2: Benchmark Calculation Service

A new service will be created to periodically calculate and update the benchmarks.

*   **API Endpoint**: A new cron job endpoint will be created at `/api/cron/calculate-benchmarks`. This endpoint will be responsible for triggering the benchmark calculation process. It will be secured to prevent unauthorized access.
*   **Calculation Logic**:
    1.  The service will query the `normalized_metrics_unified` table to get the performance data for all organizations.
    2.  It will join this data with the `user_onboarding_answers` table (or a similar table) to get the `industry` and `geography` for each organization.
    3.  For each metric type (CTR, CVR, CPA, etc.), the service will calculate an average value for each organization over a recent time window (e.g., the last 30 days).
    4.  The service will then group these organizational averages by `industry` and `geo`.
    5.  For each group, it will calculate the percentiles (p25, p50, p75, p90) and the overall average.
    6.  The calculated benchmarks will be inserted into the `industry_benchmarks` table using an `INSERT ... ON CONFLICT` statement to update existing benchmarks.

### Phase 3: Integration with Forecasting Service

The existing `ForecastingService` will be refactored to use the new dynamic benchmarks.

*   **Data Fetching**: The `generateIndustryBenchmarks` method in `frontend/lib/forecasting.ts` will be updated to query the `industry_benchmarks` table instead of using the current hardcoded, static data. It will fetch the benchmarks that match the user's `industry` and `geo`.
*   **Fallback Logic**: If no specific benchmark is found for the user's industry and geography, it will fall back to a more general benchmark (e.g., country-level or global).

### Phase 4: UI Integration (Verification)

The existing UI components that display benchmark data will be reviewed to ensure they correctly render the new dynamic data. Since the `ForecastingResult` data structure already supports `industry_benchmarks`, major changes to the UI are not expected, but verification is necessary.

## 3. Action Plan

I will now create a to-do list to track the implementation of this plan.
