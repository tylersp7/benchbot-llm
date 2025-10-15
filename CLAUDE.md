# CLAUDE.md


This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.


## Documentation Guidelines for This Project


### Core Documentation Principles


When working on this project, ALWAYS follow these documentation approaches:


#### 1. Documentation As You Work
- Generate detailed comments explaining reasoning and approach for complex logic
- Create or update README files that capture the current state after changes
- Output session summaries documenting progress and decisions made
- Include "why" not just "what" in all documentation


#### 2. Context-Building Requirements
- **Document reasoning**: Explain your approach and thought process as you implement features
- **Create summaries**: Generate a summary of changes made and next steps at the end of each session
- **Project overviews**: Maintain PROJECT_STATE.md with current capabilities and known issues
- **Decision logging**: Record architectural decisions in DECISION_LOG.md with alternatives considered


#### 3. File-Based Continuity Strategy
- The code itself is our "memory" - make it self-documenting with comprehensive comments
- Include detailed docstrings for all functions explaining:
 - Purpose and business context
 - Design decisions and trade-offs
 - Complex logic reasoning
 - Error handling approach
- Maintain these key documentation files:
 - `README.md` - Current state and setup instructions
 - `ARCHITECTURE.md` - System design and data flow
 - `CHANGELOG.md` - Detailed change history
 - `DECISION_LOG.md` - Architectural choices with reasoning
 - `SESSION_SUMMARY.md` - Recent work and outcomes
 - `PROJECT_STATE.md` - Complete system snapshot


### Documentation Standards for Code


#### Function Documentation Template
```python
def function_name(params):
   """
   Brief description of what the function does.
  
   REASONING:
   Explain why this function exists and the approach taken.
  
   DESIGN DECISIONS:
   - Decision 1: Reasoning
   - Decision 2: Trade-offs considered
  
   Args:
       param1: Description with business context
       param2: Description with constraints
      
   Returns:
       Description of return value and format
      
   Notes:
       Any important implementation details or warnings
   """
```


#### When Making Changes
1. Update relevant documentation files immediately
2. Add inline comments explaining non-obvious logic
3. Update the SESSION_SUMMARY.md with work done
4. If introducing new patterns, document in ARCHITECTURE.md
5. For significant choices, add entry to DECISION_LOG.md


### Session Workflow


#### At Session Start
1. Review PROJECT_STATE.md for current system state
2. Check CHANGELOG.md for recent changes
3. Check all SESSION_SUMMARY.md files in the main directory for updates
4. Read any TODO items or known issues
5. Create a todo list using TodoWrite tool


#### During Development - MANDATORY WORKFLOW
1. Document reasoning as you make decisions
2. Plan changes including test coverage and security considerations  
3. Implement with comprehensive comments to complex code
4. Update documentation files as you go
5. Track progress with TodoWrite tool

#### BEFORE EVERY COMMIT - MANDATORY CHECKLIST ✅
**CRITICAL**: Never commit without completing ALL these steps:

6. **Run comprehensive code review** using code-reviewer subagent
   - Review for security vulnerabilities (API keys, data exposure, input validation)
   - Check performance implications and optimization opportunities
   - Verify code quality, type safety, and error handling
   - Ensure architectural consistency and best practices

7. **Run local tests and build validation**
   - Execute `npm run build` to verify TypeScript compilation
   - Run `npm test` (if tests pass - skip if pre-existing test syntax errors)
   - Validate that critical functionality works as expected
   - Check for any breaking changes or regressions

8. **Update documentation comprehensively**
   - Update SESSION_SUMMARY.md with detailed changes made
   - Update ARCHITECTURE.md if system design changed
   - Update this CLAUDE.md if workflow or architecture changed
   - Ensure inline code comments explain complex logic

9. **Security validation checklist**
   - Verify no hardcoded API keys, secrets, or credentials in code
   - Check that sensitive data is not logged or exposed
   - Validate input sanitization and type guards are in place
   - Confirm environment variables are properly configured

10. **Commit with detailed message and deploy**
    - Use structured commit messages explaining what, why, and impact
    - Include security/performance improvements in commit message
    - Push to trigger automated deployment
#### At Session End
1. Update SESSION_SUMMARY.md with:
  - Problems solved
  - Changes made
  - Testing performed
  - Next steps
