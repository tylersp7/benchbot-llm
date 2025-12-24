# FunnelLift AI Architecture Guide

This document provides a comprehensive overview of FunnelLift AI's system architecture, including the data integration pipeline, forecasting system, monitoring infrastructure, and overall design decisions.

## System Overview

FunnelLift AI is a business intelligence platform that connects to multiple data sources to provide unified reporting, forecasting, and recommendations. The system is designed to help SMBs and marketing agencies make data-driven decisions by consolidating data from various platforms like Google Ads, Meta Ads, Shopify, and more.

The application is structured into different tiers: **Essentials**, **Pro**, and **Enterprise**, each offering a different set of features and capabilities.

### High-Level Architecture

```
                                          ┌───────────────────────┐
                                          │                       │
                                          │                       │
                                          │      FunnelLift AI      │
                                          │ (Next.js Application) │
                                          │                       │
                                          │                       │
┌────────────────┐      ┌───────────────┐ └───────────┬───────────┘      ┌───────────────────┐
│                │      │               │             │             ┌────▶│   External APIs   │
│   Providers    │◀─────┤ Sync Workers  ├─────────────┘             │     │ (Google, OpenAI)  │
│ (Google, etc.) │      │(OAuth, API Key)│                           │     └───────────────────┘
│                │      │               │                           │
└────────────────┘      └───────────────┘                           │
                                                                    │
                                                                    │     ┌───────────────────┐
                                          ┌───────────────────────┐ │     │                   │
                                          │                       │ │     │     Supabase      │
                                          │                       ├─┼────▶│    (Postgres)     │
                                          │    Normalization      │ │     │                   │
                                          │       Pipeline        │ │     └───────────────────┘
                                          │                       ├─┘
                                          │                       │
                                          └───────────────────────┘
```

## Core Components

### Application Architecture (`/frontend`)

#### Technology Stack
- **Framework**: Next.js 14+ with Pages Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Database**: Supabase (PostgreSQL)
- **AI Integration**: OpenAI GPT-4o-mini, ML models for anomaly detection
- **Deployment**: Vercel

#### Key Components
- **Onboarding**: A multi-step flow for business identification and data source connection.
- **Dashboard**: A dynamically generated dashboard based on connected data sources.
- **Sync Workers**: Serverless functions responsible for fetching data from external providers.
- **Normalization Pipeline**: A series of transformations to unify data from different sources.
- **Forecasting Engine**: A set of algorithms that use the normalized data to generate forecasts.
- **AI-Powered Anomaly Detection**: A service that uses machine learning to detect anomalies in key metrics.
- **Billing and Subscription Management**: Integration with Stripe for managing customer subscriptions and billing.
- **Team Management**: UI and backend for managing team members and their roles, integrated with Clerk.
- **Custom Seasonality**: A feature that allows users to configure custom seasonal events and holidays to improve forecast accuracy.

### Data Persistence (Supabase)
- **Providers**: A registry of all supported data sources (`providers` table).
- **Connections**: Secure storage for OAuth tokens and API keys (`org_provider_connections` table).
- **Sync Logs**: A log of all sync operations for observability (`provider_sync_logs` table).
- **Raw Metrics**: A staging area for raw data fetched from providers (`raw_imported_metrics` table).
- **Normalized Metrics**: A unified data model for all metrics, used for forecasting and reporting (`normalized_metrics_unified` and `facts_daily` tables).
- **Anomalies**: Stores detected anomalies in metrics (`anomalies` table).
- **Billing**: Stores billing and subscription information (`subscriptions`, `invoices` tables).
- **Seasonality**: Stores custom seasonality configurations (`seasonality_events` table).

## Data Flow Architecture

