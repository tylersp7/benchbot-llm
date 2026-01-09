# BenchBot GTM Implementation Guide

This document describes the 90-day Go-To-Market features implemented as part of the BenchBot GTM Spec.

## Overview

The implementation covers these key areas:

1. **Week 1-2**: Foundation (cron jobs, URL normalization, error handling)
2. **Week 3-4**: Demo Dashboard (pre-connection value demonstration)
3. **Week 5-6**: Lead Generation (health check email, founder reporting)
4. **Week 7-8**: Activation Tracking (time-to-first-insight, tier gating)
5. **Week 9-12**: Monetization (upgrade attribution, Stripe billing)

---

## 1. Weekly Report Card Cron

**Location**: `vercel.json`

Automated weekly engagement emails to active users.

```json
{
  "path": "/api/cron/weekly-report-card",
  "schedule": "0 10 * * 1"
}
```

**Runs**: Every Monday at 10:00 AM UTC

---

## 2. URL Normalization

**Location**: `lib/server/onboarding-config.ts`

Normalizes website URLs entered during onboarding for consistent analytics.

```typescript
import { normalizeWebsiteUrl } from "@/lib/server/onboarding-config";

const result = normalizeWebsiteUrl("www.EXAMPLE.com/page");
// Returns: {
//   raw: "www.EXAMPLE.com/page",
//   canonical: "https://example.com",
//   domain: "example.com"
// }
```

**Features**:
- Strips www prefix
- Lowercases domain
- Removes paths, query strings
- Adds https:// if missing

---

## 3. Demo Dashboard

**Locations**:
- `lib/demo-data.ts` - Sample data
- `pages/api/demo/dashboard.ts` - API endpoint
- `components/demo/DemoBanner.tsx` - UI banner
- `pages/dashboard.tsx` - Integration

**Purpose**: Shows realistic sample data to users before they connect their data sources, demonstrating the value they'll receive.

**Usage**:
```typescript
import { demoDashboardData } from "@/lib/demo-data";

// Access sample performance summary, forecasts, recommendations
const { performanceSummary, forecastBlock, recommendations } = demoDashboardData;
```

**Includes**:
- Sample performance metrics
- Forecast projections with confidence scores
- 4 sample recommendations (budget, targeting, A/B test)
- Context signals and weekly tips

---

## 4. Health Check Email Enhancement

**Locations**:
- `pages/api/free/health-check/index.ts` - Main API
- `pages/api/free/health-check/email.ts` - Email sender
- `lib/health-check/email-template.ts` - Email templates

**Features**:
- Optional email capture on health check completion
- Sends detailed PDF-style report via email
- Weekly newsletter subscription opt-in
- Lead tracking for conversion funnel

**API**:
```typescript
POST /api/free/health-check
{
  "monthlySpend": 5000,
  "industry": "ecommerce",
  "platforms": ["google_ads", "meta_ads"],
  "email": "user@example.com",  // Optional
  "subscribeWeekly": true        // Optional
}
```

---

## 5. Founder Weekly Email

**Locations**:
- `pages/api/cron/founder-weekly-summary.ts` - Cron job
- `lib/server/founder-email-template.ts` - Email template

**Schedule**: Monday 8:00 AM UTC

**Metrics Reported**:
- New orgs created (week-over-week change)
- Orgs activated (connected first data source)
- Health checks completed
- Recommendation views and actions
- Week-over-week trends

**Configuration**:
Set `FOUNDER_EMAIL` environment variable to receive reports.

---

## 6. Time-to-First-Insight Tracking

**Locations**:
- `postgres/migrations/098_activation_metrics.sql` - Database schema
- `lib/server/activation-tracking.ts` - Helper functions
- `pages/api/data-sources/sync.ts` - Connection/sync tracking
- `pages/api/recommendations/interactions.ts` - Recommendation view tracking

**Milestones Tracked**:
1. `first_connection_at` - When first data source connected
2. `first_sync_at` - When first successful sync completed
3. `first_recommendation_viewed_at` - When first recommendation opened
4. `time_to_first_insight_seconds` - Total activation time

**Usage**:
```typescript
import { recordActivationMilestone } from "@/lib/server/activation-tracking";

// Called automatically in sync API
await recordActivationMilestone(orgId, "connection");
await recordActivationMilestone(orgId, "sync");
await recordActivationMilestone(orgId, "recommendation_viewed");
```

**Database View**:
```sql
SELECT * FROM activation_funnel_summary;
-- Shows: total_orgs, connected, synced, viewed_rec, avg activation times
```

---

## 7. Recommendation Tier Gating

**Locations**:
- `types/simplified-dashboard.d.ts` - Type definitions
- `pages/api/dashboard/simplified-data.ts` - Gating logic
- `lib/server/tier-limits.ts` - Tier configuration

**Tier Limits**:
| Tier | Unlocked Recommendations |
|------|-------------------------|
| Free | 1 |
| Essentials | 3 |
| Pro | Unlimited |
| Enterprise | Unlimited |

**Response Format**:
```typescript
interface SimplifiedRecommendation {
  locked?: boolean;           // true if gated
  requiredTier?: "free" | "essentials" | "pro";  // tier needed to unlock
  // ... other fields
}
```

**Locked Recommendation Display**:
- Title visible
- Impact redacted: "Upgrade to see impact"
- Reason redacted: "Upgrade to unlock this recommendation"

---

## 8. Upgrade Attribution Tracking

