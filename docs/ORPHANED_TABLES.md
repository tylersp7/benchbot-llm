# Orphaned Tables & Future Features

**Status**: As of Phase 8 (Round 2 gap fixes) - December 2024  
**Purpose**: Document tables with no upstream writers, deferred features, and future implementation notes

---

## Critical Finding: Architecture Analysis Results

After comprehensive data flow analysis, the following tables exist in the schema but have **no upstream writers** (no code that INSERTs into them). These represent either:
- **Deferred features** from initial design
- **Incomplete implementations** missing writer logic
- **Legacy placeholders** from schema planning

---

## Tables with No Active Writers

### 1. `public_data_points`
**Status**: ❌ No writers  
**Purpose**: Intended for public data sources (Google Trends, FRED, etc.)  
**Current State**: Superseded by `ext_signals` and `ext_series_points` tables  
**Action**: Mark as deprecated or remove in future migration  
**Notes**: 
- External signals now use dedicated `ext_*` tables
- Public data ingestion implemented via `/api/cron/public-data.ts` → `ext_signals`

---

### 2. `geo_metrics`
**Status**: ❌ No writers  
**Purpose**: Geographic breakdown of metrics (state, city, country-level)  
**Current State**: Not implemented  
**Future Implementation**:
- Requires provider API support (Google Ads Geo Reports, Facebook Ads breakdown by location)
- ETL pipeline extension: provider-fetchers → geo-specific parsing → `geo_metrics`
- UI component: GeoBreakdownChart showing heatmap/choropleth

**Estimated Effort**: Medium (2-3 days)
- Fetcher updates for Google Ads Geo Reports API
- Normalization layer to extract geo dimensions
- React component with map visualization (react-simple-maps or similar)

---

### 3. `industry_benchmarks`
**Status**: ❌ No writers  
**Purpose**: Industry-specific performance benchmarks (CPL, CPA, conversion rates)  
**Current State**: Not implemented  
**Future Implementation**:
- Data sources:
  - Manual admin uploads (CSV of benchmark data)
  - Third-party APIs (WordStream, HubSpot benchmarks)
  - Aggregated anonymized data from BenchBot users (privacy-compliant)
- API endpoint: `/api/admin/benchmarks` (POST/PUT for admin management)
- UI: Benchmark comparison widget on dashboard

**Estimated Effort**: Large (5-7 days)
- Admin CRUD interface
- Data ingestion pipeline for external benchmark APIs
- Privacy/compliance review for user data aggregation
- Benchmark overlay logic in dashboard widgets

---

### 4. `revenue_targets`
**Status**: ❌ No writers  
**Purpose**: User-defined revenue goals (monthly, quarterly, annual targets)  
**Current State**: Not implemented  
**Future Implementation**:
- API: `/api/targets` (GET/POST/PUT/DELETE)
- UI: Target editor modal in dashboard settings
- Integration: Compare actual revenue vs. targets in KPI widgets
- Alerts: Notify when targets at risk (predictive logic)

**Estimated Effort**: Small (1-2 days)
- Standard CRUD endpoints
- Simple form UI with date/value inputs
- KPI widget updates to show target lines

---

### 5. `seasonal_patterns`
**Status**: ❌ No writers  
**Purpose**: Auto-detected seasonality patterns (weekly, monthly, holiday effects)  
**Current State**: Not implemented (forecasting uses Holt-Winters for seasonal data)  
**Future Implementation**:
- Background job: `/api/cron/detect-seasonality`
- Algorithm: STL decomposition (Seasonal-Trend-Loess)
- Storage: `seasonal_patterns` (org_id, metric, period_type, strength, detected_at)
- UI: Seasonality insights card showing detected patterns

**Estimated Effort**: Medium (3-4 days)
- STL decomposition algorithm (R/Python wrapper or JS port)
- Cron job for periodic pattern detection
- Seasonality strength visualization
- Integration with forecasting model selector

---

### 6. `alert_suppressions`
**Status**: ❌ No writers  
**Purpose**: User-defined rules to suppress noisy alerts (e.g., ignore weekend drops)  
**Current State**: Not implemented  
**Future Implementation**:
- API: `/api/alerts/suppressions` (GET/POST/DELETE)
- UI: Suppression rule builder in alert preferences
- Logic: Check suppressions before sending alert emails/notifications
- Examples:
  - Suppress "spend spike" alerts on Black Friday
  - Suppress "lead drop" alerts on weekends

**Estimated Effort**: Small (1-2 days)
- CRUD endpoints with rule validation
- Simple rule editor UI (date range, metric, threshold)
- Alert delivery logic update to check suppressions table

---

### 7. `campaign_tags`
**Status**: ❌ No writers  
**Purpose**: User-defined tags for campaigns (e.g., "Q4 Promo", "Brand", "Retargeting")  
**Current State**: Not implemented  
**Future Implementation**:
- API: `/api/campaigns/tags` (GET/POST/PUT/DELETE)
- UI: Tag manager in campaign settings, tag filters in dashboard
- Use cases:
  - Group campaigns by tag for aggregate reporting
  - Filter dashboard widgets by tag
  - Tag-based budget allocation recommendations

**Estimated Effort**: Medium (2-3 days)
- Tag CRUD endpoints
- Many-to-many join table: `campaign_tag_assignments` (campaign_id, tag_id)
- UI: Tag picker component (react-select or similar)
- Dashboard filter integration

---

