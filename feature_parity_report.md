# Feature Parity Report

## 1. Advanced Forecasting (ARIMA / LSTM)

**Status:** ❌ Not Implemented (Node.js/Next.js Stack) / ⚠️ Archived (Python Stack)

### Findings
*   **Current Implementation:** The active codebase (`frontend/lib/forecasting.ts`) relies on `MovingAveragePredictor` and `LinearRegressionPredictor`.
*   **Foundation Models:** There is support for `TimeGPT` and `Chronos` via external APIs (`frontend/lib/server/forecasting-with-foundation-models.ts`), which provides "advanced" capabilities but relies on 3rd party services.
*   **ARIMA/LSTM in Current Code:**
    *   References to `ARIMA` and `LSTM` appear primarily in **comments**, **TODOs**, and **type definitions** (e.g., `frontend/lib/server/forecast-retraining.ts`, `frontend/lib/server/forecasting-v2.ts`).
    *   No active JavaScript/TypeScript implementation of ARIMA or LSTM algorithms was found.
    *   No imports of relevant libraries (e.g., `arima`, `tensorflow.js`, `onnxruntime`) for local execution of these models.
*   **Archived Code:** The `backend_archive_20250826` directory contains Python code that likely implemented these using `statsmodels` and `pytorch`/`tensorflow`, but this is no longer part of the active application.

### Recommendation
Implement a dedicated forecasting service or module within the Node.js environment that:
1.  Porting the ARIMA logic using a JS-compatible library (like `arima` or compiled WASM from C++).
2.  Implementing or loading pre-trained LSTM models using `onnxruntime-node` or `tensorflow.js` for server-side execution.
3.  Ensuring parity with the archived Python implementation's capabilities.

## 2. Multi-Client Dashboard

**Status:** ❌ Not Implemented

### Findings
*   **Current Architecture:** The system is strictly **Multi-Tenant** with strong data isolation (`frontend/lib/db/tenancy.ts`, `frontend/lib/server/auth.ts`).
*   **Dashboard Scope:**
    *   `frontend/pages/dashboard.tsx` and `frontend/components/ProDashboard.tsx` render data for a **single organization** (`orgId`).
    *   API endpoints (`/api/dashboard/*`) are strictly scoped to the authenticated user's active organization.
*   **Agency Features:** There is no evidence of an "Agency View" or "Super Dashboard" that queries or aggregates metrics across multiple `org_id`s simultaneously.
*   **Documentation:** `docs/PROJECT_STATE.md` explicitly lists "Multi-client comparisons" as a missing feature.

### Recommendation
Develop a new "Agency" feature set:
1.  **Agency Concept:** Introduce a higher-level entity (Agency) that can own or access multiple Organizations.
2.  **Aggregated API:** Create endpoints that can accept an array of `orgId`s (or fetch all owned by an Agency) and return aggregated KPIs.
3.  **Unified UI:** Build a dashboard view that lists Client Accounts with high-level summary metrics (Spend, ROAS, Alerts) for quick health monitoring.
