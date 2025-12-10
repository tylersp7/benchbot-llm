# Data Pipeline Analysis & Improvement Plan

This document outlines the findings from a detailed analysis of the FunnelLift AI data pipeline, along with a recommended action plan for optimization and improvement.

## 1. Summary of Findings

The current data pipeline is functional but has several key areas that can be improved for performance, efficiency, and maintainability. The core issues identified are data fetching bottlenecks, database schema redundancy, and numerous small database transactions.

### Key Findings:

*   **Sequential Data Fetching**: The primary performance bottleneck is in the `syncDataSources` function (`data-source-sync.ts`), which fetches data from multiple providers sequentially. This significantly increases the total sync time for users with multiple connected sources.
*   **Database Schema Redundancy**: The `facts_daily` and `normalized_metrics_unified` tables are largely redundant, storing similar daily aggregated data. This increases storage costs, adds complexity to the codebase, and introduces potential data consistency issues.
*   **Inefficient Database Transactions**: For each data source synced, the pipeline makes multiple small, individual database calls (for logging, saving raw data, saving normalized data, and updating credentials). This creates unnecessary overhead from connection and transaction management.
*   **Lack of Benchmarking Feature**: The codebase does not currently contain any implementation for industry benchmarking or anonymized cross-client comparisons. This is a greenfield feature.
*   **ETL Process**: The ETL (Extract, Transform, Load) process is well-structured, with clear transformation logic for each provider. The use of bulk `INSERT` statements with `ON CONFLICT` clauses is highly efficient for the database insertion part of the process.

## 2. Recommended Action Plan

To address these findings, I propose the following action plan, which I will track with a TODO list.

### Phase 1: Performance & Efficiency Overhaul

1.  **Parallelize Data Fetching**:
    *   **Action**: Refactor the `syncDataSources` function in `frontend/lib/server/data-source-sync.ts` to fetch data from all providers concurrently using `Promise.allSettled`.
    *   **Impact**: This will dramatically reduce the total data sync time, providing a much better user experience.

2.  **Consolidate Database Transactions**:
    *   **Action**: Modify the data syncing loop to use a single database transaction per provider. This will involve creating a PL/pgSQL function or passing a database client instance to the various data-saving functions.
    *   **Impact**: This will reduce the load on the database and improve the overall efficiency of the sync process.

### Phase 2: Codebase Simplification & Refactoring

1.  **Eliminate Database Redundancy**:
    *   **Action**: Remove the `facts_daily` table and its associated `saveFactsDaily` function in `frontend/lib/server/etl.ts`. The `normalized_metrics_unified` table will become the single source of truth for daily aggregated metrics.
    *   **Impact**: This will simplify the database schema, reduce storage, and make the codebase easier to maintain.

2.  **Update Downstream Services**:
    *   **Action**: Refactor the forecasting service and any other components that currently rely on `facts_daily` to use `normalized_metrics_unified` instead.
    *   **Impact**: This ensures that all parts of the application are using the new, simplified data model.

### Phase 3: Future Feature Development (Post-Optimization)

1.  **Implement Benchmarking**:
    *   **Action**: Design and implement a new system for calculating and storing industry benchmarks and anonymized cross-client data. This will involve creating new database tables and services.
    *   **Impact**: This will enable a powerful new feature for users, providing valuable context for their data.

I will now proceed with the implementation of this plan, starting with Phase 1.
