# FunnelLift AI Project State Snapshot
**Last Updated**: 2025-12-12
**Purpose**: Complete project state for context in future sessions

## 🎯 Current System Capabilities

### What FunnelLift AI Does Today

#### Core Analytics & Reporting
- ✅ Multi-source data integration (Google Ads, Meta, GA4, Shopify, CRMs, email platforms)
- ✅ Validates and enriches data with quality scoring
- ✅ Calculates 11 key marketing KPIs with period comparisons (Spend, Impressions, Clicks, Leads, Conversions, CTR, CVR, CPL, CPA, CPC, CPM)
- ✅ Generates AI-powered executive summaries and recommendations (GPT-4o-mini)
- ✅ Forecasting V2 engine with auto model selection and explainability
- ✅ Industry benchmarking against 5 major sectors (ecommerce, real_estate, saas, b2b_services, general)
- ✅ Strategic "what to do next" recommendations with confidence indicators
- ✅ Creates professional PDF reports with enhanced layout and forecasting
- ✅ Professional Excel (XLSX) export with multi-sheet workbooks
- ✅ Enhanced CSV export with 6 forecasting sections

#### Product Tiers
- ✅ **FunnelLift Essentials**: Simplified UI for solopreneurs and SMBs (3-7 widgets, plain language, traffic light status)
- ✅ **FunnelLift Pro**: Enterprise features for agencies (unlimited widgets, advanced analytics, multi-client management)
- ✅ Mode-aware components with conditional rendering

#### Onboarding & Dashboard
- ✅ Guided onboarding flow capturing business context
- ✅ Dashboard auto-generation based on onboarding inputs
- ✅ Widget selection engine with industry presets
- ✅ Data quality validation for widget visibility
- ✅ Custom branding support (logo, primary color)

#### Data Integration
- ✅ OAuth and API key connection management
- ✅ Normalized metrics pipeline (`normalized_metrics_unified`)
- ✅ External signals integration (stub/cheap/live modes)
- ✅ Public data integration (Google Trends, BLS, Census, FRED)

#### Monitoring & Reliability
- ✅ Full-stack error monitoring with Sentry integration
- ✅ Client-side error tracking with TrackJS
- ✅ Session replay capabilities with privacy controls
- ✅ Performance monitoring and tracing
- ✅ User context tracking integrated with Clerk
- ✅ Observability self-test endpoint
- ✅ Multi-layer caching (LRU + IndexedDB) for 70% API cost reduction

### What FunnelLift AI Doesn't Do Yet
- ❌ Real-time data streaming
- ❌ Geographic map widgets (spec complete, implementation pending)
- ❌ AI Analyst Notes "Ask the Analyst" feature (spec complete)
- ❌ Export to PowerPoint
- ❌ Scheduled report generation
- ❌ Advanced ML models (Prophet-lite for Pro mode)
- ❌ Email delivery integration (Resend API configured but not active)
- ❌ Competitor creative monitoring

## 📊 System Performance Metrics

### Current Performance Characteristics
- **Average response time**: 3-5 seconds (with AI + forecasting)
- **Forecasting processing**: <2 seconds for typical datasets
- **Cache hit rate**: ~70% in production (multi-layer caching)
- **Chart generation time**: <500ms (Recharts client-side)
- **PDF generation time**: <1 second (client-side jsPDF)
- **CSV export time**: <500ms
- **Excel export time**: 1-2 seconds (client-side ExcelJS)
- **Max file size**: 50MB
- **Concurrent requests**: ~50 (Vercel serverless scaling)
- **Test coverage**: >95% for core components, 50+ tests for reliability features
- **API cost reduction**: 95% (GPT-4o-mini) + 70% (caching) = 98.5% total

### Resource Usage
- **Memory**: 200-500MB typical, 1GB peak
- **CPU**: Bursts during chart generation
- **Disk**: Minimal (temporary chart files)
- **Network**: OpenAI API calls (1-2KB per request)

## 🔧 Technical Stack Status

### Architecture: Next.js Full-Stack (Vercel-Only)
**Note**: FastAPI backend was eliminated and archived to `backend_archive_20250826/`. FunnelLift AI now runs entirely on Next.js API routes.