**Locations**:
- `postgres/migrations/099_upgrade_events.sql` - Database schema
- `pages/api/billing/track-upgrade.ts` - API endpoint
- `lib/server/tier-limits.ts` - Helper functions

**Trigger Features Tracked**:
- `locked_recommendation` - Hit locked recommendation
- `data_source_limit` - Reached data source limit
- `team_member_limit` - Reached team member limit
- `forecast_limit` - Hit forecast horizon limit
- `simulator_locked` - Tried accessing simulator
- `reports_locked` - Tried exporting reports
- `api_locked` - Tried API access
- `pricing_page` - Visited pricing
- `settings_billing` - Visited billing settings

**API**:
```typescript
POST /api/billing/track-upgrade
{
  "triggerFeature": "locked_recommendation",
  "fromTier": "free",
  "toTier": "essentials",
  "eventType": "cta_click",  // or "checkout_started", "checkout_completed"
  "pageUrl": "/dashboard"
}
```

**Analytics Views**:
```sql
-- Conversion funnel by feature
SELECT * FROM upgrade_funnel_by_feature;

-- Conversion funnel by tier transition
SELECT * FROM upgrade_funnel_by_tier;
```

---

## 9. Stripe Billing Integration

**Locations**:
- `postgres/migrations/100_stripe_integration.sql` - Database schema
- `lib/stripe/client.ts` - Stripe SDK wrapper
- `pages/api/webhooks/stripe.ts` - Webhook handler
- `pages/api/billing/index.ts` - Billing API

### Environment Variables

```bash
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_ESSENTIALS_MONTHLY=price_...
STRIPE_PRICE_ESSENTIALS_YEARLY=price_...
STRIPE_PRICE_PRO_MONTHLY=price_...
STRIPE_PRICE_PRO_YEARLY=price_...
```

### Checkout Flow

1. **Create Checkout Session**:
```typescript
POST /api/billing
{
  "action": "create_checkout",
  "planId": "essentials_monthly",
  "email": "user@example.com"
}
// Returns: { checkoutUrl: "https://checkout.stripe.com/..." }
```

2. **Redirect user to Stripe Checkout**

3. **Webhook processes completion**:
   - `checkout.session.completed` → Updates org tier
   - Links to `upgrade_events` for attribution

### Customer Portal

```typescript
POST /api/billing
{
  "action": "create_portal"
}
// Returns: { portalUrl: "https://billing.stripe.com/..." }
```

### Webhook Events Handled

| Event | Action |
|-------|--------|
| `checkout.session.completed` | Activate subscription, update tier |
| `customer.subscription.updated` | Sync subscription status |
| `customer.subscription.deleted` | Downgrade to free |
| `invoice.paid` | Record payment |
| `invoice.payment_failed` | Set status to past_due |

### Database Tables

- `orgs.stripe_customer_id` - Stripe customer reference
- `orgs.stripe_subscription_id` - Active subscription
- `org_subscriptions` - Subscription details and billing periods
- `org_invoices` - Payment history
- `stripe_webhook_events` - Idempotency tracking

---

## Database Migrations

Apply these migrations in order:

```bash
# URL normalization (adds website_domain to onboarding)
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/097_url_normalization.sql

# Activation metrics tracking
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/098_activation_metrics.sql

# Upgrade attribution events
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/099_upgrade_events.sql

# Stripe billing integration
psql "$BENCHBOT_DATABASE_URL" -f postgres/migrations/100_stripe_integration.sql
```

Or check status with:
```bash
postgres/scripts/migrations-status.sh
```

---

## Testing

Unit tests are provided for:

- `__tests__/unit/lib/server/onboarding-config.test.ts` - URL normalization
- `__tests__/unit/lib/server/tier-limits.test.ts` - Tier comparison and CTAs
- `__tests__/unit/lib/server/activation-tracking.test.ts` - Milestone types
- `__tests__/unit/lib/demo-data.test.ts` - Demo data structure
- `__tests__/unit/lib/stripe/client.test.ts` - Stripe configuration

Run tests:
```bash
npm test -- __tests__/unit/lib/server/
```

---

## Vercel Cron Jobs

| Path | Schedule | Description |
|------|----------|-------------|
| `/api/cron/weekly-report-card` | Monday 10 AM | User engagement emails |
| `/api/cron/founder-weekly-summary` | Monday 8 AM | Founder metrics email |

---

## Feature Flags / Configuration

| Variable | Purpose |
|----------|---------|
| `FOUNDER_EMAIL` | Recipient for weekly founder reports |
| `STRIPE_SECRET_KEY` | Stripe API authentication |
| `STRIPE_WEBHOOK_SECRET` | Webhook signature verification |
| `STRIPE_PRICE_*` | Price IDs for each plan |

---

## Architecture Decisions

1. **Fire-and-forget tracking**: Activation milestone and upgrade event tracking never blocks the main user flow - errors are logged but don't fail requests.

2. **Idempotent webhooks**: Stripe webhooks are deduplicated using `stripe_webhook_events` table to prevent duplicate processing.

3. **Tier sync trigger**: Database trigger automatically syncs `orgs.subscription_tier` when `org_subscriptions` changes.

4. **Demo mode gating**: Demo dashboard only shows for `sources_unlinked` state, ensuring users see real data once connected.

5. **Graceful degradation**: Stripe functions check `isStripeConfigured()` and return appropriate errors when not set up.
