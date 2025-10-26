# BenchBot Deployment Guide

[![Platform](https://img.shields.io/badge/Platform-Vercel-black.svg)](https://vercel.com)
[![Framework](https://img.shields.io/badge/Framework-Next.js_14-black.svg)](https://nextjs.org)
[![Database](https://img.shields.io/badge/Database-PostgreSQL-blue.svg)](https://www.postgresql.org)
[![Auth](https://img.shields.io/badge/Auth-Clerk-purple.svg)](https://clerk.com)

Complete deployment guide for BenchBot - from local development to production deployment on Vercel with PostgreSQL integration.

---

## Table of Contents

- [Quick Start](#quick-start)
- [Architecture Overview](#architecture-overview)
- [Local Development](#local-development)
- [Vercel Deployment](#vercel-deployment)
- [Database Setup](#database-setup)
- [Environment Configuration](#environment-configuration)
- [Post-Deployment](#post-deployment)
- [Monitoring](#monitoring)
- [Troubleshooting](#troubleshooting)

---

## Quick Start

### Prerequisites

- **Node.js** 18+ and npm
- **PostgreSQL** database (local or cloud)
- **Vercel Account** (free tier works)
- **Clerk Account** (free tier works)
- **OpenAI API Key**

### 5-Minute Deployment

```bash
# 1. Clone and install
git clone https://github.com/tylersp7/benchbot-llm.git
cd benchbot-llm/frontend
npm install

# 2. Configure environment (see Environment Configuration section)
cp .env.example .env.local
# Edit .env.local with your credentials

# 3. Deploy to Vercel
npm i -g vercel
vercel login
vercel --prod
```

---

## Architecture Overview

### Current Architecture (Post-Migration)

```
┌─────────────────────────────────────────────────────────────────┐
│                        Vercel Edge Network                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Next.js    │  │  API Routes  │  │  Middleware  │          │
│  │   Frontend   │◄─┤  (32 routes) │◄─┤  (Auth/RBAC) │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
         │                    │                    │
         ▼                    ▼                    ▼
┌──────────────┐  ┌──────────────────────────┐  ┌──────────────┐
│  PostgreSQL  │  │  OpenAI GPT-4o-mini      │  │  Clerk Auth  │
│  (Database)  │  │  (70% cost reduction)    │  │  (Multi-org) │
└──────────────┘  └──────────────────────────┘  └──────────────┘
```

### Deployment Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| **Platform** | Vercel | Serverless Next.js hosting |
| **Frontend** | Next.js 14.2+ | React framework with SSR |
| **API** | Next.js API Routes | 33 serverless endpoints |
| **Database** | PostgreSQL | Data persistence & analytics |
| **Authentication** | Clerk | Multi-tenancy & RBAC |
| **AI** | OpenAI GPT-4o-mini | Report generation |
| **Caching** | LRU + IndexedDB | Multi-layer caching |
| **Monitoring** | Vercel Analytics | Performance tracking |
| **Error Tracking** | Sentry + TrackJS | Full-stack error monitoring |
| **Observability** | Custom self-test API | Configuration verification |

### Migration History

**August 26, 2025**: Backend eliminated and archived to `backend_archive_20250826/`

**Cost Impact**:
- 99.2% hosting cost reduction (no Fly.io)
- 95% AI cost reduction (GPT-4o-mini)
- 70% additional savings (caching)
- **Total: 98.5% cost reduction**

**Before**: $80/month (Fly.io + Vercel + GPT-4)
**After**: $0.80/month (Vercel free tier + GPT-4o-mini + caching)

---

## Local Development

### 1. Install Dependencies

```bash
cd frontend
npm install
```

### 2. Configure Environment

Create `.env.local` in the `frontend` directory:

```bash
# Copy template
cp .env.example .env.local

# Edit with your credentials (see Environment Configuration section)
nano .env.local
```

**Minimum Required Variables**:
```bash
OPENAI_API_KEY=sk-...
BENCHBOT_PG_CONNECTION_STRING=postgresql://user:password@localhost:5432/benchbot
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
MAINTENANCE_API_KEY=your-secure-key
SWAGGER_UI_PASSWORD=your-password
```

### 3. Database Setup

```bash
# Connect to your PostgreSQL database
psql postgresql://user:password@localhost:5432/benchbot

# Run migrations (if available)
\i db/migrations/001_initial_schema.sql
```

See [Database Setup](#database-setup) section for detailed instructions.

### 4. Start Development Server

```bash
npm run dev
```

Visit `http://localhost:3000` to verify the application is running.

### 5. Verify Setup

```bash
# Health check
curl http://localhost:3000/api/health

# Database health
curl http://localhost:3000/api/health/db

# Test authentication
# Visit http://localhost:3000/sign-in
```

---

## Vercel Deployment

### Option 1: GitHub Integration (Recommended)

**Automatic deployment on every push to `main`**

The `.github/workflows/verify.yml` workflow runs checks on every push to `main`. If these checks pass, Vercel will automatically deploy the new version.

1. Visit [vercel.com](https://vercel.com) and sign in
2. Click **"New Project"**
3. Import from GitHub: `tylersp7/benchbot-llm`
4. Configure build settings:
   - **Framework**: Next.js
   - **Root Directory**: `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `.next`
   - **Install Command**: `npm install`

5. Click **"Deploy"**

### Option 2: Vercel CLI

**Manual deployment via command line**

```bash
cd frontend

# Install Vercel CLI
npm i -g vercel

# Login
vercel login

# Deploy to production
vercel --prod
```

### Build Configuration

**`frontend/package.json` build script**:
```json
{
  "scripts": {
    "build": "next build",
    "start": "next start",
    "dev": "next dev"
  }
}
```

**Build Output Verification**:
```bash
npm run build

# Expected output:
# ✓ Compiled successfully
# ✓ Generating static pages (12/12)
# ✓ Finalizing page optimization
```

---

## Database Setup

### PostgreSQL Requirements

- **Version**: PostgreSQL 12+ recommended
- **Extensions**: None required (uses standard pg driver)
- **SSL/TLS**: Supported (recommended for production)

### Connection Options

BenchBot supports multiple connection string environment variables (in priority order):

1. `BENCHBOT_DATABASE_URL` (preferred)
2. `DATABASE_URL`
3. `POSTGRES_URL`

### Cloud Database Providers

#### Option 1: Supabase (Recommended)

```bash
# 1. Create project at supabase.com
# 2. Get connection string from Settings → Database
# 3. Add to .env.local:

BENCHBOT_PG_CONNECTION_STRING=postgresql://postgres.[ref]:password@aws-1-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require

# Optional: Add CA certificate for TLS
SUPABASE_CA_PEM=-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----

BENCHBOT_DB_ALLOW_SELF_SIGNED=false
```

#### Option 2: Railway

```bash
# 1. Create PostgreSQL database at railway.app
# 2. Copy connection string
# 3. Add to .env.local:

BENCHBOT_PG_CONNECTION_STRING=postgresql://user:password@roundhouse.proxy.rlwy.net:12345/railway
```

#### Option 3: Heroku Postgres

```bash
# 1. Create Postgres add-on
# 2. Get connection string from Heroku dashboard
# 3. Add to .env.local:

DATABASE_URL=postgresql://user:password@ec2-host.compute.amazonaws.com:5432/database
```

### Connection Pool Configuration

```bash
# Optimized for Vercel serverless (5 connections per instance)
BENCHBOT_PG_POOL_MAX=5

# Idle timeout (30 seconds)
BENCHBOT_PG_IDLE_TIMEOUT_MS=30000

# Connection timeout (3 seconds)
BENCHBOT_PG_CONNECTION_TIMEOUT_MS=3000

# Statement timeout (5 seconds - prevents long-running queries)
BENCHBOT_PG_STATEMENT_TIMEOUT_MS=5000
```

**Why max=5 connections?**
- Each Vercel serverless function instance gets its own pool
- With auto-scaling, 10 concurrent functions × 10 connections = 100 DB connections
- Lower pool sizes prevent database connection exhaustion

### Database Migrations

```bash
# Run migrations manually (if SQL files provided)
psql $BENCHBOT_PG_CONNECTION_STRING -f db/migrations/001_initial_schema.sql

# Verify tables created
psql $BENCHBOT_PG_CONNECTION_STRING -c "\dt"
```

---

## Environment Configuration

### Required Variables (Production)

```bash
# AI Integration
OPENAI_API_KEY=sk-...                      # OpenAI API key

# Database
BENCHBOT_PG_CONNECTION_STRING=postgresql://...  # PostgreSQL connection

# Authentication (Clerk)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_...   # Clerk publishable key
CLERK_SECRET_KEY=sk_live_...                    # Clerk secret key

# Security
MAINTENANCE_API_KEY=...                         # Maintenance endpoint auth
CRON_SECRET=...                                 # Cron job auth
SWAGGER_UI_PASSWORD=...                         # API docs password
```

### Vercel Environment Variables

**Add via Vercel Dashboard**:
1. Go to Project Settings → Environment Variables
2. Add each variable with appropriate scope:
   - **Production**: Required for production deployment
   - **Preview**: Optional for preview deployments
   - **Development**: Use `.env.local` instead

**Security Best Practices**:
- ✅ **NEVER** use `NEXT_PUBLIC_` for sensitive keys
- ✅ **ALWAYS** keep API keys server-side only
- ✅ **ROTATE** secrets regularly
- ✅ **USE** different keys for production vs development

### Optional Variables

```bash
# Email Integration (Resend - 100 emails/day free)
RESEND_API_KEY=re_...
AGENCY_EMAIL=your-email@example.com

# Payment Integration (Stripe)
NEXT_PUBLIC_STRIPE_PAYMENT_LINK=https://buy.stripe.com/...

# External Signals (SEMrush, Ahrefs, etc.)
EXTERNAL_MODE=stub                          # stub | cheap | live
SEMRUSH_API_KEY=...                         # Only if EXTERNAL_MODE=live

# Database Tuning
BENCHBOT_PG_POOL_MAX=5                      # Connection pool size
BENCHBOT_PG_IDLE_TIMEOUT_MS=30000           # Idle timeout
BENCHBOT_PG_STATEMENT_TIMEOUT_MS=5000       # Query timeout
```

See [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md) for complete reference.

---

## Post-Deployment

After a successful deployment, the `.github/workflows/post-deploy-health-checks.yml` workflow automatically runs to verify the health of the production environment.

### 1. Verify Deployment

```bash
# Check health endpoint
curl https://your-domain.vercel.app/api/health

# Expected response:
# {"ok":true,"status":"healthy","timestamp":"...","services":{...}}

# Check database connection
curl https://your-domain.vercel.app/api/health/db

# Expected response:
# {"status":"healthy","pool":{"total":5,"idle":3,"waiting":0}}
```

### 2. Test Authentication

1. Visit `https://your-domain.vercel.app/sign-in`
2. Create a test account
3. Create a test organization
4. Verify org switcher works
5. Test role-based access control

### 3. Configure Cron Jobs

**Vercel Cron Configuration** (`frontend/vercel.json`):

```json
{
  "crons": [
    {
      "path": "/api/cron/refresh-metrics",
      "schedule": "0 2 * * *"
    },
    {
      "path": "/api/cron/process-report-queue",
      "schedule": "0 3 * * *"
    }
  ]
}
```

**Vercel Hobby Plan Limits**:
- Max 2 cron jobs
- Each triggered once daily only
- Cron jobs require `x-vercel-cron` header (automatically added by Vercel)

**Alternative**: Use external cron service (cron-job.org) with `CRON_SECRET` header.

### 4. Configure Domain (Optional)

1. Go to Vercel Project Settings → Domains
2. Add your custom domain
3. Update DNS records as instructed
4. Update Clerk settings with new domain

### 5. Enable Monitoring

**Vercel Analytics**:
1. Project Settings → Analytics
2. Enable Web Analytics (free)
3. View real-time metrics in dashboard

**Sentry Error Tracking** (Recommended for Production):
1. Create account at [sentry.io](https://sentry.io)
2. Create new Next.js project
3. Add environment variables to Vercel:
   ```bash
   # Client-side Sentry
   NEXT_PUBLIC_SENTRY_DSN=https://...@sentry.io/...
   NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0.1          # 10% performance tracing
   NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE=0.0 # 0% general session replay
   NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE=1.0 # 100% error replay

   # Server-side Sentry
   SENTRY_DSN=https://...@sentry.io/...
   SENTRY_PROFILES_SAMPLE_RATE=0.0
   SENTRY_AUTH_TOKEN=...  # For source map uploads
   ```
4. Features:
   - Full-stack error tracking (client + server)
   - Session replay for error reproduction
   - Performance monitoring with distributed tracing
   - Automatic breadcrumb capture
   - User context from Clerk integration

**TrackJS Client Monitoring** (Optional):
1. Create account at [trackjs.com](https://trackjs.com)
2. Add environment variables:
   ```bash
   NEXT_PUBLIC_TRACKJS_TOKEN=...
   NEXT_PUBLIC_TRACKJS_APPLICATION=benchbot-frontend
   ```
3. Features:
   - Browser error tracking
   - User session telemetry
   - Network request monitoring
   - Clerk user context integration

**Observability Self-Test**:
```bash
# Test Sentry and TrackJS configuration
GET /api/observability/self-test?send=1
Header: x-observability-token: $OBSERVABILITY_SELF_TEST_TOKEN

Response:
{
  "sentry": {
    "configured": true,
    "attempted": true,
    "eventId": "abc123..."
  },
  "trackjs": {
    "configured": true
  }
}
```

**Uptime Monitoring** (Optional):
- Configure uptime monitoring (UptimeRobot, Better Uptime)
- Add custom alerts for critical endpoints
- Monitor /api/health and /api/health/db

---

## Monitoring

### Health Checks

**System Health**:
```bash
GET /api/health

Response:
{
  "ok": true,
  "status": "healthy",
  "timestamp": "2025-10-20T12:00:00Z",
  "uptime": 3600,
  "memory": {"used": 84, "total": 106, "percent": 79},
  "services": {
    "openai": "configured",
    "database": "connected"
  }
}
```

**Database Health**:
```bash
GET /api/health/db

Response:
{
  "status": "healthy",
  "pool": {
    "total": 5,
    "idle": 3,
    "waiting": 0
  }
}
```

### Performance Metrics

**Caching Efficiency**:
- OpenAI responses: 30-minute TTL (70% cost reduction)
- Policy checks: 5-minute TTL (80-90% performance improvement)
- Report results: 5-minute TTL

**Response Times** (Target SLAs):
- Health checks: < 100ms
- Report generation: < 3s (cached: < 500ms)
- PDF export: < 2s
- Excel export: < 3s

### Error Monitoring

**Sentry Dashboard** (Recommended):
1. View errors: sentry.io → Projects → benchbot-frontend
2. Key features:
   - Real-time error notifications
   - Stack traces with source maps
   - User context and breadcrumbs
   - Performance metrics and tracing
   - Session replay for error reproduction
3. Alerts:
   - Configure Slack/email notifications
   - Set error thresholds per endpoint
   - Monitor error trends

**TrackJS Dashboard** (Optional):
1. View client errors: trackjs.com → Applications → benchbot-frontend
2. Key features:
   - Browser error tracking
   - User session telemetry
   - Network request monitoring
   - Console logs and breadcrumbs

**Vercel Logs** (Built-in):
1. Go to Vercel Dashboard → Project → Logs
2. Filter by:
   - Error level (4xx, 5xx)
   - Function (specific API route)
   - Time range
3. Limitations: No session replay, limited retention

**Common Error Patterns**:
```bash
# 401 Unauthorized - Check Clerk token
# 403 Forbidden - Check user role/permissions
# 500 Internal Server Error - Check database connection
# Connection timeout - Check pool configuration
```

**Observability Health Check**:
```bash
# Verify error monitoring is configured correctly
curl -X GET https://your-domain.vercel.app/api/observability/self-test?send=1 \
  -H "x-observability-token: $OBSERVABILITY_SELF_TEST_TOKEN"

# Expected response includes Sentry eventId if configured
{
  "sentry": {"configured": true, "attempted": true, "eventId": "..."},
  "trackjs": {"configured": true}
}
```

### Scheduled Job Monitoring

**Cron Job Status**:
```bash
GET /api/cron/health
Authorization: Bearer $CRON_SECRET

Response:
{
  "status": "healthy",
  "timestamp": "2025-10-20T12:00:00Z"
}
```

**Job Ledger**:
```bash
GET /api/jobs/recent?kind=maintenance&limit=10

Response:
[
  {
    "id": "job_abc123",
    "kind": "forecast_accuracy",
    "status": "success",
    "createdAt": "2025-10-20T02:00:00Z",
    "updatedAt": "2025-10-20T02:05:23Z"
  }
]
```

---

## Troubleshooting

### Build Failures

**Issue**: `Error: ENOENT: no such file or directory`

**Solution**:
```bash
# Verify you're in the frontend directory
cd frontend
ls -la .next  # Should exist after build

# Clean build
rm -rf .next
npm run build
```

**Issue**: `Module not found: Can't resolve '...'`

**Solution**:
```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
npm run build
```

### Database Connection Errors

**Issue**: `Connection timeout`

**Solution**:
```bash
# 1. Verify connection string format
echo $BENCHBOT_PG_CONNECTION_STRING

# 2. Test connection directly
psql $BENCHBOT_PG_CONNECTION_STRING -c "SELECT 1"

# 3. Check firewall rules (allow Vercel IPs if cloud database)
# 4. Verify SSL/TLS settings

# 5. Adjust timeouts if needed
BENCHBOT_PG_CONNECTION_TIMEOUT_MS=5000
BENCHBOT_PG_STATEMENT_TIMEOUT_MS=10000
```

**Issue**: `Pool exhausted - no connections available`

**Solution**:
```bash
# Reduce pool size (Vercel serverless optimization)
BENCHBOT_PG_POOL_MAX=3

# Reduce idle timeout
BENCHBOT_PG_IDLE_TIMEOUT_MS=15000

# Check for connection leaks (ensure all queries use withPgClient pattern)
```

### Authentication Issues

**Issue**: `Clerk session not found`

**Solution**:
1. Verify Clerk environment variables are set
2. Check Clerk dashboard → API Keys match deployment
3. Clear browser cookies and try again
4. Verify middleware configuration in `middleware.ts`

**Issue**: `403 Forbidden - Insufficient permissions`

**Solution**:
1. Check user role in organization (requires VIEWER+)
2. Verify permission requirements for endpoint
3. Check `lib/authz.ts` policy cache (may need to clear)

### Cron Job Failures

**Issue**: Cron jobs not executing

**Solution**:
1. Verify `vercel.json` cron configuration
2. Check Vercel Dashboard → Cron Jobs (Hobby plan: max 2 jobs)
3. Verify `CRON_SECRET` environment variable set
4. Check cron endpoint authentication

**Issue**: `401 Unauthorized` on cron endpoints

**Solution**:
```bash
# Verify Vercel adds x-vercel-cron header automatically
# For manual testing, use CRON_SECRET:

curl -X GET https://your-domain.vercel.app/api/cron/health \
  -H "x-vercel-cron: $CRON_SECRET"
```

### Performance Issues

**Issue**: Slow API response times

**Solution**:
```bash
# 1. Check cache hit rates
curl https://your-domain.vercel.app/api/health

# 2. Monitor database pool
curl https://your-domain.vercel.app/api/health/db
# Look for high "waiting" count

# 3. Check external signals mode
EXTERNAL_MODE=stub  # Fastest (demo data)
EXTERNAL_MODE=cheap  # Moderate (free sources)
EXTERNAL_MODE=live  # Slowest (paid vendors)

# 4. Review materialized view freshness
# Refresh manually: POST /api/maintenance/refresh-metrics
```

**Issue**: High memory usage

**Solution**:
```bash
# 1. Check bundle size
npm run build
# Review bundle size warnings

# 2. Optimize imports (use dynamic imports)
# 3. Review PDF generation (large reports)
# 4. Clear expired cache entries
```

### Deployment Rollback

**Immediate Rollback**:
```bash
# Via Vercel Dashboard:
# 1. Go to Deployments
# 2. Find previous working deployment
# 3. Click "..." → "Promote to Production"

# Via CLI:
vercel rollback
```

---

## Production Checklist

Before deploying to production, verify:

- [ ] All environment variables configured in Vercel
- [ ] Database migrations run successfully
- [ ] Clerk authentication configured with production keys
- [ ] `npm run build` passes without errors
- [ ] Health endpoints return 200 status
- [ ] Database connection pool working (check `/api/health/db`)
- [ ] Cron jobs configured in `vercel.json`
- [ ] Custom domain configured (if applicable)
- [ ] Monitoring enabled (Vercel Analytics, Sentry, etc.)
- [ ] Error logging configured
- [ ] Security review completed (no hardcoded secrets)
- [ ] Performance testing done (response times < SLA)
- [ ] Backup strategy defined for database
- [ ] Documentation updated with deployment details

---

## Support & Resources

**Documentation**:
- [ARCHITECTURE.md](ARCHITECTURE.md) - System architecture
- [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md) - Complete env var reference
- [API_ROUTES.md](frontend/API_ROUTES.md) - API documentation
- [AUTH_SETUP_GUIDE.md](frontend/AUTH_SETUP_GUIDE.md) - Authentication setup

**External Resources**:
- [Vercel Documentation](https://vercel.com/docs)
- [Next.js Documentation](https://nextjs.org/docs)
- [Clerk Documentation](https://clerk.com/docs)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)

**Issues & Support**:
- [GitHub Issues](https://github.com/tylersp7/benchbot-llm/issues)
- Email: support@benchbotreporting.ai

---

**Last Updated**: October 20, 2025
**Deployment Platform**: Vercel
**Framework**: Next.js 14.2+
**Database**: PostgreSQL 12+
