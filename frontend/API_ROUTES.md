# BenchBot API Routes Reference

[![API Version](https://img.shields.io/badge/API-v2.1.0-blue.svg)](public/openapi.yaml)
[![Endpoints](https://img.shields.io/badge/Endpoints-44-green.svg)](#table-of-contents)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.0-orange.svg)](public/openapi.yaml)
[![Auth](https://img.shields.io/badge/Auth-Clerk-purple.svg)](#authentication-quick-reference)

Quick reference guide for all 32 API endpoints. For detailed schemas and interactive testing, see [OpenAPI Specification](public/openapi.yaml) at `/api-docs`.

---

## Quick Start

### 1. Get Your API Credentials

**For Clerk Authentication** (most endpoints):

```bash
# Get your session token from Clerk
# In browser: localStorage.getItem('__session')
# Or use Clerk SDK: const token = await session.getToken()
export CLERK_TOKEN="your_session_token_here"
```

**For Maintenance Endpoints**:

```bash
# Set in .env.local
export MAINTENANCE_API_KEY="your_maintenance_key_here"
```

**For Cron Endpoints**:

```bash
# Vercel provides this automatically, or set custom secret
export CRON_SECRET="your_cron_secret_here"
```

### 2. Test Your First Request

```bash
# Check system health (no auth required)
curl http://localhost:3000/api/health

# Generate a report (requires Clerk auth)
curl -X POST http://localhost:3000/api/generate-report \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -F "file=@sample_data.csv" \
  -F "client_name=Test Client" \
  -F "enable_forecasting=true"
```

### 3. Common Workflows

**Complete Report Generation Flow**:

```bash
# 1. Upload CSV → 2. Generate Report → 3. Export as PDF
curl -X POST /api/generate-report \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -F "file=@data.csv" > report.json

curl -X POST /api/generate-pdf-report \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -H "Content-Type: application/json" \
  -d @report.json -o report.pdf
```

**Monitor Forecast Accuracy**:

```bash
# 1. Check recent accuracy → 2. Get detailed metrics
curl "/api/accuracy/summary?metric=leads&window=8" \
  -H "Authorization: Bearer $CLERK_TOKEN"

curl "/api/forecast/accuracy?runId=run_abc123" \
  -H "Authorization: Bearer $CLERK_TOKEN"
```

---

## Table of Contents

- [Quick Start](#quick-start)
- [Authentication Quick Reference](#authentication-quick-reference)
- [Reports](#reports) (4 endpoints)
- [Exports](#exports) (4 endpoints)
- [Forecast Accuracy](#forecast-accuracy) (2 endpoints)
- [Jobs](#jobs) (2 endpoints)
- [Admin](#admin) (2 endpoints)
- [Dashboard](#dashboard) (2 endpoints)
- [External Signals](#external-signals) (2 endpoints)
- [Analytics](#analytics) (1 endpoint)
- [Settings](#settings) (3 endpoints)
- [Email](#email) (3 endpoints)
- [AI](#ai) (1 endpoint)
- [Billing](#billing) (1 endpoint)
- [OAuth Connectors](#oauth-connectors) (22 providers)
- [Maintenance](#maintenance) (3 endpoints)
- [Cron Jobs](#cron-jobs) (6 endpoints)
- [Health & Monitoring](#health--monitoring) (2 endpoints)
- [Sample Data](#sample-data) (5 endpoints)
- [Utilities](#utilities) (2 endpoints)
- [Troubleshooting](#troubleshooting)

---

## Authentication Quick Reference

### Role Hierarchy & Permissions

| Role        | View | Download | Create | Manage Members | Configure | Transfer Ownership |
| ----------- | ---- | -------- | ------ | -------------- | --------- | ------------------ |
| **OWNER**   | ✅   | ✅       | ✅     | ✅             | ✅        | ✅                 |
| **ADMIN**   | ✅   | ✅       | ✅     | ✅             | ✅        | ❌                 |
| **ANALYST** | ✅   | ✅       | ✅     | ❌             | ❌        | ❌                 |
| **VIEWER**  | ✅   | ✅       | ❌     | ❌             | ❌        | ❌                 |
| **CLIENT**  | ✅   | ❌       | ❌     | ❌             | ❌        | ❌                 |

### Endpoint Categories by Auth Type

| Category             | Auth Method | Required Role | Example Header                            |
| -------------------- | ----------- | ------------- | ----------------------------------------- |
| **Reports, Exports** | Clerk       | VIEWER+       | `Authorization: Bearer <clerk_token>`     |
| **Accuracy, Jobs**   | Clerk       | VIEWER+       | `Authorization: Bearer <clerk_token>`     |
| **Admin**            | Clerk       | ADMIN+        | `Authorization: Bearer <clerk_token>`     |
| **Maintenance**      | API Key     | N/A           | `Authorization: Bearer <maintenance_key>` |
| **Cron**             | Cron Token  | N/A           | `x-vercel-cron: <cron_token>`             |
| **Health, Sample**   | None        | Public        | No authentication required                |

### Getting Tokens

**Clerk Session Token** (for most endpoints):

```javascript
// In browser with Clerk
const token = await window.Clerk.session.getToken();

// Using Clerk React hook
import { useAuth } from '@clerk/nextjs';
const { getToken } = useAuth();
const token = await getToken();

// Set as environment variable
export CLERK_TOKEN="your_session_token_here"
```

**Maintenance API Key** (for maintenance endpoints):

```bash
# Set in .env.local
MAINTENANCE_API_KEY="your_secure_random_key"

# Use in requests
curl -H "Authorization: Bearer $MAINTENANCE_API_KEY" \
  http://localhost:3000/api/maintenance/refresh-metrics
```

**Cron Secret** (for cron endpoints):

```bash
# Vercel provides x-vercel-cron header automatically
# Or set custom secret in .env.local
CRON_SECRET="your_cron_secret"

# Manual trigger (testing only)
curl -H "x-vercel-cron: $CRON_SECRET" \
  http://localhost:3000/api/cron/refresh-metrics
```

---

## Reports

### POST /api/generate-report

**Purpose**: Upload CSV and generate comprehensive marketing report with AI insights

**Authentication**: Clerk (VIEWER+)

**Key Parameters**:

- `file` (binary, required): CSV file with marketing data
- `client_name` (string): Client display name
- `analyst_notes` (string): Custom commentary
- `enable_forecasting` (boolean): Enable strategic forecasting
- `industry` (enum): `ecommerce`, `saas`, `services`, `local`, `other`

**Returns**: `ClientReportV2` object with metrics, insights, forecasting data

**Example**:

```bash
curl -X POST http://localhost:3000/api/generate-report \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -F "file=@marketing_data.csv" \
  -F "client_name=Acme Corp" \
  -F "enable_forecasting=true" \
  -F "industry=ecommerce"
```

**Response Example**:

```json
{
  "report_id": "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
  "client_name": "Acme Corp",
  "created_at": "2025-10-20T12:00:00Z",
  "high_level": [
    {
      "label": "Spend",
      "current": 1234.56,
      "previous": 1150.00,
      "pct_change": 7.35,
      "confidence": "high",
      "trend_direction": "up"
    }
  ],
  "interpretation": "Strong week-over-week performance with...",
  "forecasting_data": {
    "trend_projections": [...],
    "industry_benchmarks": [...]
  }
}
```

---

### POST /api/generate-report-json

**Purpose**: Generate report from JSON payload (no file upload)

**Authentication**: Clerk (VIEWER+)

**Key Parameters**:

- `csvData` (string): CSV data as string
- `client_name`, `analyst_notes`, `enable_forecasting`, `industry`

**Returns**: `ClientReportV2` object

---

### GET /api/reports/history

**Purpose**: Retrieve previously generated reports

**Authentication**: Clerk (VIEWER+)

**Query Parameters**:

- `limit` (integer, default: 20, max: 100): Number of reports to return
- `offset` (integer, default: 0): Pagination offset

**Returns**: Array of report metadata (id, clientName, createdAt)

---

### POST /api/uploads/csv

**Purpose**: Upload and validate CSV file

**Authentication**: Clerk (VIEWER+)

**Returns**: `{ success: boolean, fileId: string }`

---

## Exports

### POST /api/generate-pdf-report

**Purpose**: Convert report JSON to professional PDF

**Authentication**: Clerk (VIEWER+, requires download permission)

**Request Body**: `ClientReportV2` object

**Returns**: PDF file (application/pdf)

**Example**:

```bash
curl -X POST /api/generate-pdf-report \
  -H "Content-Type: application/json" \
  -d @report.json \
  -o report.pdf
```

---

### POST /api/generate-report-csv

**Purpose**: Export report as CSV with forecasting sections

**Authentication**: Clerk (VIEWER+, requires download permission)

**Request Body**: `ClientReportV2` object

**Returns**: CSV file (text/csv)

---

### POST /api/generate-report-xlsx

**Purpose**: Export report as multi-sheet Excel workbook

**Authentication**: Clerk (VIEWER+, requires download permission)

**Request Body**: `ClientReportV2` object

**Returns**: Excel file with 5 sheets:

1. Executive Summary
2. Detailed Metrics
3. Forecasting Insights
4. Data Quality
5. Raw Data

---

### POST /api/generate-report-pptx

**Purpose**: Export report as customizable PowerPoint presentation

**Authentication**: Clerk (VIEWER+, requires download permission)

**Request Body**:

```json
{
  "report": "<ClientReportV2 object>",
  "slideConfig": {
    "slides": [
      { "type": "title", "enabled": true, "order": 0, "label": "Title Slide" },
      {
        "type": "executive_summary",
        "enabled": true,
        "order": 1,
        "label": "Executive Summary"
      },
      {
        "type": "kpi_overview",
        "enabled": true,
        "order": 2,
        "label": "KPI Overview"
      },
      {
        "type": "forecast",
        "enabled": true,
        "order": 3,
        "label": "Forecast Charts"
      },
      {
        "type": "recommendations",
        "enabled": false,
        "order": 4,
        "label": "Recommendations"
      },
      {
        "type": "data_quality",
        "enabled": true,
        "order": 5,
        "label": "Data Quality"
      },
      {
        "type": "confidence",
        "enabled": true,
        "order": 6,
        "label": "Confidence Summary"
      },
      {
        "type": "methodology",
        "enabled": false,
        "order": 7,
        "label": "Methodology"
      },
      {
        "type": "analyst_notes",
        "enabled": false,
        "order": 8,
        "label": "Analyst Notes"
      },
      {
        "type": "closing",
        "enabled": true,
        "order": 99,
        "label": "Closing Slide"
      }
    ]
  }
}
```

**Slide Types** (10 available):

- `title` - Title slide with client name and period (always first)
- `executive_summary` - AI-generated executive summary
- `kpi_overview` - KPI table with metrics and confidence
- `forecast` - Forecast charts (one per metric)
- `recommendations` - Strategic recommendations
- `data_quality` - Data quality warnings and reliability
- `confidence` - Confidence summary table
- `methodology` - Methodology notes
- `analyst_notes` - Custom analyst commentary
- `closing` - Thank you slide (always last)

**Preset Templates**:

- `full_report` - All slides enabled (default)
- `executive_only` - Title, Executive Summary, KPIs, Closing
- `kpis_and_forecasts` - Title, KPIs, Forecasts, Closing
- `data_deep_dive` - Title, KPIs, Data Quality, Confidence, Methodology, Closing

**Returns**: PowerPoint file (application/vnd.openxmlformats-officedocument.presentationml.presentation)

**Note**: If `slideConfig` is omitted, all slides are included in default order. Slide order can be customized by changing the `order` values. Title slide is always first and closing slide is always last regardless of order values.

---

## Forecast Accuracy

### GET /api/accuracy/summary

**Purpose**: Retrieve forecast accuracy metrics for sparkline visualization

**Authentication**: Clerk (VIEWER+)

**Query Parameters**:

- `metric` (required): `leads`, `conversions`, or `spend`
- `window` (integer, default: 8, max: 100): Number of recent samples
- `orgId` (string): Organization ID (optional)

**Returns**:

```json
{
  "metric": "leads",
  "window": 8,
  "count": 8,
  "points": [
    { "computedAt": "2025-10-15T00:00:00Z", "smape": 15.2, "coverage": 85.5 }
  ],
  "badge": "good",
  "averageSmape": 18.3,
  "averageCoverage": 82.1
}
```

**Badge Thresholds**:

- **Good**: sMAPE < 20%, coverage 70-95%
- **Fair**: sMAPE < 40%, coverage 60-70% or 95%+
- **Poor**: sMAPE > 40%, coverage < 60%

---

### GET /api/forecast/accuracy

**Purpose**: Detailed forecast accuracy metrics

**Authentication**: Clerk (VIEWER+)

**Query Parameters**:

- `metric` (string): Metric name
- `runId` (string): Forecast run ID

**Returns**: MAPE, sMAPE, and interval coverage metrics

---

## Jobs

### GET /api/jobs/recent

**Purpose**: Retrieve recent background job activity

**Authentication**: Clerk (VIEWER+)

**Query Parameters**:

- `limit` (integer, default: 10, max: 100): Number of jobs to return
- `kind` (enum): Filter by job type (`ingest`, `forecast_accuracy`, `report_generation`, `maintenance`)

**Returns**: Array of `Job` objects with status, timestamps, error messages

**Job Statuses**: `queued`, `running`, `success`, `error`

---

### GET /api/jobs/{id}

**Purpose**: Retrieve details for a specific job

**Authentication**: Clerk (VIEWER+)

**Path Parameters**:

- `id` (string): Job ID

**Returns**: `Job` object with full details

---

## Admin

### GET /api/admin/jobs

**Purpose**: List all jobs across all organizations (admin only)

**Authentication**: Clerk (ADMIN+)

**Query Parameters**:

- `status` (enum): Filter by status (`queued`, `running`, `success`, `error`)
- `limit` (integer, default: 50): Number of jobs to return

**Returns**: Array of `Job` objects

---

### POST /api/admin/jobs/{id}/retry

**Purpose**: Retry a failed job

**Authentication**: Clerk (ADMIN+)

**Path Parameters**:

- `id` (string): Job ID

**Returns**: `{ success: boolean, jobId: string }`

---

## Dashboard

### GET /api/dashboard/executive-overview

**Purpose**: High-level summary for the executive dashboard.

**Authentication**: Clerk (VIEWER+)

**Returns**: `ExecutiveOverviewData` object

---

### GET /api/dashboard/external-signals

**Purpose**: Retrieves processed external signals for dashboard display.

**Authentication**: Clerk (VIEWER+)

**Returns**: `ExternalSignalsData` object

## External Signals

### POST /api/external/signals

**Purpose**: Fetch external market signals for report enrichment

**Authentication**: Clerk (ANALYST+)

**Request Body**:

```json
{
  "orgId": "org_abc123",
  "termSetId": "term_xyz",
  "weekEnd": "2025-10-20",
  "mode": "stub"
}
```

**Modes**:

- `stub` (default): Demo data (zero cost)
- `cheap`: Free sources (Google Trends, Wikipedia, GDELT)
- `live`: Paid vendors (SEMrush, Ahrefs, Moz, SimilarWeb)

**Returns**: `{ signals: [...], series: [...] }`

---

### POST /api/ingest/commit

**Purpose**: Commit campaign data to database

**Authentication**: Clerk (ANALYST+)

**Request Body**:

```json
{
  "orgId": "org_abc123",
  "campaigns": [{ "name": "Campaign A", "clicks": 1234, "conversions": 56 }]
}
```

**Returns**: `{ success: boolean, recordsInserted: integer }`

---

## Analytics

### GET/POST /api/analytics/anomalies

**Purpose**: ML-powered anomaly detection for metrics

**Authentication**: Clerk (VIEWER+)

**GET Parameters**:

- `metric` (string): Filter by metric name
- `severity` (enum): `critical`, `warning`, `info`
- `limit` (integer, default: 50): Number of anomalies to return

**POST Body** (trigger detection):

```json
{
  "metrics": ["spend", "conversions", "clicks"],
  "sensitivity": "medium"
}
```

**Detection Algorithms**:

- Z-Score (statistical outlier detection)
- IQR (interquartile range method)
- Moving Average (trend deviation)
- Isolation Forest (ML pattern isolation)

**Returns**:

```json
{
  "success": true,
  "data": {
    "anomalies": [
      {
        "metric": "spend",
        "date": "2025-12-20",
        "value": 1500,
        "expectedValue": 1000,
        "deviation": 50,
        "anomalyType": "spike",
        "severity": "warning",
        "score": 75,
        "algorithm": "z_score"
      }
    ],
    "summary": {
      "critical": 1,
      "warning": 3,
      "info": 5,
      "total": 9
    }
  }
}
```

---

## Settings

### GET/POST /api/org/{orgId}/settings/seasonality

**Purpose**: Configure custom seasonal events and holidays

**Authentication**: GET (VIEWER+), POST/PUT/DELETE (ADMIN+)

**GET Returns**:

```json
{
  "events": [
    {
      "id": "evt_123",
      "name": "Black Friday",
      "startDate": "11-23",
      "endDate": "11-30",
      "impactFactor": 1.5,
      "impact": "very_high",
      "category": "retail_peak",
      "recurring": true,
      "enabled": true
    }
  ],
  "isDefault": false
}
```

**POST Body** (save all events):

```json
{
  "events": [...]
}
```

---

### GET/POST /api/org/{orgId}/settings/branding

**Purpose**: Organization branding settings (logo, colors)

**Authentication**: GET (VIEWER+), POST (ADMIN+)

**Returns**: `{ logo_url, brand_primary_color }`

---

### GET/POST /api/org/{orgId}/settings/tone

**Purpose**: AI tone and voice configuration

**Authentication**: GET (VIEWER+), POST (ADMIN+)

---

## Email

### GET /api/email/unsubscribe

**Purpose**: Validate unsubscribe link

**Authentication**: None (uses token in query)

**Query Parameters**:

- `org` (string, required): Organization ID
- `token` (string, optional): Verification token

**Returns**:

```json
{
  "success": true
}
```

---

### POST /api/email/unsubscribe

**Purpose**: Process email unsubscribe request

**Authentication**: None (uses token in body)

**Request Body**:

```json
{
  "org": "org_123",
  "token": "token_abc",
  "type": "weekly_summary"
}
```

**Unsubscribe Types**:

- `weekly_summary`: Weekly performance summary emails
- `performance_alerts`: Metric change alert emails
- `forecast_updates`: Forecast update notifications
- `all`: Unsubscribe from all emails

**Returns**:

```json
{
  "success": true
}
```

---

### GET/POST /api/email/preferences

**Purpose**: Get or update email preferences

**Authentication**: Clerk (VIEWER+)

**GET Returns**:

```json
{
  "success": true,
  "data": {
    "weekly_summary": true,
    "performance_alerts": true,
    "forecast_updates": false
  }
}
```

---

## AI

### POST /api/ai/ask-analyst

**Purpose**: AI-powered analyst chat for data interpretation

**Authentication**: Clerk (VIEWER+)

**Request Body**:

```json
{
  "prompt": "Why did conversions drop yesterday?",
  "mode": "simple",
  "context": {
    "orgId": "org_123",
    "metrics": { "spend": 5000, "conversions": 120 }
  },
  "conversationHistory": [
    { "role": "user", "content": "Previous question" },
    { "role": "assistant", "content": "Previous answer" }
  ]
}
```

**Mode Options**:

- `simple`: Jargon-free explanations for non-technical users
- `advanced`: Professional terminology for marketers

**Returns**:

```json
{
  "success": true,
  "data": {
    "explanation": "Conversions dropped 15% yesterday due to...",
    "recommendations": [
      "Consider increasing bid adjustments",
      "Review landing page performance"
    ],
    "citations": [
      {
        "source": "Internal Analytics",
        "metric": "Conversion Rate",
        "value": "2.3%",
        "date": "2025-12-28"
      }
    ],
    "followUpSuggestions": [
      "What's the trend over the last week?",
      "How does this compare to competitors?"
    ]
  }
}
```

---

## Billing

### GET/POST /api/billing

**Purpose**: Subscription management and billing information

**Authentication**: Clerk (ADMIN+)

**GET Returns**:

```json
{
  "success": true,
  "data": {
    "subscription": {
      "planId": "pro_monthly",
      "status": "active",
      "currentPeriodStart": "2025-12-01",
      "currentPeriodEnd": "2025-12-31",
      "hasStripe": true
    },
    "usage": {
      "dataSources": 5,
      "teamMembers": 3,
      "reportsGenerated": 42,
      "apiCalls": 1250
    },
    "currentPlan": {...},
    "availablePlans": [...],
    "invoices": [...]
  }
}
```

**POST Actions**:

- `create_checkout`: Create Stripe checkout session for plan upgrade
- `create_portal`: Create Stripe billing portal session

---

## OAuth Connectors

All OAuth connectors follow the same pattern:

### GET /api/connect/{provider}/authorize

**Purpose**: Initiate OAuth flow for data source connection

**Authentication**: Clerk (any authenticated user)

**Supported Providers** (22):

- **Advertising**: Google Ads, Meta Ads, LinkedIn Ads, TikTok Ads, Bing/Microsoft Ads, Snapchat Ads, Pinterest Ads, Reddit Ads, **Amazon Ads**
- **Analytics**: Google (GA4, GSC, GBP)
- **Ecommerce**: Shopify, BigCommerce
- **CRM**: HubSpot, Salesforce, Zoho, Pipedrive, ActiveCampaign
- **Email**: Mailchimp, Constant Contact
- **Payments**: QuickBooks, Xero, Stripe, PayPal

**Returns**: 307 redirect to provider OAuth page

---

### GET /api/connect/{provider}/callback

**Purpose**: Handle OAuth callback and store credentials

**Returns**: 307 redirect to `/?connector={provider}&status=connected|error`

---

## Maintenance

**Authentication**: All maintenance endpoints require `MAINTENANCE_API_KEY` header:

```bash
Authorization: Bearer <MAINTENANCE_API_KEY>
```

### POST /api/maintenance/refresh-metrics

**Purpose**: Refresh KPI materialized views

**Returns**:

```json
{
  "success": true,
  "processed": 3,
  "durationMs": 1234,
  "timestamp": "2025-10-20T12:00:00Z"
}
```

---

### POST /api/maintenance/run-forecast-accuracy

**Purpose**: Process pending forecast accuracy samples

**Returns**: `MaintenanceResult` object

---

### POST /api/maintenance/process-report-queue

**Purpose**: Process queued background report generation jobs

**Returns**: `MaintenanceResult` object

---

## Cron Jobs

**Authentication**: All cron endpoints require `x-vercel-cron` header or `CRON_SECRET` token

### GET /api/cron/health

**Purpose**: Health check for cron system

**Returns**: `{ status: "healthy", timestamp: "..." }`

---

### GET /api/cron/external-advance

**Purpose**: Scheduled job to fetch external signals

**Returns**:

```json
{
  "ok": true,
  "processed": 5,
  "duration_ms": 2345,
  "timestamp": "2025-10-20T12:00:00Z"
}
```

---

### GET /api/cron/forecast-accuracy

**Purpose**: Scheduled job to process forecast accuracy

**Returns**: `CronResult` object

---

### GET /api/cron/refresh-metrics

**Purpose**: Scheduled job to refresh KPI metrics

**Returns**: `CronResult` object

---

### GET /api/cron/process-report-queue

**Purpose**: Scheduled job to process report queue

**Returns**: `CronResult` object

---

### POST /api/cron/detect-anomalies

**Purpose**: Daily ML anomaly detection across all organizations

**Schedule**: Daily at 6 AM UTC

**Returns**:

```json
{
  "success": true,
  "summary": {
    "organizationsProcessed": 15,
    "totalAnomalies": 23,
    "totalCritical": 3,
    "durationMs": 4500
  }
}
```

---

## Health & Monitoring

### GET /api/health

**Purpose**: Overall system health check

**Authentication**: Public (no auth required)

**Returns**:

```json
{
  "status": "ok",
  "timestamp": "2025-10-20T12:00:00Z",
  "services": {
    "database": "healthy",
    "openai": "healthy"
  }
}
```

---

### GET /api/health/db

**Purpose**: Database connection and pool status

**Authentication**: Public (no auth required)

**Returns**:

```json
{
  "status": "healthy",
  "pool": {
    "total": 5,
    "idle": 3,
    "waiting": 0
  }
}
```

---

## Sample Data

### GET /api/sample-report

**Purpose**: Sample report in JSON format (for testing)

**Authentication**: Public

**Returns**: `ClientReportV2` object with realistic demo data

---

### GET /api/sample-report.pdf

**Purpose**: Sample report in PDF format

**Authentication**: Public

**Returns**: PDF file

---

### GET /api/sample-report.xlsx

**Purpose**: Sample report in Excel format

**Authentication**: Public

**Returns**: Excel workbook (5 sheets)

---

### GET /api/sample-pdf

**Purpose**: Legacy sample PDF endpoint

**Authentication**: Public

**Deprecated**: Use `/api/sample-report.pdf` instead

---

### POST /api/create-sample-pdf

**Purpose**: Legacy endpoint to create sample PDF

**Authentication**: Public

**Deprecated**: Use `/api/sample-report.pdf` instead

---

## Utilities

### POST /api/verify-docs-password

**Purpose**: Authenticate to view protected API documentation

**Request Body**:

```json
{
  "password": "your-secure-password"
}
```

**Returns**: `{ success: boolean }`

---

### POST /api/send-email

**Purpose**: Send email notification via Resend API

**Authentication**: Clerk (ADMIN+)

**Request Body**:

```json
{
  "to": "user@example.com",
  "subject": "Report Ready",
  "body": "Your marketing report is ready for download."
}
```

**Returns**: `{ success: boolean }`

**Note**: Email integration is configured but currently inactive.

---

## Authentication Summary

### Clerk Authentication (JWT)

Most endpoints require Clerk session token:

```bash
Authorization: Bearer <clerk_session_token>
```

**Role Hierarchy** (highest to lowest):

1. **OWNER** - Full control (all permissions)
2. **ADMIN** - Administrative access (all except ownership transfer)
3. **ANALYST** - Create reports, manage data (cannot manage members)
4. **VIEWER** - View and download reports (read-only)
5. **CLIENT** - View reports only (no downloads)

**Permission Matrix**:

- `canView`: VIEWER+
- `canDownload`: VIEWER+ (excluding CLIENT)
- `canCreate`: ANALYST+
- `canManageMembers`: ADMIN+
- `canConfigure`: ADMIN+
- `canTransferOwnership`: OWNER only

### Maintenance Authentication

Maintenance endpoints require API key:

```bash
Authorization: Bearer <MAINTENANCE_API_KEY>
```

Environment variable: `MAINTENANCE_API_KEY` (server-side only)

### Cron Authentication

Cron endpoints require Vercel cron token:

```bash
x-vercel-cron: <vercel_cron_token>
```

Or custom secret:

```bash
Authorization: Bearer <CRON_SECRET>
```

---

## Interactive API Documentation

For detailed schemas, request/response examples, and interactive testing:

**Swagger UI**: [/api-docs](http://localhost:3000/api-docs) (password-protected)

**OpenAPI Spec**: [public/openapi.yaml](public/openapi.yaml)

---

## Error Responses

All endpoints return consistent error formats:

**400 Bad Request**:

```json
{
  "error": "Invalid CSV format"
}
```

**401 Unauthorized**:

```json
{
  "error": "Unauthorized - Missing or invalid token"
}
```

**403 Forbidden**:

```json
{
  "error": "Forbidden - Insufficient permissions"
}
```

**404 Not Found**:

```json
{
  "error": "Job not found"
}
```

**500 Internal Server Error**:

```json
{
  "error": "Internal server error"
}
```

---

## Common Patterns

### Multi-Tenancy (Org Scoping)

All endpoints enforce org-scoped access control. Users can only access data for organizations they belong to.

**Validation Pattern**:

1. Authenticate user with Clerk
2. Verify user has required role/permission
3. Validate org ownership of requested resources
4. Audit log the action
5. Process request

**Security**: Cross-org access is explicitly denied at multiple layers.

### Job Tracking

Background operations (ingestion, accuracy processing, report generation) are tracked in the job ledger:

1. Create job with `kind` and `payload`
2. Update status: `queued` → `running` → `success`/`error`
3. Capture error messages and stack traces
4. Query via `/api/jobs/recent` or `/api/jobs/{id}`

### Data Quality Flags

Post-ingestion, data quality rules automatically detect issues:

**Severity Levels**:

- `block`: Critical issues (zero conversions, < 3 days data)
- `warn`: Attention needed (high anomaly rate, low sample size)
- `info`: FYI (single campaign, trending metrics)

**Scope**:

- Org-level: Affects all metrics
- Metric-level: Specific to one metric (e.g., "leads")
- Campaign-level: Per-campaign issues

---

## Rate Limits

**Current Status**: No rate limits enforced (Hobby tier)

**Future Implementation** (Phase 5):

- 100 requests/minute per user
- 1000 requests/hour per organization
- Maintenance endpoints: 10 requests/hour

---

## Versioning

**Current Version**: 2.0.0

**Breaking Changes**: Version 2.0.0 introduced authentication and multi-tenancy. All endpoints now require Clerk authentication (except health, sample data, and public routes).

**Migration Path**: Version 1.x endpoints are deprecated. Update clients to use Clerk authentication.

---

## Troubleshooting

### Common Issues & Solutions

#### 401 Unauthorized Error

**Problem**: `{"error": "Unauthorized - Missing or invalid token"}`

**Solutions**:

```bash
# 1. Verify your Clerk token is valid and not expired
echo $CLERK_TOKEN  # Should not be empty

# 2. Check token format (should be JWT)
curl http://localhost:3000/api/health/db \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -v  # Verbose mode shows request headers

# 3. Get fresh token from Clerk
# In browser console:
const session = await Clerk.session;
const token = await session.getToken();
console.log(token);

# 4. Ensure you're using correct endpoint (local vs production)
# Local: http://localhost:3000
# Production: https://your-domain.vercel.app
```

#### 403 Forbidden Error

**Problem**: `{"error": "Forbidden - Insufficient permissions"}`

**Solutions**:

```bash
# 1. Check your role in the organization
# VIEWER can view reports but CLIENT cannot download
# Required roles:
# - VIEWER+ for viewing reports
# - ANALYST+ for creating reports
# - ADMIN+ for admin operations

# 2. Verify you belong to the correct organization
# Multi-tenancy enforces org-scoped access

# 3. Check permission requirements in docs above
# Some endpoints require specific permissions (canDownload, canCreate, etc.)
```

#### 400 Bad Request - Invalid Metric

**Problem**: `{"error": "Invalid metric. Must be one of: leads, conversions, spend"}`

**Solution**:

```bash
# Use correct metric enum values
curl "/api/accuracy/summary?metric=leads&window=8"  # ✅ Correct
curl "/api/accuracy/summary?metric=Leads&window=8"  # ❌ Case-sensitive
```

#### 500 Internal Server Error

**Problem**: `{"error": "Internal server error"}`

**Debug Steps**:

```bash
# 1. Check system health
curl http://localhost:3000/api/health
curl http://localhost:3000/api/health/db

# 2. Verify database connection
# Check BENCHBOT_PG_CONNECTION_STRING in .env.local

# 3. Check OpenAI API key
# Verify OPENAI_API_KEY is valid and has credits

# 4. Review server logs (Vercel dashboard or local console)
npm run dev  # Watch for error output

# 5. Try a simpler endpoint first
curl http://localhost:3000/api/sample-report  # No auth required
```

#### Database Connection Errors

**Problem**: Connection timeouts or pool exhaustion

**Solutions**:

```bash
# 1. Check connection string format
# postgres://user:password@host:5432/database

# 2. Verify database is accessible
psql $BENCHBOT_PG_CONNECTION_STRING -c "SELECT 1"

# 3. Check pool configuration in .env.local
BENCHBOT_PG_POOL_MAX=5
BENCHBOT_PG_IDLE_TIMEOUT_MS=30000
BENCHBOT_PG_STATEMENT_TIMEOUT_MS=5000

# 4. Monitor pool stats
curl http://localhost:3000/api/health/db
# Look for: "waiting": 0 (no requests waiting for connections)
```

#### CORS Errors (Browser)

**Problem**: CORS policy blocking requests from browser

**Solutions**:

```javascript
// 1. Use proper headers in fetch request
const response = await fetch("http://localhost:3000/api/generate-report", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${clerkToken}`,
  },
  body: formData,
});

// 2. Check if you're mixing http/https
// Local dev: http://localhost:3000
// Production: https://your-domain.vercel.app

// 3. Verify API route allows your origin
// Next.js API routes allow all origins by default in development
```

#### File Upload Issues

**Problem**: CSV upload fails or returns validation errors

**Solutions**:

```bash
# 1. Check file format (must be valid CSV)
head -5 your_file.csv  # Preview first 5 lines

# 2. Verify required columns exist
# Required: date, spend, clicks, impressions (minimum)

# 3. Check file size (max 10MB typically)
ls -lh your_file.csv

# 4. Use correct Content-Type
curl -X POST http://localhost:3000/api/generate-report \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -F "file=@data.csv;type=text/csv" \
  -F "client_name=Test"

# 5. Test with sample data first
curl http://localhost:3000/api/sample-report  # Get sample report
```

### Debug Mode

Enable verbose output for debugging:

```bash
# 1. Set debug environment variables
export DEBUG=true
export NODE_ENV=development

# 2. Run with verbose logging
npm run dev

# 3. Use curl with verbose flag
curl -v http://localhost:3000/api/health

# 4. Check browser Network tab (F12)
# Inspect request headers, response status, and payload
```

### Performance Issues

If requests are slow:

```bash
# 1. Check cache status
# OpenAI responses: 30min TTL
# Policy checks: 5min TTL
# Reports: 5min TTL

# 2. Monitor database performance
curl http://localhost:3000/api/health/db
# Look for high "waiting" count (connection pool exhaustion)

# 3. Check external signals mode
# EXTERNAL_MODE=live is slower than stub/cheap
# Set to "stub" for development

# 4. Review materialized views freshness
# Last refreshed: Check via /api/health endpoint
```

### Getting Help

If you're still stuck:

1. **Check the logs**:
   - Local: Console output from `npm run dev`
   - Production: Vercel dashboard → Logs tab

2. **Review documentation**:
   - [ARCHITECTURE.md](ARCHITECTURE.md) - System design
   - [AUTH_SETUP_GUIDE.md](AUTH_SETUP_GUIDE.md) - Authentication setup
   - [openapi.yaml](public/openapi.yaml) - Detailed API schemas

3. **Test with interactive docs**:
   - Visit `/api-docs` (password-protected)
   - Use Swagger UI for interactive testing

4. **Report an issue**:
   - [GitHub Issues](https://github.com/tylersp7/benchbot-llm/issues)
   - Include: endpoint, request, response, error message, environment

---

## Support & Feedback

**Documentation**: See [ARCHITECTURE.md](ARCHITECTURE.md) and [AUTH_SETUP_GUIDE.md](AUTH_SETUP_GUIDE.md)

**Issues**: Report bugs at [GitHub Issues](https://github.com/tylersp7/benchbot-llm/issues)

**Contact**: support@benchbotreporting.ai

---

**Last Updated**: December 24, 2025
**API Version**: 2.1.0
**OpenAPI Spec**: [openapi.yaml](public/openapi.yaml)
