/**
 * Widget Schema Validation Utilities
 *
 * Provides JSON Schema-based validation for dashboard widget configurations.
 * Uses Ajv for fast, draft-07 compatible validation.
 */

import Ajv, { ValidateFunction, ErrorObject } from "ajv";
import addFormats from "ajv-formats";

// Import schemas as JSON
import widgetBaseSchema from "./widget-base.schema.json";
import kpiTileSchema from "./kpi-tile.schema.json";
import chartSchema from "./chart.schema.json";
import forecastCardSchema from "./forecast-card.schema.json";
import mapWidgetSchema from "./map-widget.schema.json";
import recommendationsSchema from "./recommendations.schema.json";
import dashboardConfigSchema from "./dashboard-config.schema.json";

// Schema registry for widget types
export const WIDGET_SCHEMAS = {
  base: widgetBaseSchema,
  kpi_tile: kpiTileSchema,
  kpi_strip: kpiTileSchema,
  line_chart: chartSchema,
  bar_chart: chartSchema,
  trend_line: chartSchema,
  forecast_card: forecastCardSchema,
  map_widget: mapWidgetSchema,
  geo_map: mapWidgetSchema,
  recommendations: recommendationsSchema,
  platform_recs: recommendationsSchema,
  turbo_recommendation: recommendationsSchema,
  weekly_tips: recommendationsSchema,
  dashboard: dashboardConfigSchema,
} as const;

export type WidgetSchemaType = keyof typeof WIDGET_SCHEMAS;

// Initialize Ajv with formats support
const ajv = new Ajv({
  allErrors: true,
  verbose: true,
  strict: false,
});
addFormats(ajv);

// Add all schemas to Ajv
ajv.addSchema(widgetBaseSchema);
ajv.addSchema(kpiTileSchema);
ajv.addSchema(chartSchema);
ajv.addSchema(forecastCardSchema);
ajv.addSchema(mapWidgetSchema);
ajv.addSchema(recommendationsSchema);
ajv.addSchema(dashboardConfigSchema);

// Compiled validators cache
const validators: Map<string, ValidateFunction> = new Map();

/**
 * Get or create a compiled validator for a schema
 */
function getValidator(schemaId: string): ValidateFunction | undefined {
  if (validators.has(schemaId)) {
    return validators.get(schemaId);
  }

  const schema = WIDGET_SCHEMAS[schemaId as WidgetSchemaType];
  if (!schema) {
    return undefined;
  }

  const validator = ajv.compile(schema);
  validators.set(schemaId, validator);
  return validator;
}

/**
 * Validation result with detailed error information
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  path: string;
  message: string;
  keyword: string;
  params: Record<string, unknown>;
}

/**
 * Convert Ajv errors to our format
 */
function formatErrors(
  errors: ErrorObject[] | null | undefined
): ValidationError[] {
  if (!errors) return [];

  return errors.map(err => ({
    path: err.instancePath || "/",
    message: err.message || "Validation failed",
    keyword: err.keyword,
    params: err.params as Record<string, unknown>,
  }));
}

/**
 * Validate a widget configuration against its schema
 */
export function validateWidget(
  widget: unknown,
  widgetType?: string
): ValidationResult {
  // Determine schema to use
  const type = widgetType || (widget as { type?: string })?.type;
  const schemaId = type && type in WIDGET_SCHEMAS ? type : "base";

  const validator = getValidator(schemaId);
  if (!validator) {
    return {
      valid: false,
      errors: [
        {
          path: "/type",
          message: `Unknown widget type: ${type}`,
          keyword: "enum",
          params: { allowedValues: Object.keys(WIDGET_SCHEMAS) },
        },
      ],
    };
  }

  const valid = validator(widget);
  return {
    valid: Boolean(valid),
    errors: formatErrors(validator.errors),
  };
}

/**
 * Validate a complete dashboard configuration
 */
export function validateDashboardConfig(config: unknown): ValidationResult {
  const validator = getValidator("dashboard");
  if (!validator) {
    return {
      valid: false,
      errors: [
        {
          path: "/",
          message: "Dashboard schema not found",
          keyword: "schema",
          params: {},
        },
      ],
    };
  }

  const valid = validator(config);
  const errors = formatErrors(validator.errors);

  // Also validate each widget individually for detailed errors
  const dashboardConfig = config as { widgets?: unknown[] };
  if (valid && dashboardConfig.widgets) {
    dashboardConfig.widgets.forEach((widget, index) => {
      const widgetResult = validateWidget(widget);
      if (!widgetResult.valid) {
        widgetResult.errors.forEach(err => {
          errors.push({
            ...err,
            path: `/widgets/${index}${err.path}`,
          });
        });
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate and return typed widget config (throws on invalid)
 */
export function parseWidget<T = unknown>(
  widget: unknown,
  widgetType?: string
): T {
  const result = validateWidget(widget, widgetType);
  if (!result.valid) {
    const errorMessages = result.errors
      .map(e => `${e.path}: ${e.message}`)
      .join("; ");
    throw new Error(`Invalid widget configuration: ${errorMessages}`);
  }
  return widget as T;
}

/**
 * Validate and return typed dashboard config (throws on invalid)
 */
export function parseDashboardConfig<T = unknown>(config: unknown): T {
  const result = validateDashboardConfig(config);
  if (!result.valid) {
    const errorMessages = result.errors
      .slice(0, 5)
      .map(e => `${e.path}: ${e.message}`)
      .join("; ");
    throw new Error(`Invalid dashboard configuration: ${errorMessages}`);
  }
  return config as T;
}

/**
 * Check if a widget type is known
 */
export function isKnownWidgetType(type: string): type is WidgetSchemaType {
  return type in WIDGET_SCHEMAS;
}

/**
 * Get schema for a widget type (for IDE/documentation)
 */
export function getWidgetSchema(type: WidgetSchemaType): object {
  return WIDGET_SCHEMAS[type];
}

// Export schemas for external use
export {
  widgetBaseSchema,
  kpiTileSchema,
  chartSchema,
  forecastCardSchema,
  mapWidgetSchema,
  recommendationsSchema,
  dashboardConfigSchema,
};