2. Update PROJECT_STATE.md if capabilities changed
3. Commit all documentation with code changes
4. Leave clear handoff notes for next session


## BenchBot-Specific Sub-Agents

### When to Use Specialized Sub-Agents

The BenchBot project has 3 specialized sub-agents configured in `.claude/agents/`. Use these proactively for specific workflows:

#### 1. benchbot-context-curator
**Purpose**: Knowledge librarian and pre-work briefing specialist
**Use When**:
- Starting a new feature or change (get situational awareness)
- Need to understand current system state and recent changes
- Looking for specific documentation or past decisions
- Need to identify which files/modules will be affected by a change

**Capabilities**:
- Parses `PROJECT_STATE.md`, `SESSION_SUMMARY.md`, `ARCHITECTURE.md`, `docs/AGENT_NOTES.md`
- Tracks security/performance alerts from audit reports
- Cross-links relevant documentation, scripts, and assets
- Provides concise briefings with file references and recommended next steps

**Example Usage**:
```
Before implementing forecast accuracy tracking UI:
1. Launch benchbot-context-curator
2. Request briefing on forecasting system and UI patterns
3. Get list of affected components and documentation to update
4. Receive recommendation to handoff to benchbot-frontend-specialist
```

#### 2. benchbot-frontend-specialist
**Purpose**: Feature delivery specialist for Next.js frontend
**Use When**:
- Implementing new UI components or pages
- Modifying existing React components
- Working on Tailwind styling or responsive design
- Adding new API routes in `pages/api/`
- Need to maintain UX consistency with established patterns

**Capabilities**:
- Follows component patterns from `ARCHITECTURE.md` and `frontend/DEV_QUICKSTART.md`
- Maintains naming conventions (PascalCase components, camelCase utilities)
- Creates/updates associated tests under `frontend/__tests__/`
- Runs quality checks (`npm run lint`, `npm run type-check`, `npm run test:unit`)
- Documents work in `frontend/SESSION_SUMMARY.md`

**Example Usage**:
```
When adding AccuracyChip and ConfidenceBadge components:
1. Launch benchbot-frontend-specialist
2. Provide component specifications and design requirements
3. Agent creates components following project patterns
4. Agent updates tests and runs quality checks
5. Agent hands off to benchbot-quality-ops for validation
```

#### 3. benchbot-quality-ops
**Purpose**: Testing, CI, and release guardrails enforcer
**Use When**:
- Ready to commit changes (pre-commit validation)
- Need comprehensive test suite execution
- Running security audits or performance checks
- Verifying documentation completeness
- Certifying deployment readiness

**Capabilities**:
- Executes test suites (unit, integration, e2e, performance, security)
- Runs `npm run test:all`, `npm run test:ci`, `npm run security:audit`
- Monitors security/performance reports
- Verifies documentation updates align with `CLAUDE.md` mandates
- Produces deployment certification with risk assessment

**Example Usage**:
```
Before committing security fixes:
1. Launch benchbot-quality-ops
2. Request comprehensive validation of changes
3. Agent runs all test suites and security audits
4. Agent verifies documentation completeness
5. Agent provides go/no-go decision for deployment
```

### Recommended Agent Workflow

**For Large Features** (like forecast accuracy tracking):
1. **benchbot-context-curator** → Get system overview and identify affected areas
2. **benchbot-frontend-specialist** → Implement frontend components and API routes
3. **benchbot-quality-ops** → Validate, test, and certify for deployment
4. **code-reviewer** (built-in) → Security and performance review before final commit

**For Bug Fixes or Small Changes**:
1. **benchbot-context-curator** → Understand current behavior and locate issue
2. Direct implementation (or **benchbot-frontend-specialist** if UI-focused)
3. **benchbot-quality-ops** → Quick validation before commit

**For Documentation Updates**:
1. **benchbot-context-curator** → Identify what needs updating
2. Direct documentation edits
3. **benchbot-quality-ops** → Verify completeness

### Integration with Mandatory Checklist

