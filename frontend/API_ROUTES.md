# BenchBot API Routes Reference

Quick reference guide for all 32 API endpoints. For detailed schemas and interactive testing, see [OpenAPI Specification](public/openapi.yaml) at `/api-docs`.

## Table of Contents
- [Reports](#reports) (4 endpoints)
- [Exports](#exports) (3 endpoints)
- [Forecast Accuracy](#forecast-accuracy) (2 endpoints)
- [Jobs](#jobs) (2 endpoints)
- [Admin](#admin) (2 endpoints)
- [External Signals](#external-signals) (2 endpoints)
- [Maintenance](#maintenance) (3 endpoints)
- [Cron Jobs](#cron-jobs) (5 endpoints)
- [Health & Monitoring](#health--monitoring) (2 endpoints)
- [Sample Data](#sample-data) (5 endpoints)
- [Utilities](#utilities) (2 endpoints)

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
curl -X POST /api/generate-report \
  -F "file=@marketing_data.csv" \
  -F "client_name=Acme Corp" \
  -F "enable_forecasting=true" \
  -F "industry=ecommerce"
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
  "campaigns": [
    { "name": "Campaign A", "clicks": 1234, "conversions": 56 }
  ]
}
```

**Returns**: `{ success: boolean, recordsInserted: integer }`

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

## Support & Feedback

**Documentation**: See [ARCHITECTURE.md](ARCHITECTURE.md) and [AUTH_SETUP_GUIDE.md](AUTH_SETUP_GUIDE.md)

**Issues**: Report bugs at [GitHub Issues](https://github.com/tylersp7/benchbot-llm/issues)

**Contact**: support@benchbot.ai

---

**Last Updated**: October 20, 2025
**API Version**: 2.0.0
**OpenAPI Spec**: [openapi.yaml](public/openapi.yaml)
