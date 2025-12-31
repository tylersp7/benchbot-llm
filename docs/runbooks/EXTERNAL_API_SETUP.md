# External API Setup Guide

**Purpose**: Configure live external signal adapters for production use
**Status**: Operations Runbook
**Last Updated**: December 31, 2025

---

## Table of Contents

1. [Overview](#overview)
2. [Mode Configuration](#mode-configuration)
3. [Adapter Setup](#adapter-setup)
   - [SEMrush](#1-semrush)
   - [Ahrefs](#2-ahrefs)
   - [Moz](#3-moz)
   - [SimilarWeb](#4-similarweb)
   - [Google Trends (SerpAPI)](#5-google-trends-serpapi)
4. [Vercel Configuration](#vercel-configuration)
5. [Cost Control](#cost-control)
6. [Verification](#verification)
7. [Troubleshooting](#troubleshooting)

---

## Overview

FunnelLift AI uses a 3-tier external signal system controlled by the `EXTERNAL_MODE` environment variable:

| Mode | Description | Cost | Sources |
|------|-------------|------|---------|
| `stub` | Mock data for development | FREE | All signals return deterministic fake data |
| `cheap` | Free public APIs only | FREE | Google Trends, Wikipedia, GDELT, Calendar, FRED, BLS, Census |
| `live` | Paid vendor APIs | $300-700/mo | SEMrush, Ahrefs, Moz, SimilarWeb + all cheap sources |

### Architecture

```
buildContextPack.ts
        │
        ▼
  ┌─────────────────┐
  │  mode.ts        │ ◄── EXTERNAL_MODE env var
  └────────┬────────┘
           │
           ▼
  ┌─────────────────┐
  │ live-config.ts  │ ◄── Per-source env vars
  └────────┬────────┘
           │
   ┌───────┴───────┬───────────┬───────────┬───────────┐
   ▼               ▼           ▼           ▼           ▼
semrush.ts    ahrefs.ts    moz.ts    similarweb.ts  gtrends.ts
```

### Data Flow

1. `buildContextPack.ts` aggregates signals from all enabled sources
2. `live-config.ts` resolves which sources are active based on mode and env vars
3. Each adapter fetches from its vendor API (with rate limiting and caching)
4. Signals are stored in `ext_signals` table for 24 hours (KV cache)
5. Forecasting engine uses signals for demand adjustments (capped at +/-15%)

---

## Mode Configuration

### Setting the Mode

In your `.env.local` or Vercel dashboard:

```bash
# Development (default)
EXTERNAL_MODE=stub

# Production with free sources only (RECOMMENDED starting point)
EXTERNAL_MODE=cheap

# Production with paid vendors
EXTERNAL_MODE=live
```

### Cheap Mode Sources

When `EXTERNAL_MODE=cheap`, configure which free sources to enable:

```bash
# Default (all free sources)
CHEAP_SOURCES=gtrends,wikipedia,gdelt,calendar,fred,bls,census

# Minimal (fastest)
CHEAP_SOURCES=gtrends,calendar
```

| Source | Data | Update Frequency |
|--------|------|------------------|
| `gtrends` | Search interest trends | Weekly |
| `wikipedia` | Pageview data (awareness proxy) | Daily |
| `gdelt` | News volume (media buzz) | Daily |
| `calendar` | Holidays and seasonality | Static |
| `fred` | Economic indicators (GDP, CPI) | Monthly |
| `bls` | Labor statistics (unemployment) | Monthly |
| `census` | Retail sales data | Monthly |

---

## Adapter Setup

### 1. SEMrush

**Purpose**: Keyword search volume and competition metrics
**Metrics**: `demand_index`, `competitiveness`
**Cost**: ~$99-199/month (Developer API access required)

#### Environment Variables

```bash
# Required for direct API access
SEMRUSH_API_KEY=your-semrush-api-key

# Optional: Custom proxy endpoint (if using middleware)
SEMRUSH_LIVE_ENDPOINT=https://your-proxy.example.com/api/semrush

# Optional: Rate limiting (default: 2 QPS)
SEMRUSH_QPS=2
SEMRUSH_RATE_LIMIT_PER_MIN=120
```

#### API Key Procurement

1. Sign up at [semrush.com](https://www.semrush.com/)
2. Subscribe to a plan with API access (Business+ or standalone API plan)
3. Navigate to: **Account Settings** → **Subscription Info** → **API units**
4. Copy your API key from the API section
5. Note: Developer API is separate from standard SEMrush subscription

#### API Documentation

- [Keyword Overview API](https://developer.semrush.com/api/v3/keyword-reports/keyword-overview/)
- Uses `phrase_this` report type
- Returns: search volume, competition (0-1), 12-month trend

#### Rate Limits

- Free tier: None (requires paid)
- Paid: 10 requests/second (we use 2 QPS conservatively)
- Units: 1 unit per keyword queried

---

### 2. Ahrefs

**Purpose**: Domain authority, backlink metrics, organic traffic
**Metrics**: `visibility`, `competitiveness`
**Cost**: ~$99-199/month (API access with Lite+ plan)

#### Environment Variables

```bash
# Required
AHREFS_API_KEY=your-ahrefs-api-key

# Optional: Custom proxy endpoint
AHREFS_LIVE_ENDPOINT=https://your-proxy.example.com/api/ahrefs

# Optional: Rate limiting (default: 1 QPS)
AHREFS_QPS=1
AHREFS_RATE_LIMIT_PER_MIN=60
```

#### API Key Procurement

1. Sign up at [ahrefs.com](https://ahrefs.com/)
2. Subscribe to Lite, Standard, or Advanced plan
3. Navigate to: **Account** → **API** → **Create API key**
4. Copy the generated API token
5. API access may require contacting Ahrefs support for some plans

#### API Documentation

- [Domain Rating API](https://ahrefs.com/api/documentation)
- [Backlinks Overview](https://ahrefs.com/api/documentation)
- Returns: Domain Rating, backlinks count, referring domains

#### Rate Limits

- Lite: 500 rows/month
- Standard: 100,000 rows/month
- Advanced: Higher limits
- We query conservatively (1 QPS max)

---

### 3. Moz

**Purpose**: Domain authority, link metrics
**Metrics**: `visibility` (Domain Authority), `competitiveness`
**Cost**: ~$99/month for Mozscape API (25,000 rows)

#### Environment Variables

```bash
# Required (both needed for Moz API)
MOZ_ACCESS_ID=mozscape-xxxxxxxxxxxx
MOZ_SECRET_KEY=your-moz-secret-key

# Alternative: Combined API key format
MOZ_API_KEY=access_id:secret_key

# Optional: Custom proxy endpoint
MOZ_LIVE_ENDPOINT=https://your-proxy.example.com/api/moz

# Optional: Rate limiting (default: 1 QPS)
MOZ_QPS=1
MOZ_RATE_LIMIT_PER_MIN=60
```

#### API Key Procurement

1. Sign up at [moz.com](https://moz.com/)
2. Subscribe to Moz Pro with API access, or standalone Mozscape API
3. Navigate to: **Account** → **Mozscape API**
4. Copy your Access ID and Secret Key
5. Both values are required for authentication

#### API Documentation

- [Mozscape API v2](https://moz.com/help/links-api)
- [URL Metrics](https://moz.com/help/links-api/url-metrics)
- Returns: Domain Authority (DA), Page Authority (PA), Spam Score

#### Rate Limits

- Free: 10 requests/month
- Paid: Based on subscription tier
- We use 1 QPS to stay within limits

---

### 4. SimilarWeb

**Purpose**: Website traffic estimates, market share
**Metrics**: `traffic_share`, `visibility`
**Cost**: ~$500+/month (custom pricing, enterprise focus)

#### Environment Variables

```bash
# Required
SIMILARWEB_API_KEY=your-similarweb-api-key

# Optional: Custom proxy endpoint
SIMILARWEB_LIVE_ENDPOINT=https://your-proxy.example.com/api/similarweb

# Optional: Rate limiting (default: 1 QPS)
SIMILARWEB_QPS=1
SIMILARWEB_RATE_LIMIT_PER_MIN=60
```

#### API Key Procurement

1. Sign up at [similarweb.com](https://www.similarweb.com/)
2. Contact sales for API access (not available on self-serve plans)
3. API access typically requires Digital Marketing Intelligence subscription
4. Navigate to: **Settings** → **API** → **Generate Key**
5. Note: This is the most expensive adapter; consider skipping initially

#### API Documentation

- [Digital Data API](https://developer.similarweb.com/)
- [Website Traffic API](https://developer.similarweb.com/traffic-api)
- Returns: Total visits, bounce rate, pages/visit, traffic sources

#### Rate Limits

- Varies by contract
- We use 1 QPS conservatively
- Data updates monthly

---

### 5. Google Trends (SerpAPI)

**Purpose**: Search interest trends, category and brand awareness
**Metrics**: `category_interest`, `brand_interest`
**Cost**: ~$50/month for 5,000 searches (SerpAPI)

#### Environment Variables

```bash
# Option A: SerpAPI (RECOMMENDED - easier setup)
SERPAPI_API_KEY=your-serpapi-key

# Option B: Custom proxy endpoint
GTRENDS_LIVE_ENDPOINT=https://your-proxy.example.com/api/gtrends
GTRENDS_API_KEY=your-proxy-auth-key

# Optional: Rate limiting (default: 0.5 QPS)
GTRENDS_QPS=0.5
GTRENDS_RATE_LIMIT_PER_MIN=30
```

#### SerpAPI Key Procurement

1. Sign up at [serpapi.com](https://serpapi.com/)
2. Choose a plan (Free: 100/month, Paid: $50+/month)
3. Navigate to: **Dashboard** → **API Key**
4. Copy your API key
5. SerpAPI handles the Google Trends scraping for you

#### API Documentation

- [SerpAPI Google Trends](https://serpapi.com/google-trends-api)
- [Interest Over Time](https://serpapi.com/google-trends-interest-over-time)
- Returns: 12-month interest timeline, related queries

#### Rate Limits

- Free: 100 searches/month
- Developer: 5,000 searches/month ($50)
- Business: 15,000 searches/month ($130)
- We use 0.5 QPS (30 req/min) conservatively

---

## Vercel Configuration

### Setting Environment Variables

1. Go to your Vercel project dashboard
2. Navigate to **Settings** → **Environment Variables**
3. Add each variable with appropriate scope:

| Variable | Development | Preview | Production |
|----------|-------------|---------|------------|
| `EXTERNAL_MODE` | `stub` | `cheap` | `live` |
| `SEMRUSH_API_KEY` | (empty) | (empty) | `sk_xxx` |
| `AHREFS_API_KEY` | (empty) | (empty) | `xxx` |
| `MOZ_ACCESS_ID` | (empty) | (empty) | `mozscape-xxx` |
| `MOZ_SECRET_KEY` | (empty) | (empty) | `xxx` |
| `SIMILARWEB_API_KEY` | (empty) | (empty) | `xxx` |
| `SERPAPI_API_KEY` | (empty) | `xxx` | `xxx` |

### Staged Rollout

We recommend enabling adapters incrementally:

**Week 1**: Enable `EXTERNAL_MODE=cheap` (free sources)
**Week 2**: Add `SERPAPI_API_KEY` for Google Trends
**Week 3**: Add `SEMRUSH_API_KEY` for keyword data
**Week 4+**: Add Ahrefs, Moz as needed (SimilarWeb is optional)

---

## Cost Control

### Rate Limiting

All adapters use a token bucket rate limiter (see `lib/external/ratelimit.ts`):

```bash
# Example: Limit SEMrush to 2 queries per second
SEMRUSH_QPS=2

# Or specify per minute
SEMRUSH_RATE_LIMIT_PER_MIN=120
```

### Caching

External signals are cached for 24 hours in Vercel KV:

- Cache key: `ext:${source}:${orgId}:${weekEnd}`
- Reduces API calls by 80-90%
- Invalidation: automatic after 24h, or manual via admin endpoint

### Daily Budget Recommendations

| Adapter | Monthly Cost | Daily API Calls | QPS Setting |
|---------|--------------|-----------------|-------------|
| SEMrush | $99-199 | ~100-200 | 2 |
| Ahrefs | $99-199 | ~50-100 | 1 |
| Moz | $99 | ~50-100 | 1 |
| SimilarWeb | $500+ | ~50 | 1 |
| SerpAPI | $50 | ~150 | 0.5 |

### Monitoring API Usage

Track API usage via telemetry (see `lib/telemetry.ts`):

```typescript
// Telemetry events emitted for each external fetch
emitExternalFetch({
  orgId: 'system',
  source: 'semrush',
  status: 'success' | 'error',
  durationMs: 150,
  error: null
});
```

View in your observability dashboard (Sentry, Datadog, etc.).

---

## Verification

### Testing Configuration

After setting environment variables, verify the setup:

```bash
# Local testing
npm run dev

# Trigger external signal fetch
curl -X POST http://localhost:3000/api/cron/external-advance \
  -H "X-Cron-Token: ${X_CRON_TOKEN}"
```

### Expected Response

```json
{
  "success": true,
  "sources": {
    "semrush": { "status": "fetched", "signals": 2 },
    "ahrefs": { "status": "fetched", "signals": 1 },
    "gtrends": { "status": "fetched", "signals": 2 }
  },
  "totalSignals": 5,
  "duration": "1.2s"
}
```

### Checking Individual Adapters

Use the health check endpoint:

```bash
# Check external signals status
curl http://localhost:3000/api/health?include=external
```

### Log Inspection

Check server logs for fallback warnings:

```
[ExternalSignals][live-fallback] {"source":"semrush","reason":"fetch-failed","error":"Invalid API key"}
```

This indicates the adapter tried to fetch but encountered an issue.

---

## Troubleshooting

### Common Issues

#### 1. "Missing endpoint" Error

**Symptom**: `reason: "missing-endpoint"` in logs

**Cause**: `EXTERNAL_MODE=live` but no `{SOURCE}_LIVE_ENDPOINT` set

**Solution**: Either:
- Set the endpoint URL (for proxy mode)
- Ensure API key is set (for direct mode)
- The adapter should work with just the API key for direct vendor access

#### 2. "Invalid API key" Error

**Symptom**: 401 or 403 response from vendor API

**Solutions**:
- Verify the API key is correctly copied (no extra spaces)
- Check that your subscription includes API access
- Some vendors (SEMrush, Ahrefs) have separate API keys from UI access

#### 3. Rate Limit Exceeded

**Symptom**: 429 Too Many Requests

**Solutions**:
- Lower the QPS setting: `SEMRUSH_QPS=1`
- Check if multiple processes are running
- Enable caching to reduce duplicate calls

#### 4. Fallback to Mock Data

**Symptom**: Signals appear but values seem deterministic/fake

**Check**:
1. Verify `EXTERNAL_MODE` is set correctly
2. Check that API keys are set in the correct environment (Production vs Preview)
3. Look for `[live-fallback]` warnings in logs

#### 5. No Signals Returned

**Symptom**: `buildContextPack` returns empty signals array

**Causes**:
- Terms array is empty
- API returned no data for queried terms
- All adapters fell back to mock (check mode setting)

**Debug**:
```bash
# Check mode resolution
node -e "console.log(process.env.EXTERNAL_MODE || 'stub')"
```

### Support Resources

| Vendor | Support URL |
|--------|-------------|
| SEMrush | [developer.semrush.com/api/support](https://developer.semrush.com/api/support) |
| Ahrefs | [ahrefs.com/api/documentation](https://ahrefs.com/api/documentation) |
| Moz | [moz.com/help/links-api](https://moz.com/help/links-api) |
| SimilarWeb | [developer.similarweb.com](https://developer.similarweb.com) |
| SerpAPI | [serpapi.com/faq](https://serpapi.com/faq) |

---

## Appendix: Environment Variable Reference

```bash
# Mode control
EXTERNAL_MODE=stub|cheap|live           # Required
CHEAP_SOURCES=gtrends,wikipedia,...     # Optional (cheap mode only)
EXTERNAL_ADVANCED=false                 # Optional: Enable CRPS tuning

# SEMrush
SEMRUSH_API_KEY=xxx                     # Required for live
SEMRUSH_LIVE_ENDPOINT=https://...       # Optional proxy
SEMRUSH_QPS=2                           # Optional rate limit

# Ahrefs
AHREFS_API_KEY=xxx                      # Required for live
AHREFS_LIVE_ENDPOINT=https://...        # Optional proxy
AHREFS_QPS=1                            # Optional rate limit

# Moz
MOZ_ACCESS_ID=mozscape-xxx              # Required for live
MOZ_SECRET_KEY=xxx                      # Required for live
MOZ_API_KEY=access:secret               # Alternative combined format
MOZ_LIVE_ENDPOINT=https://...           # Optional proxy
MOZ_QPS=1                               # Optional rate limit

# SimilarWeb
SIMILARWEB_API_KEY=xxx                  # Required for live
SIMILARWEB_LIVE_ENDPOINT=https://...    # Optional proxy
SIMILARWEB_QPS=1                        # Optional rate limit

# Google Trends
SERPAPI_API_KEY=xxx                     # Required for SerpAPI method
GTRENDS_LIVE_ENDPOINT=https://...       # Alternative: custom proxy
GTRENDS_API_KEY=xxx                     # For proxy authentication
GTRENDS_QPS=0.5                         # Optional rate limit

# Free sources (no keys required, but can configure endpoints)
FRED_API_KEY=xxx                        # Optional: increases rate limits
BLS_API_KEY=xxx                         # Optional: enables v2 API
CENSUS_API_KEY=xxx                      # Optional: increases rate limits
```

---

**Related Documents**:
- [EXTERNAL_SIGNAL_RUNBOOK.md](../EXTERNAL_SIGNAL_RUNBOOK.md) - Operations guide
- [IMPLEMENTATION_BACKLOG.md](../IMPLEMENTATION_BACKLOG.md) - Feature roadmap
- `lib/external/live-config.ts` - Configuration resolver source
- `lib/external/mode.ts` - Mode detection source
