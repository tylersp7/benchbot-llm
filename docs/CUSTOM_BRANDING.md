# Custom Branding Guide

## Overview
BenchBot now allows organizations to customize their reports and the application interface with their own branding. This includes uploading a custom logo and defining a primary brand color.

## Features
-   **Custom Logo**: Displayed in the application header and on generated PDF reports.
-   **Primary Brand Color**: Applied to:
    -   Application buttons and links.
    -   Main background gradient.
    -   PDF report headers and accents.
    -   Excel report headers.

## Configuration

### Organization Settings
Admins and Owners can configure branding settings via the dedicated settings page:
`https://[your-app-url]/org/[org-id]/settings/branding`

1.  **Logo Upload**:
    *   Supports PNG and JPG formats.
    *   Maximum file size: 2MB.
    *   *Note: Currently uses a placeholder for file storage. In production, this should be integrated with an object storage service like AWS S3.*

2.  **Brand Color**:
    *   Select a color using the color picker or enter a hex code (e.g., `#6366F1`).
    *   The system automatically generates darker shades for hover states and gradients.

## Technical Implementation

### Database
Settings are stored in the `org_settings` table:
-   `logo_url` (text): URL to the stored logo image.
-   `brand_primary_color` (text): Hex color code.

### API
-   `GET /api/org/[orgId]/settings/branding`: Retrieve current settings.
-   `POST /api/org/[orgId]/settings/branding`: Update settings.

### Report Generation
-   **PDF**: `lib/pdf-layout.ts` dynamically fetches the logo and color to render the report header.
-   **Excel**: `lib/xlsx-export.ts` uses the brand color for worksheet headers.

### Frontend
-   `pages/index.tsx`: Dynamically applies CSS variables (`--color-brand-primary`) based on the fetched settings.
