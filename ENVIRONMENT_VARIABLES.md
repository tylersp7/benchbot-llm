# BenchBot Environment Variables Reference

Complete reference for all environment variables used in BenchBot. Variables are organized by category with detailed descriptions, types, defaults, and security considerations.

## Table of Contents

1. [Core Configuration (REQUIRED)](#core-configuration-required)
2. [Authentication & Authorization (REQUIRED)](#authentication--authorization-required)
3. [Security & API Protection (REQUIRED)](#security--api-protection-required)
4. [Database Configuration (REQUIRED)](#database-configuration-required)
5. [External Signals Integration (OPTIONAL)](#external-signals-integration-optional)
6. [Email Integration (OPTIONAL)](#email-integration-optional)
7. [Payment Integration (OPTIONAL)](#payment-integration-optional)
8. [Deployment & Platform (AUTO-INJECTED)](#deployment--platform-auto-injected)
9. [Observability & Error Monitoring (RECOMMENDED)](#observability--error-monitoring)
10. [Logging & Monitoring (OPTIONAL)](#logging--monitoring-optional)
11. [Development & Testing (DEVELOPMENT ONLY)](#development--testing-development-only)
12. [Feature Flags (OPTIONAL)](#feature-flags-optional)
13. [Performance Tuning (OPTIONAL)](#performance-tuning-optional)
14. [Future Features (NOT YET IMPLEMENTED)](#future-features-not-yet-implemented)

---

## Core Configuration (REQUIRED)

### `OPENAI_API_KEY`
- **Type**: String (API Key)
- **Required**: ✅ Yes
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: OpenAI API key for GPT-4o-mini report generation and AI insights
- **Example**: `sk-proj-abcd1234...`
- **Get Your Key**: https://platform.openai.com/api-keys
- **Used In**:
  - `pages/api/generate-report.ts:78` - Main report generation
  - `pages/api/generate-report-json.ts:153` - JSON endpoint
- **Cost Impact**: Required for AI features (95% cost reduction vs GPT-4 when using GPT-4o-mini)
- **Validation**: Must start with `sk-` prefix

### `NODE_ENV`
- **Type**: Enum (`development` | `production` | `test`)
- **Required**: ⚠️ Auto-set by runtime (do not override unless needed)
- **Default**: `development` (local), `production` (Vercel)
- **Security**: ✅ Safe for client exposure (but no need for `NEXT_PUBLIC_`)
- **Description**: Controls runtime environment behavior
- **Used In**:
  - `lib/logger.ts:65` - Log level and format control
  - `lib/performance-monitor.ts:62` - Performance tracking enablement
  - `lib/auth.ts:406` - Debug logging for auth flows
- **Impact**:
  - `development`: Verbose logging, performance monitoring, detailed error messages
  - `production`: Minimal logging, sanitized errors, optimized performance
  - `test`: Error-level logging only, mock services enabled

---

## Authentication & Authorization (REQUIRED)

### `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- **Type**: String (Public Key)
- **Required**: ✅ Yes
- **Default**: None
- **Security**: ✅ Safe for client exposure (uses `NEXT_PUBLIC_` prefix)
- **Description**: Clerk publishable key for client-side authentication initialization
- **Example**: `pk_test_abc123...` (test), `pk_live_xyz789...` (production)
- **Get Your Key**: https://dashboard.clerk.com → API Keys
- **Used In**:
  - `middleware.ts` - Session validation
  - `lib/auth.ts` - Authentication context
- **Deployment**: Configure in Vercel environment variables

### `CLERK_SECRET_KEY`
- **Type**: String (Secret Key)
- **Required**: ✅ Yes
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: Clerk secret key for server-side authentication verification
- **Example**: `sk_test_abc123...` (test), `sk_live_xyz789...` (production)
- **Get Your Key**: https://dashboard.clerk.com → API Keys
- **Used In**:
  - `lib/auth.ts` - Server-side session verification
  - `pages/api/*` - Protected API routes
- **Deployment**: Configure in Vercel environment variables
- **Validation**: Must start with `sk_test_` or `sk_live_`

### `NEXT_PUBLIC_CLERK_SIGN_IN_URL`
- **Type**: String (URL Path)
- **Required**: ❌ No
- **Default**: `/sign-in`
- **Security**: ✅ Safe for client exposure
- **Description**: Custom sign-in page URL
- **Example**: `/auth/login`
- **Used In**: Clerk redirect logic

### `NEXT_PUBLIC_CLERK_SIGN_UP_URL`
- **Type**: String (URL Path)
- **Required**: ❌ No
- **Default**: `/sign-up`
- **Security**: ✅ Safe for client exposure
- **Description**: Custom sign-up page URL
- **Example**: `/auth/register`
- **Used In**: Clerk redirect logic

### `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`
- **Type**: String (URL Path)
- **Required**: ❌ No
- **Default**: `/`
- **Security**: ✅ Safe for client exposure
- **Description**: Redirect URL after successful sign-in
- **Example**: `/dashboard`
- **Used In**: Clerk post-authentication routing

### `NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL`
- **Type**: String (URL Path)
- **Required**: ❌ No
- **Default**: `/`
- **Security**: ✅ Safe for client exposure
- **Description**: Redirect URL after successful sign-up
- **Example**: `/onboarding`
- **Used In**: Clerk post-registration routing

---

## Security & API Protection (REQUIRED)

### `VALID_API_KEYS`
- **Type**: String (Comma-separated list)
- **Required**: ✅ Yes
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: Comma-separated list of valid API keys for client authentication
- **Example**: `key1,key2,key3` or `live-abc123,live-def456`
- **Generate**: `openssl rand -hex 32`
- **Used In**:
  - `lib/type-guards.ts:233` - API key validation
  - `lib/db/tenancy.ts:21` - Org resolution from API key
- **Rotation**: Recommended quarterly for production
- **Best Practice**: Use different keys per client/environment

### `MAINTENANCE_API_KEY`
- **Type**: String (API Key)
- **Required**: ✅ Yes (for scheduled jobs)
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: Authentication key for maintenance endpoints (forecast accuracy, metric refresh)
- **Example**: `maint_abc123...`
- **Generate**: `openssl rand -hex 32`
- **Used In**:
  - `pages/api/maintenance/refresh-metrics.ts:52` - Metrics refresh endpoint
  - `pages/api/maintenance/run-forecast-accuracy.ts:47` - Accuracy processing
  - `pages/api/maintenance/process-report-queue.ts:29` - Report queue processing
- **Deployment**: Required for Vercel Cron jobs to authenticate
- **Rotation**: Recommended annually

### `CRON_SECRET`
- **Type**: String (Secret)
- **Required**: ✅ Yes (for Vercel Cron)
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: Vercel Cron secret for authenticating scheduled job requests
- **Example**: `cron_secret_abc123...`
- **Generate**: `openssl rand -hex 32`
- **Used In**:
  - `lib/cron-middleware.ts:66` - Cron request validation
- **Deployment**: Auto-configured by Vercel when cron jobs are enabled
- **Documentation**: https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs

### `SWAGGER_UI_PASSWORD`
- **Type**: String (Password)
- **Required**: ✅ Yes
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: Password for accessing `/api-docs` interactive API documentation
- **Example**: `MySecureP@ssw0rd!`
- **Used In**:
  - `pages/api/verify-docs-password.ts:50` - API docs authentication
- **Best Practice**: Use strong password (12+ characters, mixed case, numbers, symbols)
- **Rotation**: Recommended annually or when team members leave

---

## Database Configuration (REQUIRED)

### `BENCHBOT_DATABASE_URL`
- **Type**: String (PostgreSQL Connection String)
- **Required**: ✅ Yes (for production)
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: Primary PostgreSQL connection string (checked first)
- **Format**: `postgresql://user:password@host:port/database?sslmode=require`
- **Example**: `postgresql://benchbot_user:securepass@db.example.com:5432/benchbot?sslmode=require`
- **Used In**:
  - `lib/db/client.ts:24` - Database connection pooling (priority 1)
- **Providers**: Supabase, Railway, Heroku Postgres, AWS RDS
- **SSL Required**: Yes for production databases

### `DATABASE_URL`
- **Type**: String (PostgreSQL Connection String)
- **Required**: ❌ No (fallback)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: Fallback database connection string (checked if `BENCHBOT_DATABASE_URL` not set)
- **Used In**:
  - `lib/db/client.ts:25` - Database connection pooling (priority 2)
- **Note**: Common Vercel/Heroku convention - `BENCHBOT_DATABASE_URL` preferred

### `POSTGRES_URL`
- **Type**: String (PostgreSQL Connection String)
- **Required**: ❌ No (fallback)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: Second fallback database connection string (checked last)
- **Used In**:
  - `lib/db/client.ts:26` - Database connection pooling (priority 3)
- **Note**: Vercel Postgres auto-injects this variable

### `BENCHBOT_PG_POOL_MAX`
- **Type**: Integer
- **Required**: ❌ No
- **Default**: `5`
- **Security**: ✅ Safe
- **Description**: Maximum database connections per serverless function instance
- **Range**: 1-20 (recommended: 5 for Vercel serverless, 10 for dedicated servers)
- **Used In**:
  - `lib/db/client.ts:94` - Connection pool configuration
- **Tuning**: Lower for serverless (avoid exhausting database connection limits), higher for dedicated servers
- **Warning**: Each Vercel function instance creates its own pool - with auto-scaling, total connections = instances × pool size

### `BENCHBOT_PG_IDLE_TIMEOUT_MS`
- **Type**: Integer (milliseconds)
- **Required**: ❌ No
- **Default**: `30000` (30 seconds)
- **Security**: ✅ Safe
- **Description**: How long idle connections stay in the pool before being closed
- **Used In**:
  - `lib/db/client.ts:95` - Connection pool configuration
- **Tuning**: Lower for serverless (aggressive cleanup), higher for long-running servers

### `BENCHBOT_PG_CONNECTION_TIMEOUT_MS`
- **Type**: Integer (milliseconds)
- **Required**: ❌ No
- **Default**: `3000` (3 seconds)
- **Security**: ✅ Safe
- **Description**: Maximum time to wait when acquiring a connection from the pool
- **Used In**:
  - `lib/db/client.ts:96` - Connection pool configuration
- **Tuning**: Fail fast on connection issues (3-5 seconds recommended)

### `BENCHBOT_PG_STATEMENT_TIMEOUT_MS`
- **Type**: Integer (milliseconds)
- **Required**: ❌ No
- **Default**: `5000` (5 seconds)
- **Security**: ✅ Safe
- **Description**: Maximum time a single query can run before being cancelled
- **Used In**: Database client configuration (prevents long-running queries)
- **Tuning**: Balance between complex queries and preventing resource exhaustion

### `SUPABASE_CA_PEM`
- **Type**: String (PEM Certificate)
- **Required**: ❌ No (Supabase only)
- **Default**: None
- **Security**: ✅ Safe (public certificate)
- **Description**: SSL certificate for Supabase database connections
- **Format**: Base64-encoded PEM certificate or raw PEM text
- **Used In**:
  - `lib/db/client.ts:74` - SSL configuration for Supabase connections
- **Example**: `-----BEGIN CERTIFICATE-----\nMIIC...`

### `BENCHBOT_DB_ALLOW_SELF_SIGNED`
- **Type**: Boolean (`true` | `false`)
- **Required**: ❌ No
- **Default**: `false`
- **Security**: ⚠️ **ONLY use in development** - enables self-signed certificates
- **Description**: Allow self-signed SSL certificates for database connections
- **Used In**:
  - `lib/db/client.ts:76` - SSL verification configuration
- **Warning**: Never enable in production (security risk)

---

## External Signals Integration (OPTIONAL)

### `EXTERNAL_MODE`
- **Type**: Enum (`stub` | `cheap` | `live`)
- **Required**: ❌ No
- **Default**: `stub`
- **Security**: ✅ Safe
- **Description**: Controls external data enrichment mode
- **Options**:
  - `stub`: Demo data for development/testing (zero cost)
  - `cheap`: Free sources (Google Trends, Wikipedia, GDELT, calendar events)
  - `live`: Paid vendor APIs (SEMrush, Ahrefs, Moz, SimilarWeb)
- **Used In**:
  - `lib/external/mode.ts:10` - External signals provider selection
  - `pages/api/generate-report.ts:2312` - Advanced features toggle
- **Cost Impact**: `stub` ($0), `cheap` ($0), `live` (varies by vendor)

### `CHEAP_SOURCES`
- **Type**: String (Comma-separated list)
- **Required**: ❌ No
- **Default**: `trends,wiki,gdelt,calendar`
- **Security**: ✅ Safe
- **Description**: Which free sources to enable when `EXTERNAL_MODE=cheap`
- **Options**: `trends` (Google Trends), `wiki` (Wikipedia), `gdelt` (GDELT Project), `calendar` (calendar events)
- **Used In**:
  - `lib/external/mode.ts:18` - Source filtering
- **Example**: `trends,wiki` (only Google Trends and Wikipedia)

### `EXTERNAL_LIVE_FETCH`
- **Type**: Boolean (`0` | `1`)
- **Required**: ❌ No
- **Default**: `0`
- **Security**: ✅ Safe
- **Description**: Global flag to enable live API fetching (overrides `EXTERNAL_MODE`)
- **Used In**:
  - `lib/external/live-config.ts:28` - Live fetch enablement
- **Warning**: Enabling incurs API costs from paid vendors

### `EXTERNAL_ADVANCED`
- **Type**: Boolean (`0` | `1`)
- **Required**: ❌ No
- **Default**: `0`
- **Security**: ✅ Safe
- **Description**: Enable advanced external signals features (experimental)
- **Used In**:
  - `pages/api/generate-report.ts:2312` - Advanced feature gate
  - `pages/api/cron/external-advance.ts:75` - Cron job enablement

### `SHOPIFY_API_KEY`
- **Type**: String (API Key)
- **Required**: ❌ No (only needed when enabling the Shopify connector)
- **Default**: None
- **Security**: 🔒 **Server-side only** (do not expose via `NEXT_PUBLIC_`)
- **Description**: Shopify app client ID used to request store authorization
- **Used In**:
  - `pages/api/connect/shopify/authorize.ts:20` - Builds the OAuth redirect
  - `pages/api/connect/shopify/callback.ts:45` - Exchanges the code for tokens
- **Setup**: Create a private Shopify app, note the API key, and configure the redirect URL in the Shopify dashboard

### `SHOPIFY_API_SECRET`
- **Type**: String (Secret)
- **Required**: ❌ No (paired with `SHOPIFY_API_KEY`)
- **Default**: None
- **Security**: 🔒 **Server-side only**
- **Description**: Shopify app shared secret used to sign the token exchange
- **Used In**:
  - `pages/api/connect/shopify/callback.ts:45` - Sends the client secret during the token exchange
- **Setup**: Copy the shared secret from the same Shopify app that issued the API key

### `SHOPIFY_OAUTH_REDIRECT_URI`
- **Type**: URL
- **Required**: ❌ No (required once the Shopify connector is enabled)
- **Default**: None
- **Security**: ✅ Safe
- **Description**: Publicly reachable callback URL that Shopify will redirect to after authorization (e.g. `https://your-app.vercel.app/api/connect/shopify/callback`)
- **Used In**:
  - `pages/api/connect/shopify/authorize.ts:31` - Builds the OAuth request
  - Shopify app settings **must** list this URL under the app's redirect URIs

### `EXTERNAL_RETRY_ATTEMPTS`
- **Type**: Integer
- **Required**: ❌ No
- **Default**: `3`
- **Security**: ✅ Safe
- **Description**: Number of retry attempts for failed external API requests
- **Used In**:
  - `lib/external/retry.ts:35` - Retry logic configuration
- **Range**: 1-5 (higher values increase latency on failures)

### Paid Vendor API Keys (EXTERNAL_MODE=live)

#### `SEMRUSH_API_KEY`
- **Type**: String (API Key)
- **Required**: ❌ No (required if `EXTERNAL_MODE=live`)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: SEMrush API key for SEO and competitive intelligence data
- **Get Your Key**: https://www.semrush.com/api-analytics/
- **Cost**: Pay-per-use, varies by plan

#### `AHREFS_API_KEY`
- **Type**: String (API Key)
- **Required**: ❌ No (required if `EXTERNAL_MODE=live`)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: Ahrefs API key for backlink and SEO data
- **Get Your Key**: https://ahrefs.com/api
- **Cost**: Enterprise plan required

#### `MOZ_API_KEY`
- **Type**: String (API Key)
- **Required**: ❌ No (required if `EXTERNAL_MODE=live`)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: Moz API key for domain authority and link metrics
- **Get Your Key**: https://moz.com/products/api
- **Cost**: Pro plan required

#### `SIMILARWEB_API_KEY`
- **Type**: String (API Key)
- **Required**: ❌ No (required if `EXTERNAL_MODE=live`)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: SimilarWeb API key for traffic and engagement data
- **Get Your Key**: https://www.similarweb.com/corp/developer/
- **Cost**: Enterprise plan required

---

## Email Integration (OPTIONAL)

### `RESEND_API_KEY`
- **Type**: String (API Key)
- **Required**: ❌ No
- **Default**: None
- **Security**: 🔒 **NEVER use `NEXT_PUBLIC_` prefix** - Server-side only
- **Description**: Resend API key for transactional email delivery
- **Example**: `re_abc123...`
- **Get Your Key**: https://resend.com/api-keys
- **Used In**:
  - `pages/api/send-email.ts:417` - Email delivery endpoint
- **Status**: Configured but inactive (feature not currently used in production)
- **Cost**: Free tier: 100 emails/day, paid plans start at $20/month

### `AGENCY_EMAIL`
- **Type**: String (Email Address)
- **Required**: ❌ No (required if email features enabled)
- **Default**: None
- **Security**: ✅ Safe
- **Description**: Agency email address for receiving report copies
- **Example**: `reports@agency.com`
- **Used In**:
  - `pages/api/send-email.ts:481-482` - BCC email copy logic
- **Status**: Configured but inactive

### `RESEND_RETRY_ATTEMPTS`
- **Type**: Integer
- **Required**: ❌ No
- **Default**: `3`
- **Security**: ✅ Safe
- **Description**: Number of retry attempts for failed email delivery
- **Used In**:
  - `lib/email/resend-retry.ts:25` - Retry logic configuration
- **Range**: 1-5 (higher values increase delivery reliability but also latency)

---

## Payment Integration (OPTIONAL)

### `NEXT_PUBLIC_STRIPE_PAYMENT_LINK`
- **Type**: String (URL)
- **Required**: ❌ No
- **Default**: None
- **Security**: ✅ Safe for client exposure (uses `NEXT_PUBLIC_` prefix)
- **Description**: Stripe payment link URL for premium features
- **Example**: `https://buy.stripe.com/test_abc123...`
- **Create Link**: https://dashboard.stripe.com/payment-links
- **Used In**:
  - `pages/index-simplified.tsx:123` - Payment link button
- **Status**: Configured but not actively used in main flow
- **Mode**: Test mode (test_) vs Live mode (live URLs)

---

## Deployment & Platform (AUTO-INJECTED)

These variables are automatically injected by Vercel and should NOT be manually configured.

### `VERCEL_URL`
- **Type**: String (Domain)
- **Required**: ❌ Auto-injected by Vercel
- **Default**: None
- **Security**: ✅ Safe
- **Description**: Vercel deployment URL (unique per deployment)
- **Example**: `benchbot-abc123.vercel.app`
- **Used In**:
  - `pages/api/create-sample-pdf.ts:102` - Base URL detection
- **Note**: Only available in Vercel deployments (not in local development)

### `VERCEL_GIT_COMMIT_SHA`
- **Type**: String (Git SHA)
- **Required**: ❌ Auto-injected by Vercel
- **Default**: None
- **Security**: ✅ Safe
- **Description**: Git commit SHA of the deployed version
- **Example**: `abc123def456...`
- **Used In**: Testing and deployment tracking
- **Note**: Useful for debugging specific deployments

### `VERCEL_REGION`
- **Type**: String (Region Code)
- **Required**: ❌ Auto-injected by Vercel
- **Default**: None
- **Security**: ✅ Safe
- **Description**: Vercel region where the function is executing
- **Example**: `iad1` (US East), `sfo1` (US West)
- **Used In**: Performance monitoring and logging

### `NEXT_PUBLIC_APP_VERSION`
- **Type**: String (Semantic Version)
- **Required**: ❌ Auto-generated
- **Default**: `2.0.0`
- **Security**: ✅ Safe for client exposure
- **Description**: Application version number (extracted from package.json)
- **Used In**:
  - `next.config.js:247` - Build-time version injection
- **Format**: `major.minor.patch` (e.g., `2.1.0`)

### `NEXT_PUBLIC_APP_URL`
- **Type**: String (URL)
- **Required**: ❌ No (auto-detected)
- **Default**: `http://localhost:3000` (development), auto-detected (production)
- **Security**: ✅ Safe for client exposure
- **Description**: Base application URL
- **Used In**:
  - `pages/api/create-sample-pdf.ts:104` - URL generation for internal API calls
- **Auto-Detection Priority**:
  1. `VERCEL_URL` (if available)
  2. `NEXT_PUBLIC_APP_URL` (if manually set)
  3. `http://localhost:3000` (fallback)

---

## Logging & Monitoring (OPTIONAL)

### `LOG_LEVEL`
- **Type**: Enum (`DEBUG` | `INFO` | `WARN` | `ERROR`)
- **Required**: ❌ No
- **Default**: `INFO`
- **Security**: ✅ Safe
- **Description**: Minimum log level for application logging
- **Used In**:
  - `lib/logger.ts:55` - Log level configuration
- **Levels**:
  - `DEBUG`: All messages (verbose)
  - `INFO`: Informational and above (recommended for development)
  - `WARN`: Warnings and errors only (recommended for production)
  - `ERROR`: Errors only (minimal logging)
- **Production Recommendation**: `WARN` or `ERROR`

### `DEBUG_ACCURACY`
- **Type**: Boolean (`true` | `false`)
- **Required**: ❌ No
- **Default**: `false` (auto-enabled in development)
- **Security**: ✅ Safe
- **Description**: Enable verbose logging for forecast accuracy calculations
- **Used In**:
  - `lib/accuracy-integration.ts:24` - Accuracy debugging
- **Output**: Console logs with accuracy metrics, confidence scores, and diagnostics

### `DIAGNOSTICS_TOKEN`
- **Type**: String (Bearer Token)
- **Required**: ❌ No
- **Default**: None
- **Security**: 🔒 Server-side only (for internal diagnostics)
- **Description**: Authentication token for accessing detailed health/diagnostics endpoints
- **Used In**:
  - `__tests__/production/health/system-health.test.ts:208` - Health check authentication
- **Generate**: `openssl rand -hex 32`
- **Use Case**: Internal monitoring tools, health dashboards

---

## Development & Testing (DEVELOPMENT ONLY)

These variables should ONLY be used in development/testing environments, NEVER in production.

### `DEBUG_TESTS`
- **Type**: Boolean (`true` | `false`)
- **Required**: ❌ No
- **Default**: `false`
- **Security**: ✅ Safe (development only)
- **Description**: Enable verbose test output for debugging
- **Used In**:
  - `__tests__/setup/global.setup.js:11` - Test logging configuration
  - `__tests__/setup/global.setup.js:45` - Verbose error output

### `UPDATE_SNAPSHOTS`
- **Type**: Boolean (`true` | `false`)
- **Required**: ❌ No
- **Default**: `false`
- **Security**: ✅ Safe (development only)
- **Description**: Update test snapshots instead of comparing (Jest snapshots)
- **Used In**:
  - `test/utils/pdfSnapshot.ts:158` - PDF snapshot testing
- **Usage**: `UPDATE_SNAPSHOTS=true npm test`

### `UPDATE_PDF_SNAPSHOT`
- **Type**: Boolean (any truthy value)
- **Required**: ❌ No
- **Default**: `false`
- **Security**: ✅ Safe (development only)
- **Description**: Update PDF visual snapshots
- **Used In**:
  - `__tests__/integration/pdf.snapshot.test.ts:207` - PDF snapshot testing
- **Usage**: `UPDATE_PDF_SNAPSHOT=1 npm test`

### `TEST_BASE_URL`
- **Type**: String (URL)
- **Required**: ❌ No
- **Default**: `http://localhost:3000`
- **Security**: ✅ Safe (testing only)
- **Description**: Base URL for integration and E2E tests
- **Used In**:
  - `__tests__/production/smoke/basic-functionality.test.ts:10` - Test configuration
  - `playwright.config.ts:36` - Playwright base URL
- **Example**: `https://staging.benchbot.com`

### `TEST_DATABASE_URL`
- **Type**: String (PostgreSQL Connection String)
- **Required**: ❌ No (required for database integration tests)
- **Default**: None
- **Security**: ✅ Safe (testing only)
- **Description**: Dedicated database for integration testing
- **Used In**:
  - `__tests__/integration-jsdom/performance-pack.integration.test.ts:5` - Database tests
- **Best Practice**: Use separate test database (automatically cleaned between tests)

### `BENCHBOT_API_URL`
- **Type**: String (URL)
- **Required**: ❌ No (testing only)
- **Default**: `http://localhost:3000`
- **Security**: ✅ Safe (testing only)
- **Description**: API base URL for API integration tests
- **Used In**:
  - `test-api-integration.ts:57` - API testing
  - `test-forecasting-api.ts:36` - Forecasting API testing

### `BENCHBOT_API_KEY`
- **Type**: String (API Key)
- **Required**: ❌ No (testing only)
- **Default**: `test-api-key`
- **Security**: ✅ Safe (testing only - use test keys)
- **Description**: Test API key for authenticated endpoint testing
- **Used In**:
  - `test-api-integration.ts:68` - API authentication testing

### `PLAYWRIGHT_BASE_URL`
- **Type**: String (URL)
- **Required**: ❌ No
- **Default**: `http://localhost:3000`
- **Security**: ✅ Safe (testing only)
- **Description**: Base URL for Playwright E2E tests
- **Used In**:
  - `playwright.config.ts:36` - Playwright configuration

### `CI`
- **Type**: Boolean (any truthy value)
- **Required**: ❌ Auto-set by CI/CD platforms
- **Default**: `false` (local), `true` (GitHub Actions, etc.)
- **Security**: ✅ Safe
- **Description**: Indicates whether code is running in CI/CD environment
- **Used In**:
  - `playwright.config.ts:17` - Forbid .only() tests in CI
  - `playwright.config.ts:20` - Retry configuration (2 retries in CI)
  - `playwright.config.ts:23` - Worker configuration (50% CPU in CI)
- **Impact**: Enables stricter testing, retries, and optimized resource usage

### `ANALYZE`
- **Type**: Boolean (`true` | `false`)
- **Required**: ❌ No
- **Default**: `false`
- **Security**: ✅ Safe (development only)
- **Description**: Enable webpack bundle analyzer
- **Used In**:
  - `next.config.js:20` - Bundle analysis configuration
- **Usage**: `ANALYZE=true npm run build`
- **Output**: Opens interactive bundle size visualization in browser

---

## Feature Flags (OPTIONAL)

### `OPENAI_RETRY_ATTEMPTS`
- **Type**: Integer
- **Required**: ❌ No
- **Default**: `3`
- **Security**: ✅ Safe
- **Description**: Number of retry attempts for failed OpenAI API requests
- **Used In**:
  - `lib/openai/retry.ts:48` - OpenAI retry logic
- **Range**: 1-5 (higher values improve reliability but increase latency on failures)
- **Tuning**: 3 recommended (balances reliability and performance)

---

## Performance Tuning (OPTIONAL)

### `REPORT_WORKER_BATCH`
- **Type**: Integer
- **Required**: ❌ No
- **Default**: `5`
- **Security**: ✅ Safe
- **Description**: Maximum number of reports to process per queue worker run
- **Used In**:
  - `pages/api/maintenance/process-report-queue.ts:14` - Batch size configuration
- **Range**: 1-20 (higher values increase throughput but memory usage)
- **Tuning**: Balance between throughput and memory limits

### `WORKER_MAX_CONCURRENCY`
- **Type**: Integer
- **Required**: ❌ No
- **Default**: `1`
- **Security**: ✅ Safe
- **Description**: Maximum number of concurrent report generation jobs
- **Used In**:
  - `pages/api/maintenance/process-report-queue.ts:17` - Concurrency limit
- **Range**: 1-5 (higher values increase throughput but database connection pressure)
- **Warning**: Each concurrent job holds a database connection - ensure pool size accommodates

---

## Future Features (NOT YET IMPLEMENTED)

These variables are documented but not yet actively used. Reserved for future development.

### AWS S3 Storage (Phase 3+)

#### `AWS_REGION`
- **Type**: String (AWS Region)
- **Required**: ❌ No (future feature)
- **Default**: None
- **Security**: ✅ Safe
- **Description**: AWS region for S3 bucket
- **Example**: `us-east-1`
- **Status**: Not yet implemented

#### `AWS_ACCESS_KEY_ID`
- **Type**: String (AWS Access Key)
- **Required**: ❌ No (future feature)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: AWS access key for S3 authentication
- **Status**: Not yet implemented

#### `AWS_SECRET_ACCESS_KEY`
- **Type**: String (AWS Secret Key)
- **Required**: ❌ No (future feature)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: AWS secret key for S3 authentication
- **Status**: Not yet implemented

#### `AWS_S3_BUCKET_NAME`
- **Type**: String (Bucket Name)
- **Required**: ❌ No (future feature)
- **Default**: None
- **Security**: ✅ Safe
- **Description**: S3 bucket name for report storage
- **Example**: `benchbot-reports`
- **Status**: Not yet implemented

### Observability & Error Monitoring

#### `NEXT_PUBLIC_SENTRY_DSN`
- **Type**: String (DSN URL)
- **Required**: ✅ Recommended for production
- **Default**: None
- **Security**: ✅ Safe for client exposure (uses `NEXT_PUBLIC_` prefix)
- **Description**: Sentry client-side Data Source Name for browser error tracking
- **Example**: `https://abc123@o123456.ingest.sentry.io/7890123`
- **Get Your Key**: https://sentry.io → Create Project → Client Keys
- **Used In**:
  - `sentry.client.config.ts` - Client-side Sentry initialization
  - `pages/_error.tsx` - Custom error page with Sentry capture
- **Status**: ✅ **Implemented (Session 16)**

#### `SENTRY_DSN`
- **Type**: String (DSN URL)
- **Required**: ✅ Recommended for production
- **Default**: None
- **Security**: 🔒 Server-side only (no `NEXT_PUBLIC_` prefix)
- **Description**: Sentry server-side Data Source Name for API error tracking
- **Example**: `https://abc123@o123456.ingest.sentry.io/7890123`
- **Get Your Key**: https://sentry.io → Create Project → Client Keys
- **Used In**:
  - `sentry.server.config.ts` - Server-side Sentry initialization
  - All API routes - Automatic error capture
- **Status**: ✅ **Implemented (Session 16)**

#### `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`
- **Type**: Number (0.0 - 1.0)
- **Required**: ❌ No
- **Default**: `0.1` (10% of transactions)
- **Security**: ✅ Safe for client exposure
- **Description**: Percentage of performance transactions to trace
- **Example**: `0.1` (10%), `0.5` (50%), `1.0` (100%)
- **Impact**: Higher values = more detailed performance data but increased Sentry quota usage
- **Recommendation**: Production: 0.1 (10%), Development: 1.0 (100%)
- **Status**: ✅ **Implemented (Session 16)**

#### `NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE`
- **Type**: Number (0.0 - 1.0)
- **Required**: ❌ No
- **Default**: `0.0` (disabled)
- **Security**: ✅ Safe for client exposure
- **Description**: Percentage of normal sessions to record for session replay
- **Example**: `0.0` (disabled), `0.1` (10%), `1.0` (100%)
- **Impact**: Session replays include user interactions but automatically mask PII
- **Recommendation**: Production: 0.0 (disabled to save quota), Development: 0.1 (10%)
- **Status**: ✅ **Implemented (Session 16)**

#### `NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE`
- **Type**: Number (0.0 - 1.0)
- **Required**: ❌ No
- **Default**: `1.0` (100% of error sessions)
- **Security**: ✅ Safe for client exposure
- **Description**: Percentage of error sessions to record for replay
- **Example**: `1.0` (100% - recommended), `0.5` (50%)
- **Impact**: Captures user session when errors occur for debugging
- **Recommendation**: Production: 1.0 (100% - critical for debugging)
- **Status**: ✅ **Implemented (Session 16)**

#### `SENTRY_PROFILES_SAMPLE_RATE`
- **Type**: Number (0.0 - 1.0)
- **Required**: ❌ No
- **Default**: `0.0` (disabled)
- **Security**: 🔒 Server-side only
- **Description**: Percentage of server transactions to profile
- **Example**: `0.0` (disabled), `0.1` (10%)
- **Impact**: Server profiling for performance optimization
- **Recommendation**: Production: 0.0 (disabled - high overhead)
- **Status**: ✅ **Implemented (Session 16)**

#### `SENTRY_AUTH_TOKEN`
- **Type**: String (Auth Token)
- **Required**: ❌ No (required for source map uploads)
- **Default**: None
- **Security**: 🔒 **NEVER commit or expose** - Server-side only
- **Description**: Sentry authentication token for uploading source maps
- **Example**: `sntrys_abc123...`
- **Get Your Token**: https://sentry.io → Settings → Auth Tokens → Create New Token
- **Used In**: Build process for source map uploads
- **Permissions**: `project:releases` and `project:write`
- **Status**: ✅ **Implemented (Session 16)**

#### `NEXT_PUBLIC_TRACKJS_TOKEN`
- **Type**: String (Application Token)
- **Required**: ❌ No (optional for additional client monitoring)
- **Default**: None
- **Security**: ✅ Safe for client exposure (uses `NEXT_PUBLIC_` prefix)
- **Description**: TrackJS application token for browser error tracking
- **Example**: `abc123def456...`
- **Get Your Token**: https://trackjs.com → Applications → Settings
- **Used In**:
  - `lib/trackjs.ts` - TrackJS initialization with Clerk integration
  - Client-side error boundary
- **Features**: Browser telemetry, network monitoring, user session tracking
- **Status**: ✅ **Implemented (Session 16)**

#### `NEXT_PUBLIC_TRACKJS_APPLICATION`
- **Type**: String (Application Name)
- **Required**: ❌ No
- **Default**: `benchbot-frontend`
- **Security**: ✅ Safe for client exposure
- **Description**: TrackJS application identifier
- **Example**: `benchbot-frontend`
- **Used In**: `lib/trackjs.ts` - TrackJS configuration
- **Status**: ✅ **Implemented (Session 16)**

#### `OBSERVABILITY_SELF_TEST_TOKEN`
- **Type**: String (Random Secret)
- **Required**: ❌ No (recommended for production)
- **Default**: None
- **Security**: 🔒 Server-side only
- **Description**: Authentication token for observability self-test endpoint
- **Example**: `$(openssl rand -hex 32)`
- **Generate**: `openssl rand -hex 32`
- **Used In**: `pages/api/observability/self-test.ts`
- **Purpose**: Verify Sentry and TrackJS configuration without exposing internals
- **Status**: ✅ **Implemented (Session 16)**

### Monitoring Services (Future)

#### `NEXT_PUBLIC_GOOGLE_ANALYTICS_ID`
- **Type**: String (GA Measurement ID)
- **Required**: ❌ No (future feature)
- **Default**: None
- **Security**: ✅ Safe for client exposure
- **Description**: Google Analytics measurement ID for usage tracking
- **Example**: `G-ABC123DEF456`
- **Status**: Not yet implemented

---

## Environment Setup Guide

### 1. Copy Template
```bash
cd frontend
cp .env.example .env.local
```

### 2. Configure Required Variables

**Minimum Required Variables for Local Development**:
```bash
# AI Integration
OPENAI_API_KEY=sk-...

# Authentication (get from https://dashboard.clerk.com)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...

# Security
VALID_API_KEYS=test-key-1,test-key-2
SWAGGER_UI_PASSWORD=local-dev-password
MAINTENANCE_API_KEY=$(openssl rand -hex 32)

# Database (for persistence features)
BENCHBOT_DATABASE_URL=postgresql://user:password@localhost:5432/benchbot
```

### 3. Verify Setup
```bash
npm run build  # Verify TypeScript compilation
npm run dev    # Start development server
```

### 4. Test Configuration
- Visit `http://localhost:3000/api/health` - Check system health
- Visit `http://localhost:3000/api/health/db` - Verify database connection
- Visit `http://localhost:3000/sign-in` - Test Clerk authentication

---

## Production Deployment Checklist

### Required Variables
- [ ] **OPENAI_API_KEY** configured in Vercel
- [ ] **CLERK_SECRET_KEY** configured in Vercel (NEVER commit to git)
- [ ] **NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY** configured in Vercel
- [ ] **BENCHBOT_DATABASE_URL** configured in Vercel (production database)
- [ ] **MAINTENANCE_API_KEY** configured in Vercel (strong random key)
- [ ] **CRON_SECRET** configured in Vercel (auto-set by Vercel Cron)
- [ ] **SWAGGER_UI_PASSWORD** configured in Vercel (strong password)
- [ ] **VALID_API_KEYS** configured in Vercel (production keys only)

### Observability (Highly Recommended)
- [ ] **NEXT_PUBLIC_SENTRY_DSN** configured for client-side error tracking
- [ ] **SENTRY_DSN** configured for server-side error tracking
- [ ] **SENTRY_AUTH_TOKEN** configured for source map uploads
- [ ] **NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE** set to `0.1` (10%)
- [ ] **NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE** set to `1.0` (100%)
- [ ] **NEXT_PUBLIC_TRACKJS_TOKEN** configured (optional)
- [ ] **OBSERVABILITY_SELF_TEST_TOKEN** configured with `openssl rand -hex 32`

### Security Verification
- [ ] All `NEXT_PUBLIC_` variables verified as safe for client exposure
- [ ] No sensitive keys use `NEXT_PUBLIC_` prefix
- [ ] `.env.local` added to `.gitignore` (NEVER commit)
- [ ] Production database has SSL enabled (`sslmode=require`)
- [ ] Database connection pool tuned for serverless (`BENCHBOT_PG_POOL_MAX=5`)

---

## Security Best Practices

### ✅ DO
- Use strong random keys: `openssl rand -hex 32`
- Rotate keys regularly (quarterly for API keys, annually for maintenance keys)
- Use different keys per environment (dev, staging, production)
- Keep all secrets server-side only (never use `NEXT_PUBLIC_` for sensitive data)
- Use environment variables in Vercel dashboard (never commit `.env.local`)
- Enable SSL for all production database connections (`sslmode=require`)
- Monitor failed authentication attempts in logs

### ❌ DON'T
- Never commit `.env.local` to version control
- Never use `NEXT_PUBLIC_` prefix for API keys, secrets, or credentials
- Never hardcode secrets in source code
- Never share production keys in Slack, email, or documentation
- Never log full API keys or connection strings
- Never disable SSL certificate verification in production (`BENCHBOT_DB_ALLOW_SELF_SIGNED=true`)
- Never use weak passwords (minimum 12 characters, mixed case, numbers, symbols)

---

## Troubleshooting

### Missing Required Variables
**Error**: `Environment variable OPENAI_API_KEY is not defined`

**Solution**: Add the variable to `.env.local` or Vercel environment variables

### Database Connection Failures
**Error**: `Error: Connection terminated unexpectedly`

**Solutions**:
1. Verify `BENCHBOT_DATABASE_URL` is correct
2. Check database SSL requirements (add `?sslmode=require`)
3. Verify database is accessible from Vercel region
4. Check connection pool limits (`BENCHBOT_PG_POOL_MAX`)

### Clerk Authentication Errors
**Error**: `Clerk: Missing publishable key`

**Solutions**:
1. Verify `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is set
2. Ensure using correct environment (test vs live keys)
3. Check Clerk dashboard for key validity
4. Verify `CLERK_SECRET_KEY` matches publishable key environment

### CORS Errors in Browser Console
**Issue**: External API calls failing with CORS errors

**Cause**: Using `NEXT_PUBLIC_` prefix for API keys exposes them to browser, but APIs require server-side calls

**Solution**: Remove `NEXT_PUBLIC_` prefix and move API calls to server-side API routes

---

## Additional Resources

- **Vercel Environment Variables**: https://vercel.com/docs/environment-variables
- **Next.js Environment Variables**: https://nextjs.org/docs/basic-features/environment-variables
- **Clerk Authentication**: https://clerk.com/docs/quickstarts/nextjs
- **OpenAI API**: https://platform.openai.com/docs/api-reference
- **PostgreSQL Connection Strings**: https://www.postgresql.org/docs/current/libpq-connect.html#LIBPQ-CONNSTRING

---

**Last Updated**: October 20, 2025
**Version**: 2.0.0
**Total Variables Documented**: 70+
