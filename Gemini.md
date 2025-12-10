# BenchBot / FunnelLift AI Documentation

## 1. Purpose
BenchBot (also referred to as FunnelLift AI) is an AI-powered business intelligence platform designed to transform marketing data (from CSVs or direct integrations) into actionable strategic insights. It leverages OpenAI's GPT-4o-mini to provide "What to do next" recommendations, advanced forecasting with trend projections, and comprehensive data reliability checks. The system aims to democratize access to enterprise-grade analytics for marketing agencies and businesses.

## 2. Features

### Core Analytics & Forecasting
-   **Advanced Forecasting**: Predictive analytics with trend projections, industry benchmarking, and accuracy tracking (sMAPE).
-   **AI Insights**: Strategic recommendations powered by GPT-4o-mini, optimized for cost (70% reduction via caching).
-   **Data Reliability**: Multi-level quality flags (block/warn/info) and confidence scoring to ensure data integrity.
-   **Report Comparison**: Side-by-side analysis of two historical reports to visualize performance deltas.

### Enterprise & Operations
-   **Multi-Tenancy**: Full organization data isolation with Clerk authentication and Role-Based Access Control (RBAC).
-   **Job Ledger**: centralized tracking for background operations (ingestion, maintenance).
-   **Audit Logging**: Enterprise-grade audit trails with structured JSON fallback.
-   **Anonymization**: Automated PII scrubbing and data anonymization upon organization deletion.

### Data Enrichment (External Signals)
-   **Three Operating Modes**:
    -   *Stub*: Zero-cost demo data.
    -   *Cheap*: Free sources (Google Trends, Wikipedia).
    -   *Live*: Premium integration with SEMrush, Ahrefs, Moz, and SimilarWeb.

### Reporting & Export
-   **Multi-Format Export**:
    -   **PDF**: Professional, print-ready reports.
    -   **PowerPoint (PPTX)**: Editable slides with charts for presentations.
    -   **Excel (XLSX)**: Multi-sheet workbooks with customizable themes and sections.
    -   **CSV**: Raw data with forecasting sections.
-   **Batch Processing**: Drag-and-drop support for multiple CSV files with bulk ZIP download.
-   **Scheduled Reports**: Automated weekly/monthly report generation and email delivery.

## 3. Usage

### Web Interface
1.  **Onboarding**: Users identify their business industry and goals.
2.  **Data Connection**: Connect live data sources (Google Ads, Meta, etc.) or upload CSV marketing reports.
3.  **Analysis**: View the auto-generated dashboard with KPIs, AI insights, and forecasts.
4.  **Export**: Download reports in PDF, PPTX, or Excel formats, or schedule them for email delivery.

### Local Development
To run the project locally:

1.  **Clone & Install**:
    ```bash
    git clone <repo-url>
    cd frontend
    npm install
    ```
2.  **Environment Setup**:
    Create `.env.local` with keys for OpenAI (`OPENAI_API_KEY`), Clerk (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`), and Postgres (`BENCHBOT_PG_CONNECTION_STRING`).
3.  **Run Application**:
    ```bash
    npm run dev
    ```
    Access the app at `http://localhost:3000`.

### Deployment
The project is architected for **Vercel** with a **PostgreSQL** database.
-   Pushes to `main` trigger automatic Vercel deployments.
-   Database migrations are managed via SQL scripts in `postgres/migrations`.

## 4. Limitations
-   **Vercel Serverless Limits**: The architecture is optimized for serverless (e.g., connection pooling), which may impose timeout limits on very long-running processes compared to a traditional backend.
-   **Hobby Plan Constraints**: Cron jobs (for scheduled reporting) are limited to 2 per day on Vercel's Hobby plan.
-   **External Signal Costs**: "Live" mode for market intelligence requires separate paid API subscriptions to third-party vendors (SEMrush, etc.).
-   **Data Dependency**: Forecasting accuracy relies heavily on the quality and historical depth of the provided input data.

## 5. Examples

### Workflow: Creating a Monthly Report
1.  User logs in and navigates to the Dashboard.
2.  Clicks "Upload CSV" and selects the previous month's marketing performance data.
3.  BenchBot processes the file, running data quality checks and generating forecasts.
4.  User reviews the "AI Insights" widget for strategic recommendations.
5.  User clicks "Export -> PowerPoint" to generate a slide deck for their client meeting.

### Workflow: Batch Processing for Agencies
1.  An agency user navigates to the "Batch Upload" page.
2.  They drag and drop 10 CSV files (one for each client).
3.  The system processes them sequentially in a background queue.
4.  Once complete, the user clicks "Download All" to get a ZIP file containing 10 PDF reports.

### Workflow: Comparing Performance
1.  User opens the "Report History" sidebar.
2.  Selects the "Q3 Report" and "Q4 Report".
3.  Clicks "Compare".
4.  A comparison view appears, highlighting that "Lead Conversion Rate" increased by 15% while "Cost Per Click" decreased by 5%.

## 6. Roadmap

### Immediate Priorities (Next 2 Weeks)
-   **Custom Branding**: (DONE) Allow agencies to upload logos and define color themes for reports.

### Completed (Recently)
-   **Mobile Responsiveness**: Key components and layouts now adapt to mobile screen sizes, including scrolling tables.
-   **Live External Adapters**: Implemented direct API calls for SEMrush, Wikipedia, FRED, and Moz.
-   **Auth/Audit Persistence**: Audit logging is fully connected to the PostgreSQL database with fallback handling.
-   **PowerPoint Export**: Implemented PPTX export for editable presentations.
-   **Batch Processing**: Enable drag-and-drop batch processing for multiple client CSVs.
-   **Scheduled Reports**: Add automated email delivery for weekly/monthly reports.

### Short-Term (Next Month)
-   **Custom Branding**: (DONE) Allow agencies to upload logos and define color themes for reports.

### Long-Term (Next Quarter)
-   **Advanced Forecasting**: Integrate ARIMA and LSTM models for more complex predictive analytics.
-   **Multi-Client Dashboard**: A unified view to monitor KPIs across all client accounts.
