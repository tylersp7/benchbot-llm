# Pro Widget Editor UI Implementation Plan

This document outlines the implementation plan for the new Pro Widget Editor UI in FunnelLift AI.

## 1. Objective

The goal of this feature is to empower advanced users with the ability to create, customize, and manage their own dashboard widgets. This will provide a highly flexible and personalized data visualization experience, allowing users to tailor their dashboards to their specific needs and priorities.

## 2. Implementation Plan

The implementation will be divided into the following phases:

### Phase 1: Database Schema

A new table named `user_dashboard_widgets` will be created to store the configurations for user-defined widgets.

#### `user_dashboard_widgets` Table Schema:

*   `id` (SERIAL PRIMARY KEY)
*   `org_id` (TEXT, NOT NULL, REFERENCES `organizations` table)
*   `widget_name` (TEXT, NOT NULL)
*   `widget_type` (TEXT, NOT NULL) - e.g., 'line_chart', 'bar_chart', 'kpi_card', 'data_table'
*   `config` (JSONB, NOT NULL) - A flexible field to store widget-specific settings, such as the data source, metrics to display, chart colors, axis labels, etc.
*   `created_at` (TIMESTAMPTZ, default: `now()`)
*   `updated_at` (TIMESTAMPTZ, default: `now()`)

**Indexes**: An index will be created on `org_id`.

### Phase 2: API Endpoints

New API endpoints will be created to manage the custom widgets.

*   **`POST /api/widgets`**: Creates a new custom widget configuration for an organization.
    *   **Request Body**: `{ widget_name: string, widget_type: string, config: Record<string, any> }`
    *   **Response**: The newly created widget object.
*   **`GET /api/widgets`**: Retrieves all custom widget configurations for an organization.
    *   **Response**: An array of widget objects.
*   **`PUT /api/widgets/:id`**: Updates an existing custom widget configuration.
    *   **Request Body**: `{ widget_name?: string, widget_type?: string, config?: Record<string, any> }`
    *   **Response**: The updated widget object.
*   **`DELETE /api/widgets/:id`**: Deletes a custom widget configuration.

### Phase 3: Frontend UI Components

New React components will be created to build the widget editor interface.

*   **`WidgetTypeSelector.tsx`**: A component that allows users to choose the type of widget they want to create (e.g., line chart, KPI card).
*   **`WidgetConfigurator.tsx`**: A dynamic component that renders the appropriate configuration options based on the selected widget type. For example, for a line chart, it would show options for selecting metrics for the X and Y axes, line colors, etc.
*   **`WidgetPreview.tsx`**: A component that displays a live, real-time preview of the widget as the user configures it.
*   **`WidgetEditor.tsx`**: The main component that orchestrates the widget creation and editing process. It will use the `WidgetTypeSelector`, `WidgetConfigurator`, and `WidgetPreview` components. It will also handle saving the widget configuration via the API.
*   **`WidgetLibrary.tsx`**: A component that displays a gallery of the user's saved custom widgets, allowing them to edit or delete them.

### Phase 4: Integration with Dashboard

The existing dashboard rendering logic will be updated to incorporate the user-defined widgets.

*   The dashboard loading process will be modified to fetch custom widgets from the `/api/widgets` endpoint in addition to the standard, pre-defined widgets.
*   A generic `CustomWidgetRenderer.tsx` component will be created. This component will take a widget configuration object and dynamically render the appropriate chart or visualization based on the `widget_type` and `config` properties.
*   The dashboard will be updated to include a mechanism for users to add their custom widgets from the `WidgetLibrary` to their dashboard layout.

## 3. Action Plan

I will now create a to-do list to track the implementation of this plan.