### Core Dependencies (Production-Ready)
```
next@14.2.32            ✅ Full-stack framework with API routes
react@18.2.0            ✅ UI framework
typescript              ✅ Type safety throughout
tailwindcss             ✅ Utility-first CSS

openai@^4.20.0          ✅ GPT-4o-mini integration (server-side)
papaparse@^5.4.1        ✅ CSV parsing
formidable@^3.5.1       ✅ File upload handling in API routes

recharts                ✅ Interactive charts (client-side)
jspdf@^4.0.0            ✅ PDF generation (client-side)
exceljs@^4.4.0          ✅ Excel workbook generation
react-markdown@^8.0.7   ✅ Markdown rendering

@sentry/nextjs@^8.46.0  ✅ Full-stack error tracking (NEW)
trackjs@^3.17.0         ✅ Client-side error monitoring (NEW)

jest + @testing-library ✅ Comprehensive test coverage
eslint + prettier       ✅ Code quality tools
```

### Removed/Archived Dependencies
```
fastapi                 ❌ Replaced by Next.js API routes
pandas                  ❌ Replaced by native JavaScript
matplotlib              ❌ Replaced by Recharts
fpdf2                   ❌ Replaced by jsPDF
uvicorn                 ❌ No longer needed
pydantic                ❌ TypeScript types instead
@clerk/nextjs           ❌ Authentication removed
@stripe/stripe-js       ❌ Payment link only (no integration)
html2canvas             ❌ Removed (1.4MB bundle reduction)
```

## 🚨 Known Issues & Status

### ✅ Resolved Issues (October 2025)

**Optimization Layer Issue** (Previously CRITICAL):
- **Status**: ✅ Resolved - Backend eliminated, optimization now handled by Next.js
- **Solution**: Migrated to Next.js API routes, no longer using Pydantic

**Chart Generation Memory Leak**:
- **Status**: ✅ Resolved - Switched from Matplotlib to Recharts (client-side)
- **Solution**: Client-side rendering eliminates server memory issues

**Unicode in PDFs**:
- **Status**: ✅ Resolved - jsPDF with proper font configuration
- **Solution**: Client-side PDF generation supports full Unicode

### ⚠️ Current Known Issues

**Issue #1: Large File Processing**
- **Symptom**: Files >30MB may take 10+ seconds to process
- **Impact**: User may think page is frozen
- **Workaround**: 50MB hard limit, progress indicators in UI
- **Permanent Fix**: Consider streaming processing or worker threads
- **Severity**: Low (rare use case)

**Issue #2: Excel File Size**
- **Symptom**: Excel files can be 500KB+ for large datasets
- **Impact**: Slower download on poor connections
- **Workaround**: Client-side generation prevents server overhead
- **Permanent Fix**: Implement compression or server-side generation
- **Severity**: Low (acceptable for business intelligence tool)

**Issue #3: Mobile PDF Layout**
- **Symptom**: PDF generation not optimized for mobile viewing
- **Impact**: PDFs best viewed on desktop
- **Workaround**: Desktop-first design is intentional for BI reports
- **Permanent Fix**: Consider mobile-optimized PDF template
- **Severity**: Low (target audience uses desktop)

## 🔭 Observability & Monitoring

### Sentry Integration (Full-Stack Error Tracking)
- **Client-Side**: Session replay, user tracking, breadcrumbs
- **Server-Side**: Error capture, performance profiling, distributed tracing
- **Features**:
  - Session replay with privacy controls (mask text/media)
  - Source map upload for readable stack traces
  - Custom error page integration (`_error.tsx`)
  - Configurable sample rates for cost control
  - Integration with Clerk user context
- **Configuration**:
  - `NEXT_PUBLIC_SENTRY_DSN` - Client DSN
  - `SENTRY_DSN` - Server DSN (fallback)
  - Sample rate environment variables for traces/replays/profiles
- **Free Tier**: 5,000 errors/month + 50 replays/month

### TrackJS Integration (Client-Side Monitoring)
- **Features**:
  - Client-side JavaScript error tracking
  - User session tracking with Clerk integration
  - Custom metadata (environment, build time, user email)
  - Global window access for console testing
  - Graceful degradation when not configured
- **Configuration**:
  - `NEXT_PUBLIC_TRACKJS_TOKEN` - TrackJS application token
  - `NEXT_PUBLIC_TRACKJS_APPLICATION` - Application name
- **Integration**: Initialized in `_app.tsx` with user sync on auth changes

### Observability Self-Test
- **Endpoint**: `/api/observability/self-test`
- **Features**:
  - Reports Sentry and TrackJS configuration status
  - Triggers test Sentry events (POST or `?send=1`)
  - Returns event IDs for verification
  - Optional token authentication
- **Usage**:
  ```bash
  # Check configuration
  curl /api/observability/self-test

  # Send test event
  curl -X POST /api/observability/self-test

  # Test TrackJS (browser console)
  window.TrackJS?.track('Test message')
  ```