The sub-agents complement (but don't replace) the mandatory pre-commit checklist:

**Step 6** (Code Review): Use **code-reviewer** agent for security/performance analysis
**Step 7** (Tests): Use **benchbot-quality-ops** for comprehensive test execution
**Step 8** (Documentation): Use **benchbot-context-curator** to verify completeness

**Note**: Always run the built-in **code-reviewer** agent before commits for security validation.


## Project Overview

BenchBot is a comprehensive business intelligence platform that converts CSV marketing reports into AI-generated strategic insights, forecasting projections, and professional PDF reports. The application uses a unified architecture:

**Architecture**: Vercel-only deployment with Next.js full-stack application
- **Frontend**: React with TypeScript, Tailwind CSS, dynamic imports for performance
- **API Routes**: Next.js API routes handle all backend logic (CSV processing, OpenAI integration)
- **AI Integration**: OpenAI GPT-4o-mini for cost optimization (95% cheaper than GPT-4)
- **Caching**: Multi-layer LRU + IndexedDB caching for 70% API cost reduction
- **Security**: Server-side API key validation, comprehensive type guards, input sanitization

**Key Features**:
- Strategic forecasting with industry benchmarking (5 major sectors)
- Real-time data processing with multi-layer caching (70% cost reduction)
- Professional PDF generation with client-side rendering (jsPDF)
- **NEW: Professional Excel (XLSX) export** with multi-sheet workbooks (ExcelJS)
- Comprehensive CSV export with 6 forecasting data sections
- Sample report generation for demonstrations
- Unified single-page application experience
- Enhanced accessibility (WCAG 2.1 AA compliance)
- Production-ready monitoring and error handling
- Winsorization and anomaly detection for data quality


## Development Commands

### Local Development (Unified Next.js Application)
```bash
cd frontend
npm install              # Install dependencies
npm run dev              # Start development server (http://localhost:3000)
npm run build            # Build for production (REQUIRED before commits)
npm run start            # Start production server
npm run lint             # Run ESLint
npm test                 # Run test suite (skip if syntax errors exist)
```

### Required Pre-Commit Commands
```bash
# MANDATORY before every commit:
npm run build            # Verify TypeScript compilation and production readiness
npm run lint             # Check code quality and style
npm test                 # Run tests (if they pass - skip if pre-existing errors)

# Deploy (triggers automatically on push to main)
git push                 # Triggers Vercel auto-deployment
```

### Architecture Migration Note
**IMPORTANT**: The backend has been eliminated and archived to `backend_archive_20250826/`. All backend functionality has been migrated to Next.js API routes in `frontend/pages/api/`. This achieves 99.2% cost reduction while maintaining all functionality.


## Architecture

### Unified Next.js Structure (`/frontend`)

#### Core Pages
- `pages/index.tsx` - **Unified homepage**: Landing + upload + results (progressive disclosure)
- `pages/upload.tsx` - Redirect to root for backward compatibility
- `pages/index-simplified.tsx` - Alternative landing page design (not in use)

#### API Routes (100% Next.js - No Separate Backend)
- `pages/api/generate-report.ts` - **MAIN API**: CSV processing, OpenAI, caching (1600+ lines)
- `pages/api/generate-pdf-report.ts` - Server-side PDF generation endpoint
- `pages/api/generate-report-csv.ts` - CSV export endpoint with forecasting
- `pages/api/generate-report-xlsx.ts` - **NEW**: Excel export endpoint
- `pages/api/sample-report.ts` - Sample report HTML view
- `pages/api/sample-report.pdf.ts` - Sample PDF download
- `pages/api/sample-report.xlsx.ts` - **NEW**: Sample Excel download
- `pages/api/health.ts` - Health checks and system validation
- `pages/api/send-email.ts` - Email delivery (Resend API - configured but inactive)

#### Components (Client-Side Rendering)
- `components/MetricTable.tsx` - KPI display with accessibility compliance
- `components/DataWarnings.tsx` - Quality alerts and confidence indicators
- `components/SpendChangeAnalysis.tsx` - AI-powered insights display
- `components/ClientCharts.tsx` - Interactive Recharts with responsive design
- `components/PDFGenerator.tsx` - Client-side PDF generation (jsPDF-based)
- `components/CSVExporter.tsx` - CSV download button (uses lib/csv-export.ts)
- `components/ExcelExporter.tsx` - **NEW**: Excel download button (uses lib/xlsx-export.ts)
- `components/ForecastingInsights.tsx` - Strategic forecasting display

#### Library Modules (Reusable Logic)
- `lib/cache-manager.ts` - **CRITICAL**: LRU + IndexedDB multi-layer caching (70% cost reduction)
- `lib/forecasting.ts` - Forecasting algorithms and industry benchmarking (500+ lines)
- `lib/csv-export.ts` - **NEW**: CSV generation with 6 forecasting sections (411 lines)
- `lib/xlsx-export.ts` - **NEW**: Excel workbook generation with multi-sheet structure (310 lines)
- `lib/pdf-layout.ts` - PDF layout helpers and formatting utilities (194 lines)
- `lib/sample-report.ts` - **NEW**: Sample report data generation (322 lines)
- `lib/report-dto.ts` - Report data transfer objects and type definitions
- `lib/type-guards.ts` - Comprehensive runtime type validation
- `lib/performance-monitor.ts` - Performance tracking and optimization

#### Security & Performance Architecture
- **Caching**: 30-minute TTL for OpenAI responses, persistent client-side storage
- **Type Safety**: Runtime validation with comprehensive type guards
- **Bundle Optimization**: Dynamic imports, code splitting, removed heavy dependencies  
- **Security**: Server-side API key validation, input sanitization, no sensitive data logging


### Core Data Models (TypeScript Interfaces)
**Note**: The system now uses TypeScript interfaces instead of Pydantic models (backend eliminated).

All interfaces defined in `frontend/pages/api/generate-report.ts` and `frontend/lib/report-dto.ts`:
- `ClientReport` - Main report structure with metrics, insights, forecasting data
- `MetricDelta` - Metric changes with current/previous values, confidence scores, trend direction
- `ForecastProjection` - Trend projections with confidence intervals
- `IndustryBenchmark` - Industry comparison data for 5 sectors
- `GrowthOpportunity` - Strategic recommendations with effort/impact estimates
- `DataWarning` - Data quality alerts (low sample, anomaly, tracking issues)
- `ConfidenceDetail` - Detailed confidence diagnostics with scoring breakdown
- `ForecastingResult` - Complete forecasting output structure


### Key Data Flow (100% Next.js)
1. CSV files uploaded via drag-and-drop on unified homepage (`pages/index.tsx`)
2. Client-side parsing with `papaparse` for immediate validation
3. API route `generate-report.ts` processes CSV data:
   - Daily aggregation and winsorization for outlier handling
   - Anomaly detection and confidence scoring
   - Optional forecasting with industry benchmarking
4. OpenAI GPT-4o-mini generates strategic insights (server-side, cached)
5. Multi-format output generation:
   - **Web UI**: React components render interactive report
   - **PDF**: Client-side jsPDF generation with enhanced layout
   - **CSV**: Multi-section export with forecasting diagnostics
   - **Excel**: Multi-sheet workbook with professional formatting
6. All exports use client-side generation for performance and cost optimization


### PDF Generation Architecture


**UPDATED 2025-09-03**: PDF generation enhanced with enterprise-grade security, type safety, and visual design improvements.


#### Frontend PDF Generation (`components/PDFGenerator.tsx`)
- **Text-based PDF generation**: Uses jsPDF with native text rendering (replaced html2canvas image approach)
- **Multi-page support**: Automatic page breaks with smart content flow across pages
- **Website-style design**: Professional KPI cards, gradient headers, and enhanced visual formatting
- **Complete forecasting integration**: All forecasting insights, trend projections, and industry benchmarks preserved
- **Enterprise security**: Comprehensive text sanitization, input validation, and XSS protection
- **Type safety system**: PDF constants, color theme system, and readonly array compatibility
- **Error handling**: Robust null/undefined checks and graceful fallbacks for malformed data
- **File size optimization**: Reduced from 19MB (single-page image) to ~50KB (multi-page text)
- **Content preservation**: Maintains all visual hierarchy, colors, and formatting from original design
- **Security**: Uses `sanitizeText()` for all user-generated content and safe filename generation


#### Key Features:
- **Automatic pagination**: `checkPageBreak()` function manages content flow across pages
- **Professional formatting**: Proper fonts, colors, spacing, and page numbering
- **Comprehensive sections**: Header, KPI summary, spend analysis, executive summary, analyst notes, forecasting insights
- **Value formatting**: Currency, percentage, and numeric formatting with error handling
- **Performance**: Fast generation without DOM manipulation or canvas rendering


#### PDF Enhancement Details (2025-09-03):

##### Security & Type Safety System
- **PDF Constants**: Centralized configuration system for margins, heights, and spacing
- **Color Theme System**: Type-safe `PDF_COLORS` with readonly/mutable array conversion via `toMutableColor()`
- **Text Sanitization**: Unified `sanitizeForPDF()` function removing dangerous control characters
- **Input Validation**: `isValidPercentage()` and `isValidNumeric()` with bounds checking
- **Regex Safety**: Error boundaries around all parsing operations

##### Visual Design Enhancements
- **Website-Style KPI Cards**: Professional cards with proper spacing, colors, and visual hierarchy
- **Gradient Header Design**: Indigo to purple gradient matching website branding
- **Trend Visualization**: Color-coded trend indicators (green for positive, red for negative)
- **Confidence Badges**: Visual badges for high/medium/low confidence levels
- **Professional Layout**: Enhanced section headers, proper spacing, and consistent formatting

##### Comprehensive Test Coverage
- **Unit Tests** (60+ test cases): Component rendering, security, formatting, forecasting integration
- **Integration Tests**: End-to-end generation with complete report data validation
- **Performance Tests**: Scalability benchmarks and memory usage validation
- **Security Tests**: XSS prevention, input validation, and sanitization verification


### Excel Export Architecture

**ADDED 2025-10-11**: Professional Excel workbook generation with comprehensive forecasting data.

#### Excel Generation (`lib/xlsx-export.ts`)
- **Multi-sheet workbooks**: Uses ExcelJS library for professional Excel files
- **5 data sheets**: Executive Summary, Detailed Metrics, Forecasting Insights, Data Quality, Raw Data
- **Professional styling**: Branded colors, auto-sized columns, frozen headers
- **Cell formatting**: Currency, percentages, numbers with proper precision
- **Metadata inclusion**: Report info, generation timestamp, data quality notes
- **File size**: Typically 200-500KB for standard reports
- **Client-side generation**: No server overhead, instant downloads

#### Excel Workbook Structure:
1. **Executive Summary**: Key metrics with period comparison and confidence scores
2. **Detailed Metrics**: Full KPI breakdown with methodology notes
3. **Forecasting Insights**: Trend projections, industry benchmarks, growth opportunities
4. **Data Quality**: Confidence diagnostics, anomaly flags, data warnings
5. **Raw Data**: Complete dataset for custom pivot tables and analysis

#### Backend PDF Generation (Archived - `backend_archive_20250826/`)
- **Status**: ✅ Replaced by client-side jsPDF generation
- **Reason**: Eliminated to reduce hosting costs and improve performance
- **Migration Date**: August 26, 2025
- **Cost Impact**: 99.2% cost reduction (no Fly.io hosting)


### Authentication & Multi-Tenancy Architecture (Spec #5)

**ADDED 2025-10-15**: Enterprise-grade authentication with Clerk for multi-tenancy and RBAC.

#### Authentication System (`lib/auth.ts` - 511 lines)
- **Provider**: Clerk (clerk.com) with OAuth, magic links, and org management
- **Role Hierarchy**: OWNER > ADMIN > ANALYST > VIEWER > CLIENT
- **Permission Matrix**: 6 granular permissions (canView, canDownload, canCreate, canManageMembers, canConfigure, canTransferOwnership)
- **Org-Scoped Security**: Cross-org access explicitly denied at multiple layers
- **Audit Logging**: Framework for tracking sensitive actions (console MVP, DB in Phase 3)
- **Server-Side Only**: All auth checks happen server-side, never trust client

#### Key Auth Functions
```typescript
// Core authentication
requireAuthOrg(): Promise<AuthContext>  // Require auth + org context
requireRole(roles: Role[]): Promise<AuthContext>  // RBAC enforcement
getAppRole(orgId, userId): Promise<Role>  // Get user's role in org

// Org-scoped validation
validateOrgScopedRequest(payload, authContext): void  // Prevent cross-org access
requireSameOrg(resourceOrgId, authOrgId): void  // Validate resource ownership

// Permission checks
canView(role): boolean  // View reports
canDownload(role): boolean  // Download PDF/Excel/CSV
canCreate(role): boolean  // Generate new reports
canManageMembers(role): boolean  // Invite/remove members
canConfigure(role): boolean  // Org settings

// Audit logging
audit(entry: AuditLogEntry): Promise<void>  // Log sensitive actions
auditReportDownload(ctx, reportId, format): Promise<void>  // Log downloads
auditReportGeneration(ctx, reportData): Promise<void>  // Log report creation
```

#### Middleware Protection (`middleware.ts`)
- **Edge Runtime**: Session validation before any route handler
- **Public Routes**: `/`, `/sign-in`, `/sign-up`, `/health`, `/api/health`, `/api-docs`
- **Protected Routes**: `/org/*`, `/api/*` (requires authentication)
- **Automatic Redirects**: Unauthenticated → `/sign-in?redirect_url=<original>`
- **Clerk v5 API**: Uses modern `clerkMiddleware` (not deprecated `authMiddleware`)

#### Authentication Pages
- **Sign-In** (`pages/sign-in/[[...sign-in]].tsx`): Email, OAuth (Google/Microsoft), magic links
- **Sign-Up** (`pages/sign-up/[[...sign-up]].tsx`): Registration with email verification
- **Org Switcher** (`components/OrgSwitcher.tsx`): Switch between organizations

#### Secured API Endpoints
**Pattern Applied To**:
- `pages/api/generate-pdf-report.ts` - PDF downloads
- `pages/api/generate-report-xlsx.ts` - Excel downloads

**Security Checks (in order)**:
1. Authenticate user with required roles
2. Verify user has download permission
3. Validate org-scoped access (cross-org denied)
4. Audit log the download with format metadata
5. Process request and return data

Example:
```typescript
// SPEC #5: Authenticate and authorize user
const authContext = await authenticateApiRequest(req, ['VIEWER', 'CLIENT', 'ANALYST', 'ADMIN', 'OWNER']);

// Verify user has download permission
if (!canDownload(authContext.role!)) {
  return res.status(403).json({ error: 'Forbidden - Insufficient permissions' });
}

// Validate org-scoped access
validateOrgScopedRequest({ report }, authContext);

// Audit log the download
await auditReportDownload(authContext, reportId, 'pdf');
```

#### Security Architecture
**Multi-Layer Protection**:
1. **Edge Middleware**: Session validation before route handlers
2. **API Route Auth**: Per-route authentication and authorization
3. **Org-Scoped Validation**: Prevents cross-org data access
4. **Role-Based Permissions**: Granular access control (6 permission types)
5. **Audit Logging**: Track all sensitive actions for compliance

**Security Best Practices**:
- ✅ HTTP-only cookies (cannot be accessed by JavaScript)
- ✅ SameSite=Strict (CSRF protection)
- ✅ Secure flag (HTTPS only in production)
- ✅ Server-side only validation (never trust client)
- ✅ No sensitive data in middleware or client code
- ✅ Cross-org access explicitly denied

#### Implementation Status (MVP Complete - Phase 1-2)
**✅ Completed**:
- Core auth framework with Clerk integration
- Role hierarchy and permission matrix
- Middleware-level route protection
- Secured download APIs (PDF, Excel)
- Org switcher component
- Audit logging framework (console only)
- Comprehensive documentation (580-line setup guide)

**⏳ Future Phases (13-18 days)**:
- Phase 3: Database integration (PostgreSQL + Prisma)
- Phase 4: Member management UI (invite, remove, role change)
- Phase 5: Rate limiting, S3 storage, audit log viewer
- Phase 6: SSO/SAML, demo mode, forecast accuracy tracking
- Phase 7: Comprehensive testing (unit, integration, E2E, security)

#### Documentation Files
- `frontend/AUTH_SETUP_GUIDE.md` (580 lines): Complete Clerk configuration walkthrough
- `frontend/AUTH_IMPLEMENTATION_CHECKLIST.md` (380 lines): Phase-by-phase implementation roadmap
- `frontend/AUTH_CODE_REVIEW.md`: Enterprise-grade code review (A grade security)
- `frontend/.env.example`: Updated with Clerk variables and security notes

#### Environment Variables (Auth-Specific)
```bash
# Clerk Authentication (REQUIRED for Spec #5)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...  # Safe for client-side
CLERK_SECRET_KEY=sk_live_...  # MUST be server-side only

# API Documentation Password (REQUIRED)
SWAGGER_UI_PASSWORD=your-secure-password  # Server-side only (NO NEXT_PUBLIC_ prefix)
```

#### Working with Auth Code
**When Modifying Auth**:
1. Read `AUTH_SETUP_GUIDE.md` for Clerk configuration details
2. Review `AUTH_CODE_REVIEW.md` for security best practices
3. Test locally with real Clerk keys (placeholder keys fail build)
4. Verify org-scoped access controls are maintained
5. Update audit logging for new sensitive actions
6. Run security validation before commit

**When Adding New Protected Routes**:
1. Add auth imports: `import { authenticateApiRequest, ... } from '@/lib/auth'`
2. Authenticate at start of handler: `const authContext = await authenticateApiRequest(req, minRoles)`
3. Validate org ownership: `validateOrgScopedRequest(payload, authContext)`
4. Add audit logging: `await audit({ orgId, userId, action, ... })`

**When Adding New Permissions**:
1. Update `PERMISSIONS` const in `lib/auth.ts`
2. Add helper function: `export function canNewAction(role: Role): boolean`
3. Use in API routes: `if (!canNewAction(authContext.role!)) { return 403; }`
4. Document in `AUTH_SETUP_GUIDE.md`


## Environment Variables

### Required Environment Variables (.env.local)
```bash
# AI Integration (REQUIRED)
OPENAI_API_KEY=sk-...                    # OpenAI API key for report generation

# API Security (REQUIRED) 
VALID_API_KEYS=key1,key2,key3            # Comma-separated valid API keys for client access

# Email Integration (OPTIONAL)
RESEND_API_KEY=re_...                    # Resend API key for email functionality
AGENCY_EMAIL=your-email@example.com      # Agency email for report copies

# Payment Integration (OPTIONAL)  
NEXT_PUBLIC_STRIPE_PAYMENT_LINK=https://buy.stripe.com/...  # Stripe payment link

# Development
NODE_ENV=development                     # Environment mode
NEXT_PUBLIC_APP_URL=http://localhost:3000  # App URL (auto-detected in most cases)
```

### Security Notes
- **NEVER** use `NEXT_PUBLIC_` prefix for sensitive keys (exposes to client)
- **ALWAYS** validate API keys server-side only
- **NEVER** log sensitive data or API keys in production


## Key Dependencies

### Core Dependencies (Production)
- `next@14.2.32` - Full-stack React framework with API routes
- `react@18.2.0` + `react-dom@18.2.0` - UI framework
- `typescript` - Type safety and development experience
- `tailwindcss` - Utility-first CSS framework

### AI & Data Processing
- `openai@^4.20.0` - OpenAI GPT-4o-mini integration (server-side, 95% cost reduction)
- `papaparse@^5.4.1` - CSV parsing and validation (client & server)
- `formidable@^3.5.1` - File upload handling in API routes

### Export & Output Formats
- `jspdf@^2.5.1` - Client-side PDF generation (replaced html2canvas, 1.4MB saved)
- `exceljs@^4.4.0` - **NEW**: Professional Excel workbook generation (multi-sheet)
- `recharts` - Interactive charts and data visualization (client-side)

### UI & Interactivity
- `react-dropzone` - Drag & drop file uploads with validation
- `react-markdown@^8.0.7` + `remark-gfm@^3.0.1` - Markdown rendering for insights
- Dynamic imports for code splitting and performance

### Development & Testing
- `jest` + `@testing-library/react` - Unit testing framework
- `@testing-library/jest-dom` - DOM testing utilities  
- `eslint` + `@typescript-eslint/*` - Code linting and quality
- `prettier` - Code formatting

### Performance & Security Optimizations
- **Removed**: `html2canvas` (1.4MB bundle size reduction)
- **Removed**: FastAPI, pandas, matplotlib (eliminated backend)
- **Removed**: @clerk/nextjs (authentication simplified)
- **Added**: ExcelJS for professional Excel exports
- **Added**: Dynamic imports for code splitting and lazy loading
- **Enhanced**: Runtime type validation with custom type guards
- **Enhanced**: Multi-layer caching (LRU + IndexedDB) for 70% API cost reduction
- **Cost Impact**: 98.5% total cost reduction (95% AI + 70% caching + 99.2% hosting)


## Key Metrics Processing

The system now calculates **11 marketing KPIs** with enhanced confidence scoring:

**Primary Metrics**: `["Spend", "Impressions", "Clicks", "Leads", "Conversions"]`
**Efficiency Metrics**: `["CTR", "CVR", "CPL", "CPA", "CPC", "CPM"]`

### Metric Calculation Logic (in `generate-report.ts`)
- **Currency metrics** (`Spend`, `CPL`, `CPA`, `CPC`, `CPM`): Formatted as USD with proper precision
- **Percentage metrics** (`CTR`, `CVR`): Formatted as percentages with decimal precision
- **Count metrics** (`Impressions`, `Clicks`, `Leads`, `Conversions`): Formatted as whole numbers
- **Safe division**: All ratios use `safeRatio()` function to handle division by zero gracefully

### Data Quality Features
- **Winsorization**: Outliers capped at 2nd and 98th percentiles to prevent skewing
- **Anomaly detection**: IQR-based detection flags unusual data points
- **Confidence scoring**: 4-factor system (volume, stability, recency, anomaly penalty)
- **Bayesian smoothing**: Applied to CVR when click volume is low (α=1, β=20)


## Deployment

### Automated Vercel Deployment
- **Platform**: Vercel (vercel.com) with automatic GitHub integration
- **Trigger**: Automatic deployment on push to `main` branch
- **Build Command**: `npm run build` (automatically executed by Vercel)
- **Deploy Process**: 
  1. Push changes to GitHub: `git push`
  2. Vercel automatically builds and deploys
  3. New deployment available within 2-3 minutes

### Environment Configuration
**Vercel Dashboard Setup**:
1. Set `OPENAI_API_KEY` in Vercel environment variables
2. Configure `VALID_API_KEYS` for production API validation  
3. Optional: Add `RESEND_API_KEY` for email functionality
4. All other environment variables configured via `.env.local` patterns

### Production Checklist
- ✅ Environment variables configured in Vercel dashboard
- ✅ Build passes successfully (`npm run build`)
- ✅ Security review completed (no hardcoded keys)
- ✅ Performance optimized (caching, bundle size)
- ✅ Documentation updated
- ✅ Code review completed

### Deployment Commands
```bash
# Deploy to production
git add .
git commit -m "Your detailed commit message"
git push                    # Triggers automatic Vercel deployment

# Verify deployment
# Check Vercel dashboard or visit production URL
```

### Architecture Migration Summary
**Date**: August 26, 2025
**Impact**: 99.2% hosting cost reduction + simplified deployment

**What was eliminated**:
- FastAPI backend (Python) → Archived to `backend_archive_20250826/`
- Pandas data processing → Native JavaScript array operations
- Matplotlib charts → Recharts (client-side React components)
- FPDF2 PDFs → jsPDF (client-side generation)
- Fly.io hosting ($5/mo) → Vercel Hobby tier ($0/mo)
- Pydantic schemas → TypeScript interfaces

**What was migrated**:
- All business logic → Next.js API routes (`pages/api/generate-report.ts`)
- All data processing → JavaScript/TypeScript utilities
- All export generation → Client-side libraries (jsPDF, ExcelJS)
- All caching → Browser-based multi-layer system

**Result**: Single codebase, one deployment, 98.5% total cost reduction

**Testing**: Use `npm run build` and `npm test` - no Python commands needed.

---

## 🚨 CRITICAL WORKFLOW REMINDER 🚨

**ALWAYS READ THIS CLAUDE.md FILE AT THE START OF EVERY SESSION**

**NEVER COMMIT WITHOUT:**
1. ✅ Running code review with specialized security/performance agents  
2. ✅ Running `npm run build` to verify TypeScript compilation
3. ✅ Running `npm test` (if tests pass)
4. ✅ Updating SESSION_SUMMARY.md with detailed changes
5. ✅ Verifying no hardcoded API keys or sensitive data
6. ✅ Confirming input validation and type guards are in place
7. ✅ Ensuring comprehensive documentation of changes made

**SECURITY IS PARAMOUNT**: This application handles financial data and API keys. Any security vulnerability can result in significant financial damage and data exposure.

**PERFORMANCE MATTERS**: Caching, bundle optimization, and type safety directly impact user experience and operational costs.

**FOLLOW THE MANDATORY CHECKLIST EVERY TIME** - No exceptions.