### Sync & Normalization Pipeline
1.  **Fetch**: Sync workers fetch raw data from connected sources using OAuth or API keys.
2.  **Store Raw**: The raw data is stored in the `raw_imported_metrics` table.
3.  **Normalize**: A normalization process transforms the raw data into a unified schema and stores it in the `normalized_metrics_unified` table. For CSV uploads, the data is stored in the `facts_daily` table.
4.  **Derive Metrics**: Secondary metrics like CPA, ROAS, and CVR are derived from the normalized data.
5.  **Aggregate**: Data is aggregated by day, channel, product, and region.
6.  **Forecast**: The aggregated data is fed into the forecasting engine.
7.  **Report**: The results are pushed to the dashboard and reports.

## Data Models and Schema

### Core TypeScript Interfaces
```typescript
// From types/db.ts (or equivalent)
export interface Provider {
  id: string;
  name: string;
  type: 'ads' | 'analytics' | 'ecommerce' | 'crm' | 'email' | 'payments' | 'public';
  auth_type: 'oauth' | 'api_key' | 'public';
}

export interface OrgProviderConnection {
  id: string;
  org_id: string;
  provider_id: string;
  auth_payload: any; // Encrypted
  status: 'active' | 'error' | 'disconnected';
  last_sync_at: string;
}

export interface NormalizedMetric {
  org_id: string;
  date: string;
  metric_type: 'spend' | 'clicks' | 'conversions' | 'revenue' | 'cpc' | 'cpm';
  channel: 'meta' | 'google_ads' | 'shopify' | 'crm' | 'email';
  value: number;
}
```

## Forecasting System Architecture

The forecasting system is implemented in TypeScript and runs as a serverless function on Vercel.

### Algorithm Architecture
The forecasting engine takes the `normalized_metrics_unified` data as input and uses a combination of models to generate forecasts. The choice of model is based on the volume and characteristics of the available data for each metric. The system can also be adjusted for custom seasonality events.

## Application Tiers

### Essentials
The **Essentials** tier provides core features, including the simplified dashboard, basic forecasting, and recommendations.

### Pro
The **Pro** tier includes all the features of the Essentials tier, plus:
- Multi-org sidebar
- Modeling sandbox for scenario planning
- Report builder with white-labeling options
- Advanced external signals integration

### Enterprise
The **Enterprise** tier includes all the features of the Pro tier, plus:
- GPT tone toggles for AI-generated text
- Higher API rate limits
- Dedicated support

## Data Source Integration

### Onboarding Workflow
1.  **Business Identification**: The user provides information about their business, including name, website, industry, and goals.
2.  **Connect Data Sources**: The user is presented with a list of available data sources and can connect them using OAuth or API keys.
3.  **Dashboard Auto-Generation**: Based on the connected data sources, a custom dashboard is automatically generated with relevant widgets.

### Authentication
- **OAuth**: The preferred method for connecting data sources. The platform handles the OAuth 2.0 flow and securely stores the tokens.
- **API Key**: For sources that don't support OAuth, the user can provide an API key, which is encrypted and stored securely.

### Sync Workers
- **Asynchronous**: Sync operations run asynchronously in the background as serverless functions.
- **Scheduled**: Syncs are scheduled to run periodically to keep the data up-to-date.
- **On-Demand**: Users can also trigger a manual sync.

## Testing Architecture

The testing strategy follows the testing pyramid, with a focus on unit and integration tests.
- **Unit Tests**: Test individual functions, such as the normalization logic and forecasting algorithms.
- **Integration Tests**: Test the interaction between different components, such as the sync workers and the database.
- **E2E Tests**: High-level tests that simulate user workflows, such as the onboarding process and dashboard interaction.

## Deployment Architecture

The entire application is deployed to Vercel, which handles both the frontend and the serverless API routes. The database is hosted on Supabase.

## Security Architecture

- **Authentication**: User authentication is handled by a third-party service like Clerk or Supabase Auth.
- **Data Encryption**: Sensitive data, such as API keys and OAuth tokens, is encrypted at rest.
- **Row-Level Security (RLS)**: RLS is used in Supabase to ensure that users can only access data for their own organization.

This architecture provides a scalable and maintainable foundation for FunnelLift AI, enabling the platform to support a wide range of data sources and provide valuable insights to users.
