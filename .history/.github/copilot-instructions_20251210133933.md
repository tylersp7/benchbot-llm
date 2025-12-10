# BenchBot AI Agent Instructions

## Project Context
BenchBot is a Next.js full-stack business intelligence platform that transforms CSV marketing reports into AI-powered strategic insights with forecasting. All active code lives in `frontend/`; `backend_archive_20250826/` is historical reference only. The app deploys exclusively to Vercel with PostgreSQL for persistence.

## Architecture Essentials

### Multi-Tenancy & Security
- **All database queries MUST include `org_id` scoping** - cross-org access is a critical security violation
- Clerk provides auth; use `getAuth(req)` in API routes to extract `orgId` and `userId`
- Authorization uses role hierarchy: OWNER > ADMIN > ANALYST > VIEWER > CLIENT (see permission matrix in README.md)
- Policy cache has 5-minute TTL to prevent N+1 queries - defined in `lib/auth/policy-cache.ts`

### Database Connection Pattern
```typescript
// Singleton pool with max: 5 connections (serverless-optimized)
import { getPool } from '@/lib/server/db';
const pool = getPool();
const result = await pool.query('SELECT * FROM reports WHERE org_id = $1', [orgId]);
```
**Critical**: Never exceed connection pool limits. Always include transient error retry logic for codes: 40001, 40P01, 08003, 08006, 57P03.

### API Route Standards
- Export default async function with signature: `(req: NextApiRequest, res: NextApiResponse)`
- Validate auth first, then org scoping, then business logic
- Use structured error classes: `ForbiddenError`, `BadRequestError` (auto-captured by Sentry)
- Return JSON with consistent structure: `{ success: boolean, data?: any, error?: string }`

## Critical Workflows

### Testing Pyramid (95%+ coverage required)
```bash
npm run test:unit              # Fast unit tests
npm run test:integration       # API/service integration
npm run test:e2e               # Playwright full flows
npm run test:ci                # CI-equivalent full suite with coverage
./scripts/test-runner.sh all   # Repo-level comprehensive test run
```
Tests live in `frontend/__tests__/{unit,integration,e2e,performance}/` matching source structure.

### Pre-Commit Checklist
1. Run `npm run quality:check` (type-check, lint, format, unit tests)
2. Verify `npm run build` succeeds (Next.js production build)
3. Update inline comments for complex logic
4. Never commit without passing tests - CI enforces this via `.github/workflows/verify.yml`

### External Signals (Multi-Mode Architecture)
- **Stub Mode** (default): Demo data, zero cost - `EXTERNAL_MODE=stub`
- **Cheap Mode**: Free sources (Google Trends, Wikipedia, GDELT) - `EXTERNAL_MODE=cheap`
- **Live Mode**: Paid vendors (SEMrush, Ahrefs, Moz, SimilarWeb) - `EXTERNAL_MODE=live`
- Data stored in `ext_term_sets`, `ext_fetch_runs`, `ext_series_points`, `ext_signals` tables
- Cron job `/api/cron/external-advance` handles scheduled ingestion

## Project-Specific Patterns

### Caching Strategy (Multi-Layer)
```typescript
// OpenAI cache: 30-min TTL, LRU + IndexedDB (70% cost reduction)
import { cache } from '@/lib/cache';
const cacheKey = cache.buildSummaryCacheKey(orgId, reportId);

// Policy cache: 5-min TTL for authorization checks
import { getCachedPolicy } from '@/lib/auth/policy-cache';
```

### Data Quality & Forecasting
- **Data Readiness States**: Three levels control KPI display
  - `gathering`: Insufficient samples - do NOT compute derived KPIs
  - `limited`: Small samples - show with caution warnings
  - `ready`: Safe for business decisions
  - Implemented in `lib/data-readiness.ts` with configurable thresholds
- **Forecasting Engine** (`lib/server/forecasting-v2.ts`):
  - Model selection based on series length and volatility: naive → SES → Holt-Winters → ARIMA → regression
  - Volatility computed as coefficient of variation (stddev/mean)
  - Model choices: `len < 5` → naive, `len < 14` → SES, `volatility > 0.6` → Holt-Winters
  - Returns structured result: `{ runId, modelUsed, confidence, points[], explainability }`
- **Foundation Models** for ultra-short series:
  - Activated via `FOUNDATION_MODELS_ENABLED=true` when `len < 14` and local models insufficient
  - Providers: TimeGPT (`lib/server/foundation-models/timegpt.ts`), Chronos (`chronos.ts`)
  - Budget tracking in `foundation_model_usage` table - never exceed limits
  - Dev mode (`FORECAST_DEV_MODE=true`) uses deterministic fallback (`dev.ts`) - zero API calls
