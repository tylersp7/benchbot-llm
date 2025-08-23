# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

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