## Tables with Partial Writers (Incomplete Pipelines)

### 8. `facts_daily`
**Status**: ⚠️ Partial writers (legacy path)  
**Purpose**: Daily aggregated facts (spend, leads, conversions)  
**Current State**: 
- Written by CSV upload (via `merge_upload` function) - **legacy path**
- Should be written via `raw_imported_metrics` → `normalized_metrics_unified` → `facts_daily`
- **Migration 049** routes CSV uploads through `raw_imported_metrics` (fixes pipeline)

**Action**: 
- ✅ Fixed in Migration 049 (CSV → raw_imported_metrics)
- Future: Add scheduled job to aggregate `normalized_metrics_unified` → `facts_daily`
- Consider deprecating `facts_daily` if `normalized_metrics_unified` sufficient

---

### 9. `reports`
**Status**: ✅ Fixed in Round 2 Task 2  
**Purpose**: Report snapshots for historical comparison  
**Previous State**: Stub implementation, never persisted  
**Current State**: 
- ✅ `saveReportSnapshot()` now writes to `reports` table
- Used by: `lib/ingest/orchestrator.ts`, `pages/api/maintenance/process-report-queue.ts`

---

## Recommendations

### Priority 1: Remove or Deprecate (No Near-Term Use)
- `public_data_points` → Superseded by `ext_signals`, safe to drop
- Action: Create migration 050 to drop table with comment explaining replacement

### Priority 2: Document as Future Features (Defer Implementation)
- `geo_metrics` → Geo breakdown feature (Medium effort)
- `industry_benchmarks` → Benchmark comparison (Large effort)
- `seasonal_patterns` → Seasonality detection (Medium effort)
- Action: Keep tables, add to product roadmap, document here

### Priority 3: Small Wins (Low-Hanging Fruit)
- `revenue_targets` → Goal tracking (Small effort, high user value)
- `alert_suppressions` → Alert noise reduction (Small effort, UX improvement)
- `campaign_tags` → Campaign organization (Medium effort, workflow enhancement)
- Action: Consider for next sprint if capacity allows

### Priority 4: Fixed/Resolved
- ✅ `reports` → Fixed in Round 2 Task 2
- ✅ `facts_daily` → Pipeline fixed in Migration 049
- ✅ `normalized_metrics_unified` → Written by normalization.ts (no gap)
- ✅ `forecast_accuracy_samples` → Written by processForecastAccuracy (no gap)

---

## Migration Strategy for Orphaned Tables

**Option A: Keep for Future Use**
- Pros: Schema ready when features implemented, no breaking changes
- Cons: Clutters schema, confuses new developers
- Best for: Tables with clear roadmap (geo_metrics, revenue_targets)

**Option B: Drop and Recreate Later**
- Pros: Clean schema, clear separation of implemented vs. planned
- Cons: Migration churn, potential data loss if partially populated
- Best for: Tables with no clear timeline (public_data_points)

**Option C: Mark as Deprecated (Comment-Only)**
- Pros: Preserves structure, signals intent without deleting
- Cons: Still clutters schema
- Best for: Tables replacing legacy patterns (public_data_points)

---

## Testing Status for Orphaned Tables

| Table | Has Tests? | Test Coverage | Notes |
|-------|-----------|---------------|-------|
| `public_data_points` | ❌ | 0% | No writers, no tests |
| `geo_metrics` | ❌ | 0% | No writers, no tests |
| `industry_benchmarks` | ❌ | 0% | No writers, no tests |
| `revenue_targets` | ❌ | 0% | No writers, no tests |
| `seasonal_patterns` | ❌ | 0% | No writers, no tests |
| `alert_suppressions` | ❌ | 0% | No writers, no tests |
| `campaign_tags` | ❌ | 0% | No writers, no tests |
| `facts_daily` | ✅ | ~60% | Partial - normalization tests only |
| `reports` | ✅ | 85% | Fixed in Round 2, full test coverage |

---

## Next Steps

1. **Immediate** (Phase 8 wrap-up):
   - ✅ Document orphaned tables (this file)
   - Create migration 050 to drop `public_data_points` (superseded table)
   - Update `docs/ARCHITECTURE.md` with orphaned table references

2. **Sprint Planning** (next 2-4 weeks):
   - Review Priority 3 items (revenue_targets, alert_suppressions) for next sprint
   - Product decision: Geo breakdown vs. Benchmark comparison (user value assessment)

3. **Backlog** (Q1 2025):
   - Seasonality detection implementation
   - Industry benchmarks data sourcing
   - Campaign tagging system

4. **Tech Debt** (Ongoing):
   - Monitor `facts_daily` usage - consider migration to `normalized_metrics_unified` only
   - Add schema comments to all orphaned tables explaining status

---

## Appendix: How This Was Discovered

**Method**: Comprehensive architecture analysis (subagent trace) in Phase 8  
**Approach**:
1. Inventory all database tables from migrations
2. Search codebase for INSERT statements per table
3. Trace data flows from API endpoints → services → database
4. Identify gaps: tables with schema but no upstream writers

**Files Analyzed**:
- `frontend/supabase/migrations/*.sql` (table definitions)
- `frontend/lib/server/*.ts` (database interaction layer)
- `frontend/pages/api/**/*.ts` (API endpoints)
- `frontend/lib/ingest/*.ts` (ETL pipeline)

**Result**: 7 orphaned tables, 2 partial pipelines (fixed), 75% architecture functionality
