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


## Project Overview

BenchBot is a comprehensive business intelligence platform that converts CSV marketing reports into AI-generated strategic insights, forecasting projections, and professional PDF reports. The application uses a unified architecture:

**Architecture**: Vercel-only deployment with Next.js full-stack application
- **Frontend**: React with TypeScript, Tailwind CSS, dynamic imports for performance
- **API Routes**: Next.js API routes handle all backend logic (CSV processing, OpenAI integration)
- **AI Integration**: OpenAI GPT-4o-mini for cost optimization (95% cheaper than GPT-4)
- **Caching**: Multi-layer LRU + IndexedDB caching for 70% API cost reduction
- **Security**: Server-side API key validation, comprehensive type guards, input sanitization

**Key Features**:
- Strategic forecasting with industry benchmarking
- Real-time data processing with caching optimization
- Professional PDF generation with client-side rendering
- Comprehensive CSV export with structured data sections
- Enhanced accessibility (WCAG 2.1 AA compliance)
- Production-ready monitoring and error handling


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
- `pages/index.tsx` - Landing page with API key purchase and sample report
- `pages/upload.tsx` - Main upload interface with forecasting options and enhanced validation
- `pages/index-simplified.tsx` - Alternative landing page design

#### API Routes (Replaces FastAPI backend)
- `pages/api/generate-report.ts` - **MAIN API**: CSV processing, OpenAI integration, caching
- `pages/api/health.ts` - Health checks and system validation
- `pages/api/send-email.ts` - Email delivery for reports  
- `pages/api/create-sample-pdf.ts` - Sample PDF generation

#### Components (Enhanced with Performance & Security)
- `components/MetricTable.tsx` - KPI display with accessibility compliance
- `components/DataWarnings.tsx` - Quality alerts and confidence indicators
- `components/SpendChangeAnalysis.tsx` - AI-powered insights display
- `components/ClientCharts.tsx` - Interactive Recharts with responsive design
- `components/PDFGenerator.tsx` - Client-side PDF generation (jsPDF-based)
- `components/CSVExporter.tsx` - Multi-section data export
- `components/ForecastingInsights.tsx` - Strategic forecasting display

#### Utilities & Infrastructure
- `lib/cache-manager.ts` - **CRITICAL**: LRU + IndexedDB multi-layer caching system
- `lib/type-guards.ts` - **NEW**: Comprehensive runtime type validation
- `lib/forecasting.ts` - Forecasting algorithms and industry benchmarking
- `lib/performance-monitor.ts` - Performance tracking and optimization

#### Security & Performance Architecture
- **Caching**: 30-minute TTL for OpenAI responses, persistent client-side storage
- **Type Safety**: Runtime validation with comprehensive type guards
- **Bundle Optimization**: Dynamic imports, code splitting, removed heavy dependencies  
- **Security**: Server-side API key validation, input sanitization, no sensitive data logging


### Core Data Models (Pydantic Schemas)
The system uses structured Pydantic models in `benchbot_schema.py`:
- `ClientReportV1` - Main report structure containing client data, metrics, insights, and recommendations
- `MetricDelta` - Represents metric changes with current/previous values and percentage change
- `ChannelInsight` - Channel-specific analysis with summary and bullet points
- `Recommendation` - Structured recommendations with horizons (immediate/short_term/mid_term)
- `MonitoringPlan` - Daily monitoring tasks and alert configurations


### Key Data Flow
1. CSV files uploaded via frontend upload page using `papaparse` for client-side parsing
2. Backend processes CSV using pandas and validates data structure
3. OpenAI API generates insights based on metric changes and trends
4. Structured data follows `ClientReportV1` schema from `benchbot_schema.py`
5. Reports formatted using utilities in `benchbot_format.py` with specific formatting for currency/percentage metrics
6. PDF generation uses fpdf2 with DejaVu Unicode fonts for professional output with custom header/section styling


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


#### Backend PDF Generation (Legacy - `/backend`)
- Custom `_PDF` class extends FPDF with Unicode font support
- Uses DejaVuSans TTF fonts from `/backend/fonts/` directory for Unicode character rendering
- Matplotlib integration for chart generation with headless rendering (`Agg` backend)
- Text sanitization via `_clean_text()` function for PDF compatibility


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
- `openai@^4.20.0` - OpenAI GPT integration (server-side)
- `papaparse@^5.4.1` - CSV parsing and validation
- `formidable@^3.5.1` - File upload handling in API routes

### UI & Interactivity
- `recharts` - Interactive charts and data visualization  
- `react-dropzone` - Drag & drop file uploads
- `react-markdown@^8.0.7` + `remark-gfm@^3.0.1` - Markdown rendering
- `jspdf@^2.5.1` - Client-side PDF generation (replaced html2canvas)

### Development & Testing
- `jest` + `@testing-library/react` - Unit testing framework
- `@testing-library/jest-dom` - DOM testing utilities  
- `eslint` + `@typescript-eslint/*` - Code linting and quality
- `prettier` - Code formatting

### Performance & Security
- **Removed**: `html2canvas` (1.4MB bundle size reduction)
- **Added**: Dynamic imports for code splitting
- **Enhanced**: Runtime type validation with custom type guards


## Key Metrics Processing


The system processes marketing metrics in this strict order:
`["Spend","Impressions","Clicks","Leads","Conversions","CPL","CVR","CPA","CTR"]`


Metric formatting rules in `benchbot_format.py`:
- Currency metrics (`{"Spend", "CPL", "CPA", "Cost", "Cost per Lead", "Cost per Acquisition"}`) formatted as currency
- Percentage metrics (`{"CTR", "CVR", "Conversion Rate", "Click-Through Rate"}`) formatted as percentages
- Percentage change calculations handle division by zero gracefully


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

### Legacy Backend Note
The FastAPI backend has been archived to `backend_archive_20250826/` and is no longer deployed. All functionality has been migrated to Next.js API routes for 99.2% cost reduction.

**Testing**: Use `npm run build` and local testing - no Python commands needed.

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
