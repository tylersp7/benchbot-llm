/**
 * Widget Schema Validation Tests
 *
 * Tests JSON Schema validation for dashboard widget configurations.
 */

import {
  validateWidget,
  validateDashboardConfig,
  parseWidget,
  parseDashboardConfig,
  isKnownWidgetType,
  WIDGET_SCHEMAS,
} from "../../../../schemas/widgets";

describe("Widget Schema Validation", () => {
  describe("validateWidget", () => {
    it("validates a valid KPI tile widget", () => {
      const widget = {
        id: "revenue_kpi",
        type: "kpi_tile",
        title: "Total Revenue",
        metrics: ["revenue"],
        position: { x: 0, y: 0, w: 3, h: 2 },
        config: {
          showDelta: true,
          format: "currency",
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("validates a valid line chart widget", () => {
      const widget = {
        id: "revenue_trend",
        type: "line_chart",
        title: "Revenue Trend",
        metrics: ["revenue", "spend"],
        position: { x: 0, y: 2, w: 6, h: 3 },
        config: {
          chartType: "line",
          timeRange: "30d",
          granularity: "daily",
          showForecast: true,
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("validates a valid forecast card widget", () => {
      const widget = {
        id: "leads_forecast",
        type: "forecast_card",
        title: "Leads Forecast",
        metrics: ["conversions"],
        config: {
          horizon: "30d",
          showConfidence: true,
          showExplanation: true,
          externalSignals: true,
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("validates a valid map widget", () => {
      const widget = {
        id: "geo_performance",
        type: "map_widget",
        title: "Geographic Performance",
        metrics: ["spend", "conversions"],
        config: {
          mapLevel: "state",
          region: "US",
          colorMetric: "conversions",
          enableDrillDown: true,
          overlays: ["income"],
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("validates a valid recommendations widget", () => {
      const widget = {
        id: "turbo_rec",
        type: "turbo_recommendation",
        title: "Top Priority Action",
        config: {
          maxItems: 1,
          variant: "hero",
          showExplanation: true,
          showImpact: true,
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejects widget missing required id", () => {
      const widget = {
        type: "kpi_tile",
        title: "Revenue",
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "required")).toBe(true);
    });

    it("rejects widget with invalid position values", () => {
      const widget = {
        id: "test",
        type: "kpi_tile",
        title: "Test",
        position: { x: -1, y: 0, w: 3, h: 2 }, // x cannot be negative
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.path.includes("position"))).toBe(true);
    });

    it("rejects KPI tile with invalid format", () => {
      const widget = {
        id: "test",
        type: "kpi_tile",
        title: "Test",
        config: {
          format: "invalid_format", // not in enum
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "enum")).toBe(true);
    });

    it("rejects chart with invalid granularity", () => {
      const widget = {
        id: "test",
        type: "line_chart",
        title: "Test",
        config: {
          granularity: "yearly", // not in enum
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "enum")).toBe(true);
    });

    it("rejects map widget with invalid mapLevel", () => {
      const widget = {
        id: "test",
        type: "map_widget",
        title: "Test",
        config: {
          mapLevel: "city", // not in enum
        },
      };

      const result = validateWidget(widget);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "enum")).toBe(true);
    });

    it("falls back to base schema for unknown widget types", () => {
      // When widget type isn't in WIDGET_SCHEMAS, it uses base schema
      const widget = {
        id: "custom_widget",
        type: "custom_type",
        title: "Custom Widget",
      };

      const result = validateWidget(widget);
      // Base schema validates id and type - both are present
      // Unknown types fall back to base and should pass basic validation
      expect(result.errors.every(e => e.keyword !== "required")).toBe(true);
    });

    it("allows explicit widget type override", () => {
      const widget = {
        id: "test",
        type: "kpi_tile",
        title: "Test",
        config: { showDelta: true },
      };

      const result = validateWidget(widget, "kpi_tile");
      expect(result.valid).toBe(true);
    });
  });

  describe("validateDashboardConfig", () => {
    it("validates a complete dashboard configuration", () => {
      const config = {
        version: "1.0.0",
        templateId: "ecommerce_standard",
        tier: "pro",
        layout: {
          columns: 12,
          rowHeight: 100,
          gap: 16,
        },
        widgets: [
          {
            id: "revenue_kpi",
            type: "kpi_tile",
            title: "Revenue",
            metrics: ["revenue"],
            position: { x: 0, y: 0, w: 3, h: 2 },
            config: { showDelta: true, format: "currency" },
          },
          {
            id: "roas_kpi",
            type: "kpi_tile",
            title: "ROAS",
            metrics: ["roas"],
            position: { x: 3, y: 0, w: 3, h: 2 },
            config: { showDelta: true, format: "decimal", precision: 2 },
          },
        ],
        preferences: {
          currency: "USD",
          compactNumbers: true,
        },
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejects dashboard missing required version", () => {
      const config = {
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "required")).toBe(true);
    });

    it("rejects dashboard with invalid version format", () => {
      const config = {
        version: "1.0", // missing patch version
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "pattern")).toBe(true);
    });

    it("rejects dashboard with empty widgets array", () => {
      const config = {
        version: "1.0.0",
        widgets: [],
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "minItems")).toBe(true);
    });

    it("rejects dashboard with invalid tier", () => {
      const config = {
        version: "1.0.0",
        tier: "platinum", // not in enum
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "enum")).toBe(true);
    });

    it("validates dashboard sections", () => {
      const config = {
        version: "1.0.0",
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
        sections: [
          {
            id: "performance",
            title: "Performance Metrics",
            widgetIds: ["test"],
          },
        ],
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(true);
    });

    it("validates theme configuration", () => {
      const config = {
        version: "1.0.0",
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
        theme: {
          primaryColor: "#FF5733",
          accentColor: "#3498DB",
          darkMode: true,
        },
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(true);
    });

    it("rejects invalid hex color format", () => {
      const config = {
        version: "1.0.0",
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
        theme: {
          primaryColor: "red", // not hex format
        },
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "pattern")).toBe(true);
    });

    it("validates filters configuration", () => {
      const config = {
        version: "1.0.0",
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
        filters: {
          dateRange: {
            preset: "30d",
          },
          platforms: ["google_ads", "meta"],
        },
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(true);
    });

    it("rejects invalid platform in filters", () => {
      const config = {
        version: "1.0.0",
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
        filters: {
          platforms: ["twitter"], // not in enum
        },
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(false);
    });

    it("validates layout constraints", () => {
      const config = {
        version: "1.0.0",
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
        layout: {
          columns: 15, // exceeds maximum of 12
          rowHeight: 100,
        },
      };

      const result = validateDashboardConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.keyword === "maximum")).toBe(true);
    });
  });

  describe("parseWidget", () => {
    it("returns typed widget for valid input", () => {
      const widget = {
        id: "test",
        type: "kpi_tile",
        title: "Test KPI",
        config: { showDelta: true },
      };

      const result = parseWidget<typeof widget>(widget);
      expect(result).toEqual(widget);
    });

    it("throws for invalid widget", () => {
      const widget = {
        type: "kpi_tile",
        // missing required id
      };

      expect(() => parseWidget(widget)).toThrow("Invalid widget configuration");
    });
  });

  describe("parseDashboardConfig", () => {
    it("returns typed config for valid input", () => {
      const config = {
        version: "1.0.0",
        widgets: [{ id: "test", type: "kpi_tile", title: "Test" }],
      };

      const result = parseDashboardConfig<typeof config>(config);
      expect(result).toEqual(config);
    });

    it("throws for invalid config", () => {
      const config = {
        widgets: [], // empty - violates minItems
      };

      expect(() => parseDashboardConfig(config)).toThrow(
        "Invalid dashboard configuration"
      );
    });
  });

  describe("isKnownWidgetType", () => {
    it("returns true for known widget types", () => {
      expect(isKnownWidgetType("kpi_tile")).toBe(true);
      expect(isKnownWidgetType("line_chart")).toBe(true);
      expect(isKnownWidgetType("forecast_card")).toBe(true);
      expect(isKnownWidgetType("map_widget")).toBe(true);
      expect(isKnownWidgetType("recommendations")).toBe(true);
      expect(isKnownWidgetType("turbo_recommendation")).toBe(true);
    });

    it("returns false for unknown widget types", () => {
      expect(isKnownWidgetType("unknown_type")).toBe(false);
      expect(isKnownWidgetType("")).toBe(false);
    });
  });

  describe("WIDGET_SCHEMAS", () => {
    it("contains all expected widget types", () => {
      const expectedTypes = [
        "base",
        "kpi_tile",
        "kpi_strip",
        "line_chart",
        "bar_chart",
        "trend_line",
        "forecast_card",
        "map_widget",
        "geo_map",
        "recommendations",
        "platform_recs",
        "turbo_recommendation",
        "weekly_tips",
        "dashboard",
      ];

      expectedTypes.forEach(type => {
        expect(WIDGET_SCHEMAS).toHaveProperty(type);
      });
    });

    it("maps aliases to the same schema", () => {
      // kpi_strip uses same schema as kpi_tile
      expect(WIDGET_SCHEMAS.kpi_strip).toBe(WIDGET_SCHEMAS.kpi_tile);

      // geo_map uses same schema as map_widget
      expect(WIDGET_SCHEMAS.geo_map).toBe(WIDGET_SCHEMAS.map_widget);

      // recommendation variants use same schema
      expect(WIDGET_SCHEMAS.platform_recs).toBe(WIDGET_SCHEMAS.recommendations);
      expect(WIDGET_SCHEMAS.turbo_recommendation).toBe(
        WIDGET_SCHEMAS.recommendations
      );
      expect(WIDGET_SCHEMAS.weekly_tips).toBe(WIDGET_SCHEMAS.recommendations);
    });
  });
});
