# FunnelLift AI Database Setup Guide

Complete guide for setting up and managing the PostgreSQL database for FunnelLift AI, from initial setup to migrations and troubleshooting.

## Table of Contents

1. [Quick Start](#quick-start)
2. [Database Provider Options](#database-provider-options)
3. [Initial Database Setup](#initial-database-setup)
4. [Schema Overview](#schema-overview)
5. [Running Migrations](#running-migrations)
6. [Troubleshooting](#troubleshooting)
7. [Performance Tuning](#performance-tuning)
8. [Maintenance](#maintenance)

---

## Quick Start

### Supabase (Recommended for Production)

```bash
# 1. Create account at https://supabase.com (free tier available)
# 2. Create new project
# 3. Get connection string from Settings → Database → Connection String
# 4. Add to .env.local:
FUNNELLIFT_PG_CONNECTION_STRING="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?sslmode=require"

# 5. Run all migrations
for f in postgres/migrations/*.sql; do
  echo "Applying $f..."
  psql "$FUNNELLIFT_PG_CONNECTION_STRING" -f "$f"
done
```

### Local Supabase (CLI) for Development

```bash
# Ensure Supabase CLI is installed and Docker is running
supabase start --debug

# The CLI uses supabase/config.toml; we point migrations at postgres/migrations
# (schema_paths = ["../postgres/migrations"]). Seeds are disabled by default.

# To reset and re-apply migrations locally
supabase db reset
```

---

## Database Provider Options

- **Supabase**: Recommended for all environments (development, staging, and production) due to its generous free tier, ease of use, and built-in features like authentication and storage.
- **Railway**: A good option for development, but the free tier is limited.
- **Local PostgreSQL**: For developers who prefer to work with a local database.

---

## Initial Database Setup

### Prerequisites

- PostgreSQL 14+ client (`psql`) installed
- A Supabase project or other PostgreSQL database
- The project repository cloned locally

### Step 1: Set Environment Variable

Create a `.env.local` file in the root of the project and add the following line, replacing the placeholder with your actual connection string:

```
FUNNELLIFT_PG_CONNECTION_STRING="your-connection-string"
```

### Step 2: Run Migrations

Run the following command to apply all database migrations:

```bash
for f in postgres/migrations/*.sql; do
  echo "Applying $f..."
  psql "$FUNNELLIFT_PG_CONNECTION_STRING" -f "$f" || exit 1
done
```

### Step 3: Verify Setup

Connect to your database and verify that the new tables have been created:

```bash
psql "$FUNNELLIFT_PG_CONNECTION_STRING" -c "\dt"
```

You should see the following tables, among others:
- `providers`
- `org_provider_connections`
- `provider_sync_logs`
- `raw_imported_metrics`
- `normalized_metrics_unified`

---

## Schema Overview

The FunnelLift AI database is designed to support multi-source data integration, with a schema that is optimized for fetching, storing, and normalizing data from various providers.

### Core Tables

#### `providers`
A registry of all supported data sources.

- `id`: Unique identifier for the provider.
- `name`: The display name of the provider (e.g., "Google Ads").
- `code`: A unique code for the provider (e.g., "google_ads").
- `category`: The category of the provider (e.g., "ads", "analytics").
- `auth_type`: The authentication method used by the provider ("oauth" or "api_key").

#### `org_provider_connections`
Stores the authentication details for each connected data source for each organization.

- `id`: Unique identifier for the connection.
- `org_id`: The organization that this connection belongs to.
- `provider_id`: The data source provider.
- `auth_payload`: An encrypted JSON blob containing the OAuth tokens or API keys.
- `status`: The status of the connection ("active", "error", or "disconnected").
- `last_sync_at`: The timestamp of the last successful sync.

#### `provider_sync_logs`
Logs all sync operations for monitoring and debugging.

- `id`: Unique identifier for the log entry.
- `org_provider_connection_id`: The connection that this log entry belongs to.
- `event_type`: The type of event ("sync_start", "sync_success", or "sync_error").
- `details`: A JSON blob containing additional details about the event.

#### `raw_imported_metrics`
A staging table for the raw data fetched from the data sources.

- `id`: Unique identifier for the raw metric.
- `org_id`: The organization that this metric belongs to.
- `provider_id`: The data source provider.
- `metric_name`: The name of the metric as defined by the provider.
- `metric_date`: The date of the metric.
- `metric_value`: The value of the metric.
- `extra`: A JSON blob containing any additional data from the provider.

#### `normalized_metrics_unified`
A unified table for all metrics, used for reporting and forecasting.

- `id`: Unique identifier for the normalized metric.
- `org_id`: The organization that this metric belongs to.
- `date`: The date of the metric.
- `channel`: The marketing channel (e.g., "google_ads", "meta_ads").
- `metric_type`: The type of metric (e.g., "spend", "clicks", "conversions").
- `metric_value`: The normalized value of the metric.

---

## Running Migrations

Migrations are located in the `postgres/migrations` directory and are applied in lexicographical order.

```bash
# Apply a specific migration
psql "$FUNNELLIFT_PG_CONNECTION_STRING" -f postgres/migrations/025_onboarding_quality.sql
```

---

## Troubleshooting

- **Connection Issues**: Double-check your `FUNNELLIFT_PG_CONNECTION_STRING` and ensure that your database is accessible from your local machine.
- **Migration Errors**: If a migration fails, check the error message for details. You may need to manually fix the issue before re-running the migration.

---

## Performance Tuning

- **Indexing**: The schema includes several indexes to optimize query performance. You can add additional indexes as needed based on your specific query patterns.
- **Connection Pooling**: Use a connection pooler like PgBouncer for production environments to manage connections efficiently.

---

## Maintenance

- **Backups**: Regularly back up your database, especially in production. Supabase and other managed providers offer automated backups.
- **Monitoring**: Monitor your database for performance issues and errors. The `provider_sync_logs` table can be used to monitor the health of your data syncs.