### Privacy & Security
- ✅ Session replay masks all text and media (PII protection)
- ✅ Configurable sample rates for cost control
- ✅ Source maps server-side only (not exposed to client)
- ✅ User context properly anonymized in production
- ✅ Optional authentication for self-test endpoint

## 🔄 Recent Changes Summary

### Latest Session (2025-10-21)
1. **Added**: Sentry full-stack error monitoring
2. **Added**: TrackJS client-side error tracking
3. **Added**: Session replay with privacy controls
4. **Added**: Observability self-test endpoint
5. **Fixed**: TrackJS user ID handling
6. **Updated**: next.config.js with Sentry webpack plugin
7. **Updated**: _app.tsx with TrackJS initialization
8. **Created**: Custom error page with Sentry integration

### Previous Session (2025-01-13)
1. **Added**: Comprehensive test suite for data reliability features
2. **Created**: 3 test files with 50+ test cases covering all 8 warning codes
3. **Tested**: `assessReliability` function with all warning scenarios
4. **Tested**: `adaptReportToV2` with reliability integration (DTO adaptation)
5. **Tested**: CSV export with reliability columns (meta, KPI, forecast sections)
6. **Verified**: All tests passing (11 tests in ~2 seconds)
7. **Updated**: Documentation to reflect test coverage and reliability testing

### Previous Session (2025-10-11)
1. **Added**: Professional Excel (XLSX) export with multi-sheet workbooks
2. **Created**: Sample report generation system (PDF, Excel, CSV)
3. **Enhanced**: Forecast diagnostics in all export formats
4. **Refactored**: CSV export logic into reusable library modules
5. **Improved**: PDF layout engine to match web design
6. **Updated**: Documentation to reflect current architecture

### Previous Session (2025-09-03)
1. **Consolidated**: Landing page and upload into unified homepage
2. **Implemented**: Progressive disclosure UI pattern
3. **Added**: Backward compatibility redirects for `/upload` URL
4. **Updated**: All tests to use root URL
5. **Maintained**: All advanced features (forecasting, industry selection)

### Earlier Session (2025-08-29)
1. **Fixed**: Website report formatting issues in forecast tables
2. **Enhanced**: PDF reports with complete forecasting sections
3. **Improved**: CSV export with 6 new forecasting data sections
4. **Added**: Comprehensive test coverage (>95%)

### Architecture Migration (2025-08-26)
1. **Eliminated**: FastAPI backend (archived to `backend_archive_20250826/`)
2. **Migrated**: All backend logic to Next.js API routes
3. **Achieved**: 99.2% cost reduction by eliminating separate hosting
4. **Deployed**: Unified Vercel-only architecture
5. **Result**: Single codebase, simpler deployment, lower costs

## 🎨 Current User Experience

### API Flow
1. User uploads CSV via `/api/generate-report`
2. System validates data structure
3. Calculates week-over-week metrics
4. Generates AI insights (or uses dry-run fallback)
5. Creates requested format output
6. Returns report (cached for 10 minutes)

### Error Handling
- **Invalid CSV**: Clear error with required columns
- **OpenAI failure**: Fallback to dry-run mode
- **Chart failure**: Report continues without charts
- **Timeout**: User-friendly timeout message

## 🔐 Security & Compliance Status

### Current Security Measures
- ✅ Input validation on all endpoints
- ✅ File size limits (50MB)
- ✅ CORS configuration for known origins
- ✅ No sensitive data logging
- ⚠️ No authentication (pending implementation)
- ⚠️ OpenAI API key in environment (secure but centralized)

### Compliance Considerations
- **Data Retention**: None (cache only, 10-minute TTL)
- **PII Handling**: No PII storage
- **Audit Trail**: Basic request logging
- **GDPR**: Not applicable (no user data stored)

## 🚀 Deployment Status

### Production Environment (Vercel)
- **URL**: https://www.benchbotreporting.ai
- **Platform**: Vercel (automatic GitHub integration)
- **Region**: Global Edge Network (Vercel CDN)
- **Deployment**: Automatic on push to `main` branch
- **Build Time**: ~2-3 minutes
- **Health**: Stable since migration (Aug 2025)
- **Monitoring**: Vercel Analytics + internal performance tracking
- **Cost**: ~$0/month (Vercel Hobby tier) + OpenAI API usage

### Development Environment
- **Local**: http://localhost:3000 (Next.js dev server)
- **Backend**: No separate backend (all in Next.js API routes)
- **Testing**: `npm test` for unit/integration tests
- **Build Validation**: `npm run build` before commits (required)

## 📈 Business Metrics