- **Accuracy Tracking**:
  - sMAPE (symmetric mean absolute percentage error) and interval coverage metrics
  - Sparkline API: `/api/accuracy/summary` with winsorization at 5th/95th percentile
  - Reconciliation job: `/api/maintenance/run-forecast-accuracy` (manual trigger)

### PDF Generation & Exports
- **Architecture**: jsPDF layout engine + DTO normalization pattern
  - `lib/pdf-layout.ts`: Low-level primitives (sectionHeader, textBlock, addPageIfNeeded, drawLogo)
  - `lib/report-dto.ts`: Data transformation layer (convert API responses → PDF-ready DTOs)
  - Constants: PAGE dimensions (210×297mm A4), COLORS (RGB tuples), FONTS (size presets), BACKGROUNDS
- **Layout Helpers** (all return new `y` coordinate):
  ```typescript
  sectionHeader(doc, title, y) // Styled header with auto-spacing
  textBlock(doc, text, x, y, width, lineHeight) // Multi-line with word wrap
  addPageIfNeeded(doc, y, neededSpace) // Auto-pagination
  drawLogo(doc, logoUrl, x, y, width, height) // Async image load + embed
  ```
- **DTO Pattern**: All API data flows through DTOs before PDF rendering
  - Types: `DataReadiness`, `DisclaimerBlock`, `ZeroLeadGuidance`, `ReliabilityCode`, `ConfidenceExplanation`
  - Server decides which sections to show (disclaimers, warnings, guidance) based on data state
- **Snapshot Testing**: Golden file regression suite at `__tests__/integration/pdf-snapshot.test.ts`
  - Fixtures stored in `test/__fixtures__/pdf-snapshots/`
  - Update with `UPDATE_SNAPSHOTS=true npm run test:integration`
  - Compares raw PDF buffers - catches layout/formatting regressions
- **Multi-Format Exports**: All routes in `pages/api/export/`
  - PDF: jsPDF with custom fonts (Noto Sans for emoji support)
  - Excel: ExcelJS with styled sheets, formulas, conditional formatting
  - CSV: Simple columnar format for spreadsheet import

### Observability (Sentry + TrackJS)
- Server errors: Sentry captures via `_error.tsx` with source maps (not exposed to client)
- Client errors: TrackJS with Clerk user context integration
- Session replay privacy-first: `maskAllText: true`, `blockAllMedia: true`
- Self-test endpoint: `/api/observability/self-test` (POST or `?send=1` triggers test event)

## Environment Variables
See `frontend/.env.local.example` for 70+ required/optional vars. Key categories:
- **Database**: `BENCHBOT_DATABASE_URL` (or `DATABASE_URL`/`POSTGRES_URL`)
- **Auth**: Clerk keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`)
- **AI**: `OPENAI_API_KEY`, optional foundation model keys (`TIMEGPT_API_KEY`, `CHRONOS_ENDPOINT`)
- **Monitoring**: Sentry DSNs, TrackJS token (both gracefully degrade if missing)
- **External Signals**: `EXTERNAL_MODE`, `CHEAP_SOURCES`, vendor API keys for live mode

Validate setup with `./scripts/validate-environment.sh` before deploying.

## Documentation Quick Links
- `docs/AGENT_NOTES.md` - Curated knowledge base with all spec links
- `docs/ARCHITECTURE.md` - System design and component maps
- `docs/TESTING_GUIDE.md` - Comprehensive testing strategies
- `docs/DEPLOYMENT.md` - Vercel deployment with database setup
- `frontend/API_ROUTES.md` - All 32 API endpoints reference
- `docs/AGENTS.md` - Repository guidelines and commit conventions

## Common Pitfalls to Avoid
1. **Never query database without `org_id` filtering** - multi-tenancy violation
2. **Don't exceed connection pool limit** - use singleton pattern from `lib/server/db.ts`
3. **Always retry transient DB errors** - codes 40001, 40P01, 08003, 08006, 57P03
4. **Run `npm run build` before committing** - type errors only surface during build
5. **Update tests when changing API contracts** - CI will fail on coverage drop
6. **Use TypeScript types over interfaces for React props** - project convention
7. **Never log sensitive data** - sanitize before Sentry/TrackJS capture
8. **Foundation model calls require budget tracking** - check `foundation_model_usage` table
