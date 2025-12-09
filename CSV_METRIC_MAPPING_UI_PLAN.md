# CSV/Metric-Mapping UI Implementation Plan

This document outlines the implementation plan for the new CSV/Metric-Mapping UI in FunnelLift AI.

## 1. Objective

The goal of this feature is to provide a user-friendly interface that allows users to map the columns from their uploaded CSV files to the standardized metrics used within the FunnelLift AI platform (e.g., "Spend", "Impressions", "Clicks"). This will eliminate the need for users to manually format their CSV files to match a rigid template, making the data ingestion process more flexible and intuitive.

## 2. Implementation Plan

The implementation will be divided into the following phases:

### Phase 1: Database Schema

A new table named `user_column_mappings` will be created to store the mapping configurations for each user or organization.

#### `user_column_mappings` Table Schema:

*   `id` (SERIAL PRIMARY KEY)
*   `org_id` (TEXT, NOT NULL, REFERENCES `organizations` table)
*   `provider_connection_id` (UUID, REFERENCES `provider_connections` table, nullable) - For linking mappings to a specific data source connection.
*   `mapping_name` (TEXT, NOT NULL) - A user-defined name for the mapping (e.g., "Google Ads Export").
*   `column_mapping` (JSONB, NOT NULL) - The actual mapping from CSV header to FunnelLift metric (e.g., `{"cost": "spend", "views": "impressions"}`).
*   `created_at` (TIMESTAMPTZ, default: `now()`)
*   `updated_at` (TIMESTAMPTZ, default: `now()`)

**Indexes**: An index will be created on `org_id` and `provider_connection_id`.

### Phase 2: API Endpoints

New API endpoints will be created to manage the column mappings.

*   **`POST /api/mappings`**: Creates a new column mapping configuration for an organization.
    *   **Request Body**: `{ mapping_name: string, column_mapping: Record<string, string>, provider_connection_id?: string }`
    *   **Response**: The newly created mapping object.
*   **`GET /api/mappings`**: Retrieves all column mapping configurations for an organization.
    *   **Response**: An array of mapping objects.
*   **`PUT /api/mappings/:id`**: Updates an existing column mapping configuration.
    *   **Request Body**: `{ mapping_name?: string, column_mapping?: Record<string, string> }`
    *   **Response**: The updated mapping object.
*   **`DELETE /api/mappings/:id`**: Deletes a column mapping configuration.
*   **`POST /api/mappings/preview`**: An endpoint that accepts a CSV file and returns the headers and a sample of the data to be used in the mapping UI.

### Phase 3: Frontend UI Components

New React components will be created to build the mapping interface.

*   **`CSVUploader.tsx`**: A component to handle the initial CSV file upload. Upon upload, it will call the `/api/mappings/preview` endpoint.
*   **`ColumnMappingRow.tsx`**: A component that displays a single row in the mapping interface, showing the CSV header, a dropdown menu of available FunnelLift metrics, and a sample data point from the CSV.
*   **`ColumnMappingInterface.tsx`**: The main component that orchestrates the mapping process. It will:
    1.  Display the `CSVUploader`.
    2.  After a file is uploaded, it will render a list of `ColumnMappingRow` components, one for each header detected in the CSV.
    3.  Include a text input for the user to name their mapping configuration.
    4.  Provide "Save" and "Cancel" buttons. The "Save" button will call the `POST /api/mappings` endpoint.
*   **`MappingManager.tsx`**: A component to list, edit, and delete existing mapping configurations, using the `GET`, `PUT`, and `DELETE` API endpoints.

### Phase 4: Integration with Data Ingestion

The existing data ingestion and normalization logic will be updated to use the saved mappings.

*   When a user uploads a CSV file for data synchronization, the system will check if a column mapping configuration is associated with that data source.
*   If a mapping exists, the `normalization.ts` service will use it to rename the columns of the incoming data *before* it is processed and inserted into the `raw_imported_metrics` and `normalized_metrics_unified` tables.
*   If no mapping exists, the system will fall back to assuming the CSV headers match the standard FunnelLift metric names.

## 3. Action Plan

I will now create a to-do list to track the implementation of this plan.
