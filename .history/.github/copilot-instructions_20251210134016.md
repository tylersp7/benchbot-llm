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

## React & Component Patterns

### Component Structure
```typescript
// Standard component pattern (prefer types over interfaces for props)
type QualityFlagsProps = {
  flags?: QualityFlag[];
  severity?: 'block' | 'warn' | 'info';
};

const QualityFlags: React.FC<QualityFlagsProps> = ({ flags, severity }) => {
  // Early returns for null states
  if (!flags?.length) return null;
  
  // Component logic
};
```

### Performance Optimization
- **useCallback** for event handlers passed to children: `const onDrop = useCallback((files) => {...}, [deps])`
- **useMemo** for expensive computations: `const filtered = useMemo(() => data.filter(...), [data])`
- **React.memo** for pure components that re-render frequently (check via React DevTools Profiler)
- **Dynamic imports** for heavy components: `const Chart = dynamic(() => import('./Chart'), { ssr: false })`

### Styling Conventions
- Tailwind utility classes with responsive prefixes: `className="text-sm md:text-base lg:text-lg"`
- Severity-based color mapping pattern (see `QualityFlags.tsx`):
  ```typescript
  const severityColor: Record<string, string> = {
    block: "bg-red-100 text-red-800 border-red-200",
    warn: "bg-yellow-100 text-yellow-800 border-yellow-200",
    info: "bg-blue-100 text-blue-800 border-blue-200",
  };
  ```
- PDF exclusion marker: `data-pdf-exclude` attribute for UI-only elements

### State Management
- Local state via `useState` for component-specific UI
- Server state via API calls in `useEffect` + `useCallback` pattern (no external state library)
- Form state: Controlled components with validation on submit (see `OnboardingForm.tsx`)

## Developer Workflows & Debugging

### Development Scripts (`frontend/scripts/`)
```bash
./scripts/dev-workflow.sh setup    # First-time environment setup
./scripts/dev-workflow.sh dev      # Start dev server + watch mode
./scripts/dev-workflow.sh quality  # Run all quality checks
./scripts/dev-workflow.sh commit   # Interactive commit with pre-checks
./scripts/dev-workflow.sh clean    # Remove build artifacts/caches
```

### Debugging Patterns
- **Console Logging**: Structured JSON in production (`lib/logger.ts`), plain text in dev
  - Server: `console.log(JSON.stringify({ event: 'forecast_run', orgId, metric }))` 
  - Client: `console.warn('[analytics] client track failed', error)` with namespace prefix
- **Error Tracking**: All errors auto-captured by Sentry/TrackJS - check dashboards first
- **Database Queries**: Enable query logging with `DEBUG=pg:*` env var (local only)
- **API Debugging**: Use `/api/health/db` for connection checks, `/api/observability/self-test` for monitoring
- **Performance**: React DevTools Profiler for component renders, Lighthouse for page metrics
- **Network**: Browser DevTools Network tab filters: `/api/` for backend calls, `_next/` for Next.js internals

### Build & Bundle Analysis
```bash
npm run build                    # Production build with type-check
npm run analyze                  # Bundle size analysis (both client/server)
npm run analyze:browser          # Client bundle only
npm run perf:lighthouse          # Lighthouse audit on localhost:3000
```

### Common Debug Commands
```bash
# Check environment variables
./scripts/validate-environment.sh

# Database connection test
npm run test:health

# Type errors (relaxed config for onboarding)
npm run type-check:onboarding

# Watch mode with coverage
npm run test:watch

# Clean slate (fixes 90% of "weird" issues)
npm run fresh  # clean + setup + install
```