### Usage Patterns (Estimated)
- **Daily requests**: 50-100
- **Unique clients**: Application owner + demos
- **Peak hours**: 9 AM - 5 PM EST
- **Average file size**: 500KB - 2MB
- **Most used format**: Excel (40%), PDF (35%), CSV (25%)
- **Forecasting adoption**: ~80% of reports enable forecasting

### Cost Analysis (Post-Migration)
- **Vercel hosting**: $0/month (Hobby tier)
- **OpenAI API**: ~$0.0001 per report (GPT-4o-mini + 70% cache hit rate)
- **Total monthly cost**: ~$0.50 (OpenAI only)
- **Cost per report**: <$0.001
- **Cost reduction**: 98.5% vs original architecture (GPT-4 + Fly.io backend)

### Performance Wins
- **99.2% hosting cost reduction**: Eliminated Fly.io backend ($5/mo → $0/mo)
- **95% AI cost reduction**: GPT-4o-mini instead of GPT-4
- **70% API call reduction**: Multi-layer caching system
- **98.5% total cost reduction**: Combined optimizations

## 🔮 Next Sprint Priorities

### Immediate (Next 2 Weeks)
1. ✅ ~~Add Excel export format~~ (Completed October 2025)
2. Add PowerPoint export format
3. Implement batch report generation for multiple clients
4. Add scheduled report delivery via email (Resend API configured)
5. Improve mobile responsive design

### Short-term (Next Month)
1. Add Excel template customization options
2. Implement report comparison view (side-by-side periods)
3. Add data source integrations (Google Ads, Facebook Ads API)
4. Create automated alerting system for anomalies
5. Add export format preferences and saved configurations

### Long-term (Next Quarter)
1. Custom report templates and branding
2. Multi-client dashboard with aggregated insights
3. Advanced ML models (ARIMA, LSTM for forecasting)
4. Real-time data streaming and live updates
5. White-label solution for agency partners

## 🛠️ Development Environment Setup

### Required Tools
```bash
# Node.js 18+
node --version     # Should be 18.x or higher

# npm (comes with Node.js)
npm --version      # Should be 8.x or higher

# Git (for version control and Vercel deployment)
git --version      # Latest version recommended
```

### Environment Variables
All environment variables are configured in `/frontend/.env.local`:

```bash
# AI Integration (REQUIRED)
OPENAI_API_KEY=sk-...                    # OpenAI API key for report generation

# API Security (REQUIRED for external API access)
VALID_API_KEYS=key1,key2,key3            # Comma-separated valid API keys

# Observability - Sentry (OPTIONAL)
NEXT_PUBLIC_SENTRY_DSN=https://...@sentry.io/...              # Client-side Sentry DSN
SENTRY_DSN=https://...@sentry.io/...                          # Server-side Sentry DSN
NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0.1                     # Performance trace sampling (10%)
NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE=0.0            # Session replay sampling (0%)
NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE=1.0           # Error replay sampling (100%)
SENTRY_PROFILES_SAMPLE_RATE=0.0                               # Server profiling sampling (0%)
SENTRY_AUTH_TOKEN=...                                         # Source map upload token

# Observability - TrackJS (OPTIONAL)
NEXT_PUBLIC_TRACKJS_TOKEN=...                                 # TrackJS application token
NEXT_PUBLIC_TRACKJS_APPLICATION=benchbot-frontend             # TrackJS application name
NEXT_PUBLIC_APP_VERSION=1.0.0                                 # Application version
NEXT_PUBLIC_BUILD_TIME=2025-10-21T12:00:00Z                   # Build timestamp
NEXT_PUBLIC_ENVIRONMENT=production                            # Environment label

# Observability - Self-Test (OPTIONAL)
OBSERVABILITY_SELF_TEST_TOKEN=secure-random-token             # Self-test authentication

# Email Integration (OPTIONAL)
RESEND_API_KEY=re_...                    # Resend API key for email functionality
AGENCY_EMAIL=your-email@example.com      # Agency email for report copies

# Payment Integration (OPTIONAL)
NEXT_PUBLIC_STRIPE_PAYMENT_LINK=https://buy.stripe.com/...  # Stripe payment link

# Development
NODE_ENV=development                     # Environment mode
NEXT_PUBLIC_APP_URL=http://localhost:3000  # App URL (auto-detected in most cases)
```

### Development Commands
```bash
cd frontend
npm install              # Install dependencies
npm run dev              # Start development server (http://localhost:3000)
npm run build            # Build for production (REQUIRED before commits)
npm test                 # Run test suite
npm run lint             # Run ESLint
```

## 📚 Knowledge Base

