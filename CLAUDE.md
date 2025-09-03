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


#### During Development
1. Document reasoning as you make decisions
2. Plan changes including test coverage
3. Implement with security considerations
4. Add comprehensive comments to complex code
5. Update documentation files as you go
6. Run code review (subagent) BEFORE committing
7. Track progress with TodoWrite tool
8. Run comprehensive tests
9. Update documentation during development
10. Commit and deploy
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


BenchBot is a business intelligence tool that converts CSV marketing reports into AI-generated business summaries and professional PDF reports. The application consists of:


- **Frontend**: Next.js with React, TypeScript, Tailwind CSS, Clerk authentication, and Stripe payments
- **Backend**: FastAPI with OpenAI GPT integration, pandas for data processing, and PDF generation


## Development Commands


### Frontend (Next.js)
```bash
cd frontend
npm install              # Install dependencies
npm run dev              # Start development server (http://localhost:3000)
npm run build            # Build for production
npm run start            # Start production server
npm run lint             # Run ESLint
```


### Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt    # Install Python dependencies
uvicorn benchbot_api:app --reload  # Start development server (http://localhost:8000)
```


### Full Local Setup
```bash
# Backend
cd backend && pip install -r requirements.txt
uvicorn benchbot_api:app --reload


# Frontend (separate terminal)
cd frontend && npm install
npm run dev
```


## Architecture


### Backend Structure (`/backend`)
- `benchbot_api.py` - Main FastAPI application with endpoints for health checks, CSV processing, and PDF generation
- `benchbot_schema.py` - Pydantic models defining data structures (ClientReportV1, MetricDelta, ChannelInsight, etc.)
- `benchbot_format.py` - Data formatting utilities and business logic for processing marketing metrics
- `db.py` - Database operations (if applicable)
- `fonts/` - TTF fonts for PDF generation (DejaVuSans for Unicode support)


### Frontend Structure (`/frontend`)
- `pages/index.tsx` - Landing page with link to upload
- `pages/upload.tsx` - Main upload interface for CSV files
- `pages/api/health.ts` - Next.js API route for health checks
- `components/ReportCard.tsx` - Component for displaying generated reports
- `styles/globals.css` - Global styles with Tailwind CSS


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


**UPDATED 2025-08-31**: PDF generation completely rewritten for better performance and proper multi-page support.


#### Frontend PDF Generation (`components/PDFGenerator.tsx`)
- **Text-based PDF generation**: Uses jsPDF with native text rendering (replaced html2canvas image approach)
- **Multi-page support**: Automatic page breaks with smart content flow across pages
- **Proper TypeScript types**: Comprehensive interfaces for `ReportData`, `MetricData`, and component props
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


#### PDF Formatting Improvements (Latest):
- **Unicode Safety**: Preserves international characters (Ã©, Ã±, Ã¶) while removing only dangerous control characters
- **Visual Design**: Section headers with separators, color-coded confidence levels, background styling for notes
- **Content Intelligence**: Smart filtering removes meaningless projections, groups repeated data to reduce clutter
- **Error Resilience**: Try-catch blocks around regex parsing, validation of captured groups
- **Professional Layout**: Individual KPI cards with proper spacing, trend symbols, and visual hierarchy matching website design


#### Backend PDF Generation (Legacy - `/backend`)
- Custom `_PDF` class extends FPDF with Unicode font support
- Uses DejaVuSans TTF fonts from `/backend/fonts/` directory for Unicode character rendering
- Matplotlib integration for chart generation with headless rendering (`Agg` backend)
- Text sanitization via `_clean_text()` function for PDF compatibility


## Environment Variables


### Backend
- `OPENAI_API_KEY` - Required for AI report generation


### Frontend
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` - For user authentication
- `NEXT_PUBLIC_STRIPE_PUBLIC_KEY` - For payment processing


## Key Dependencies


### Backend
- `fastapi` + `uvicorn[standard]` - Web framework and ASGI server
- `pandas==2.2.2` - Data processing and CSV handling
- `openai>=1.30.0` - AI report generation
- `fpdf2==2.7.9` - PDF generation with Unicode support
- `matplotlib` + `Pillow` - Chart generation and image processing
- `pydantic>=2.0.0` - Data validation and serialization


### Frontend
- `@clerk/nextjs` - Authentication provider
- `@stripe/stripe-js` - Payment processing
- `papaparse` - CSV parsing on client side
- `react-markdown` + `remark-gfm` - Markdown rendering
- `axios` - HTTP client for API calls


## Key Metrics Processing


The system processes marketing metrics in this strict order:
`["Spend","Impressions","Clicks","Leads","Conversions","CPL","CVR","CPA","CTR"]`


Metric formatting rules in `benchbot_format.py`:
- Currency metrics (`{"Spend", "CPL", "CPA", "Cost", "Cost per Lead", "Cost per Acquisition"}`) formatted as currency
- Percentage metrics (`{"CTR", "CVR", "Conversion Rate", "Click-Through Rate"}`) formatted as percentages
- Percentage change calculations handle division by zero gracefully


## Deployment


- **Frontend**: Designed for Vercel deployment with Next.js build optimization.  Only uses ssh keys so just commit and prompt user to push changes to automatically deploy frontend.
- **Backend**: Configured for Fly.io deployment with included `fly.toml` and Docker support.  Use fly deploy from backend directory to deploy.


Use  python3 for testing commands
