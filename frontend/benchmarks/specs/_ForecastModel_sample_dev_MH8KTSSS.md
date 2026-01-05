# \_ForecastModel_sample_dev_2025-10-27_Spec

## Benchmark Summary

- Collected: 2025-10-27T03:26:41.182Z
- Dataset: `benchmarks/fixtures/sample_campaign.csv`
- Org / Campaign: `org_demo` / `sample_dev`
- Industry: b2b_saas
- Periods: 7_day, 14_day
- Mode: dev
- Runtime: 39.53 ms

## Aggregate Metrics

- MAE: mean=92.3214, max=526.7857
- sMAPE: mean=0.0065, max=0.0157

## Provider Usage

| Provider    | Count | Share |
| ----------- | ----: | ----: |
| dev         |     8 | 57.1% |
| traditional |     6 | 42.9% |

## Highlighted Projections

- CTR (7_day): provider=traditional, MAE=n/a, sMAPE=n/a
- CTR (14_day): provider=traditional, MAE=n/a, sMAPE=n/a
- CVR (7_day): provider=traditional, MAE=n/a, sMAPE=n/a
- CVR (14_day): provider=traditional, MAE=n/a, sMAPE=n/a
- CPA (7_day): provider=traditional, MAE=n/a, sMAPE=n/a

## Findings

- MAE mean 92.321 exceeds threshold 0.15. Review feature scaling or holdout selection.
- sMAPE mean 0.007 is within threshold 0.25.

## Next Actions

1. Promote dev mode results to shared benchmarks (run `npm run forecast:benchmark -- --mode dev` for each fixture).
2. Validate production provider metrics before toggling `FORECAST_DEV_MODE=false` in CI.
3. Update `BenchBot_Forecast_Enhancements_Spec.md` with any threshold or workflow adjustments.