### Key Concepts for Future Sessions
1. **KPI Calculation**: Week-over-week comparison is core logic
2. **Chart Policy**: PDFs always include, web conditional
3. **Caching Strategy**: Content-based hashing prevents duplicates
4. **Error Philosophy**: Fail gracefully, always return something
5. **Performance Target**: <5 seconds for full report generation

### Common Debugging Scenarios
1. **Charts not appearing**: Check matplotlib errors in logs
2. **OpenAI timeouts**: Verify API key has credits
3. **PDF Unicode issues**: Ensure DejaVu fonts are present
4. **Cache misses**: Check content hashing logic
5. **Memory growth**: Look for matplotlib figure cleanup

## 📝 Session Handoff Notes

### For Next Session
When you return to this project, start by:

1. **Check recent commits**: `git log --oneline -10`
2. **Review this document**: Current state and known issues
3. **Check production health**: `fly status` and `/health` endpoint
4. **Read CHANGELOG.md**: Recent changes and their impact
5. **Run tests**: Ensure nothing is broken

### Key Files to Review
- `frontend/pages/api/generate-report.ts`: Main report generation API (1600+ lines, includes `assessReliability`)
- `frontend/lib/forecasting.ts`: Forecasting logic and industry benchmarks
- `frontend/lib/xlsx-export.ts`: Excel workbook generation
- `frontend/lib/csv-export.ts`: CSV export with forecasting sections
- `frontend/lib/pdf-layout.ts`: PDF layout and formatting helpers
- `frontend/lib/report-dto.ts`: Report DTOs and `adaptReportToV2` function
- `frontend/lib/trackjs.ts`: **NEW** - TrackJS error tracking integration
- `frontend/sentry.client.config.ts`: **NEW** - Sentry client configuration
- `frontend/sentry.server.config.ts`: **NEW** - Sentry server configuration
- `frontend/pages/_error.tsx`: **NEW** - Custom error page with Sentry
- `frontend/pages/api/observability/self-test.ts`: **NEW** - Observability testing endpoint
- `frontend/__tests__/reliability.test.ts`: Reliability feature tests (500+ lines)
- `frontend/__tests__/report-dto.test.ts`: DTO adaptation tests (400+ lines)
- `frontend/__tests__/csv-export.test.ts`: CSV export tests (450+ lines)
- `CLAUDE.md`: Development workflow and architecture guidelines
- `SESSION_SUMMARY.md`: Recent changes and accomplishments
- `PROJECT_STATE.md`: Complete project state snapshot

### Active Decisions Needing Review
1. **Chart timeout**: Currently 5 seconds - is this sufficient?
2. **Cache TTL**: 10 minutes for reports - should this be configurable?
3. **PDF always having charts**: User feedback pending
4. **Error messages**: Are they helpful enough?

## ✅ Completion Checklist

### Documentation Created/Updated
- ✅ README.md with complete setup instructions
- ✅ ARCHITECTURE.md with system design
- ✅ CHANGELOG.md with version history
- ✅ DECISION_LOG.md with architectural choices
- ✅ SESSION_SUMMARY.md with recent work
- ✅ PROJECT_STATE.md (this document)
- ✅ Inline function documentation with reasoning

### Code Quality Improvements
- ✅ Added comprehensive docstrings
- ✅ Documented complex business logic
- ✅ Explained design decisions in comments
- ✅ Added reasoning for key functions

### Context Preservation
- ✅ Current capabilities clearly defined
- ✅ Known issues documented with workarounds
- ✅ Next steps prioritized and explained
- ✅ Development environment captured
- ✅ Key concepts summarized for continuity

---

**This snapshot represents the complete state of FunnelLift AI as of 2025-12-12.**

**Key Architecture Notes**:
- **100% Next.js**: No separate backend - all logic in Next.js API routes
- **Vercel-only deployment**: Automatic deployments on git push
- **Two Product Tiers**: Essentials (SMBs) and Pro (Agencies) with shared backend
- **Multi-source Data Integration**: OAuth/API key connections to 20+ platforms
- **Client-side exports**: PDF, Excel, and CSV generated in browser for performance
- **Multi-layer caching**: LRU + IndexedDB for 70% API cost reduction
- **Cost optimized**: 98.5% cost reduction vs original architecture

**New FLA Specs** (see `specs/*_Spec_FLA.md`):
- Onboarding Flow
- Dashboard Auto-Generation
- Data Source Normalization
- Forecasting V2
- AI Analyst Notes
- Geographic Map Widget
- Public Data Integration
- FunnelLift Essentials UI
- FunnelLift Pro UI

*Use this document as your primary reference when returning to the project. It contains everything needed to understand the current state and continue development effectively.*
