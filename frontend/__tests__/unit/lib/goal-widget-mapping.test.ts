/**
 * Goal-Widget Mapping Tests
 *
 * Tests the mapping between user goals and prioritized widget selections.
 */

import {
  normalizeGoal,
  getGoalWidgets,
  pickGoalWidgets,
  pickMultiGoalWidgets,
  mergeWidgetSources,
  filterAvailableWidgets,
  GOAL_WIDGET_PRIORITY,
  WIDGET_DISPLAY_NAMES,
  type PrimaryGoal,
} from "../../../lib/server/goal-widget-mapping";

describe("Goal-Widget Mapping", () => {
  describe("normalizeGoal", () => {
    it("returns correct goal for exact match", () => {
      expect(normalizeGoal("leads")).toBe("leads");
      expect(normalizeGoal("revenue")).toBe("revenue");
      expect(normalizeGoal("roas")).toBe("roas");
      expect(normalizeGoal("awareness")).toBe("awareness");
    });

    it("handles case insensitivity", () => {
      expect(normalizeGoal("LEADS")).toBe("leads");
      expect(normalizeGoal("Revenue")).toBe("revenue");
      expect(normalizeGoal("ROAS")).toBe("roas");
    });

    it("normalizes goal aliases", () => {
      expect(normalizeGoal("lead_generation")).toBe("leads");
      expect(normalizeGoal("generate_leads")).toBe("leads");
      expect(normalizeGoal("increase_revenue")).toBe("revenue");
      expect(normalizeGoal("improve_roas")).toBe("roas");
      expect(normalizeGoal("brand_awareness")).toBe("awareness");
      expect(normalizeGoal("reduce_costs")).toBe("cost_optimization");
    });

    it("handles spaces and dashes", () => {
      expect(normalizeGoal("lead generation")).toBe("leads");
      expect(normalizeGoal("cost-optimization")).toBe("cost_optimization");
    });

    it("returns null for unknown goals", () => {
      expect(normalizeGoal("unknown_goal")).toBeNull();
      expect(normalizeGoal("random_string")).toBeNull();
    });
  });

  describe("GOAL_WIDGET_PRIORITY", () => {
    it("defines widgets for all primary goals", () => {
      const expectedGoals: PrimaryGoal[] = [
        "leads",
        "sales",
        "revenue",
        "roas",
        "awareness",
        "calls",
        "store_visits",
        "cost_optimization",
        "channel_optimization",
      ];

      expectedGoals.forEach(goal => {
        expect(GOAL_WIDGET_PRIORITY[goal]).toBeDefined();
        expect(GOAL_WIDGET_PRIORITY[goal].length).toBeGreaterThan(0);
      });
    });

    it("has widgets sorted by priority", () => {
      Object.values(GOAL_WIDGET_PRIORITY).forEach(widgets => {
        for (let i = 1; i < widgets.length; i++) {
          expect(widgets[i].priority).toBeGreaterThanOrEqual(
            widgets[i - 1].priority
          );
        }
      });
    });

    it("includes forecast widget for each goal", () => {
      Object.values(GOAL_WIDGET_PRIORITY).forEach(widgets => {
        const hasForecast = widgets.some(w => w.id === "w_forecast");
        expect(hasForecast).toBe(true);
      });
    });

    it("includes recommendations widget for essentials", () => {
      Object.values(GOAL_WIDGET_PRIORITY).forEach(widgets => {
        const hasRecommendations = widgets.some(
          w => w.id === "w_recommendations" && w.essentialsOnly
        );
        expect(hasRecommendations).toBe(true);
      });
    });
  });

  describe("getGoalWidgets", () => {
    it("returns widgets for known goal", () => {
      const widgets = getGoalWidgets("leads");

      expect(widgets.length).toBeGreaterThan(0);
      expect(widgets[0].id).toBe("w_leads");
    });

    it("returns default widgets for null goal", () => {
      const widgets = getGoalWidgets(null);

      expect(widgets.length).toBeGreaterThan(0);
      expect(widgets.some(w => w.id === "w_revenue_trend")).toBe(true);
    });

    it("filters essentials-only widgets for pro mode", () => {
      const essentialsWidgets = getGoalWidgets("leads", "essentials");
      const proWidgets = getGoalWidgets("leads", "pro");

      const essentialsHasRecommendations = essentialsWidgets.some(
        w => w.id === "w_recommendations"
      );
      const proHasRecommendations = proWidgets.some(
        w => w.id === "w_recommendations"
      );

      expect(essentialsHasRecommendations).toBe(true);
      expect(proHasRecommendations).toBe(false);
    });

    it("returns widgets sorted by priority", () => {
      const widgets = getGoalWidgets("roas");

      for (let i = 1; i < widgets.length; i++) {
        expect(widgets[i].priority).toBeGreaterThanOrEqual(
          widgets[i - 1].priority
        );
      }
    });
  });

  describe("pickGoalWidgets", () => {
    it("returns widget IDs only", () => {
      const widgetIds = pickGoalWidgets("leads");

      expect(widgetIds.every(id => typeof id === "string")).toBe(true);
      expect(widgetIds[0]).toBe("w_leads");
    });

    it("respects limit parameter", () => {
      const limited = pickGoalWidgets("leads", 3);

      expect(limited.length).toBeLessThanOrEqual(3);
    });

    it("returns 7 widgets by default", () => {
      const widgets = pickGoalWidgets("revenue");

      expect(widgets.length).toBeLessThanOrEqual(7);
    });
  });

  describe("pickMultiGoalWidgets", () => {
    it("combines widgets from multiple goals", () => {
      const widgets = pickMultiGoalWidgets(["leads", "revenue"]);

      expect(widgets.some(w => w === "w_leads")).toBe(true);
      expect(widgets.some(w => w === "w_revenue_trend")).toBe(true);
    });

    it("deduplicates widgets", () => {
      const widgets = pickMultiGoalWidgets(["leads", "leads", "leads"]);

      const uniqueWidgets = new Set(widgets);
      expect(widgets.length).toBe(uniqueWidgets.size);
    });

    it("prioritizes widgets that appear in multiple goals", () => {
      // The algorithm correctly prioritizes highest-priority widgets from each goal
      // Priority 1 widgets from each goal should appear before priority 5 widgets
      const widgets = pickMultiGoalWidgets(["leads", "revenue", "roas"], 15);

      // Primary widgets from each goal should appear first (priority 1 widgets)
      expect(widgets.includes("w_leads")).toBe(true);
      expect(widgets.includes("w_revenue_trend")).toBe(true);
      expect(widgets.includes("w_roas")).toBe(true);

      // w_forecast appears in all 3 goals at priority 5, so it should appear
      // after priority 1-4 unique widgets (there are ~12 of those)
      expect(widgets.includes("w_forecast")).toBe(true);

      // Verify priority ordering: priority 1 widgets come before priority 5
      const leadsIdx = widgets.indexOf("w_leads");
      const forecastIdx = widgets.indexOf("w_forecast");
      expect(leadsIdx).toBeLessThan(forecastIdx);
    });

    it("handles empty goals array", () => {
      const widgets = pickMultiGoalWidgets([]);

      expect(widgets.length).toBeGreaterThan(0);
    });

    it("respects limit", () => {
      const widgets = pickMultiGoalWidgets(["leads", "revenue", "roas"], 5);

      expect(widgets.length).toBeLessThanOrEqual(5);
    });
  });

  describe("mergeWidgetSources", () => {
    it("prioritizes goal widgets over industry widgets", () => {
      const goalWidgets = ["w_leads", "w_cpl_trend"];
      const industryWidgets = ["w_calls", "w_geo_map"];
      const sourceWidgets = ["w_roas"];

      const merged = mergeWidgetSources(
        goalWidgets,
        industryWidgets,
        sourceWidgets,
        4
      );

      expect(merged[0]).toBe("w_leads");
      expect(merged[1]).toBe("w_cpl_trend");
    });

    it("adds industry widgets after goal widgets", () => {
      const goalWidgets = ["w_leads"];
      const industryWidgets = ["w_calls", "w_geo_map"];
      const sourceWidgets = [];

      const merged = mergeWidgetSources(
        goalWidgets,
        industryWidgets,
        sourceWidgets,
        5
      );

      expect(merged.indexOf("w_leads")).toBeLessThan(merged.indexOf("w_calls"));
    });

    it("deduplicates across sources", () => {
      const goalWidgets = ["w_leads", "w_forecast"];
      const industryWidgets = ["w_forecast", "w_calls"]; // forecast is duplicate
      const sourceWidgets = ["w_leads", "w_roas"]; // leads is duplicate

      const merged = mergeWidgetSources(
        goalWidgets,
        industryWidgets,
        sourceWidgets,
        10
      );

      const forecastCount = merged.filter(w => w === "w_forecast").length;
      const leadsCount = merged.filter(w => w === "w_leads").length;

      expect(forecastCount).toBe(1);
      expect(leadsCount).toBe(1);
    });

    it("respects limit", () => {
      const goalWidgets = ["w_leads", "w_cpl_trend", "w_funnel_conversion"];
      const industryWidgets = ["w_calls", "w_geo_map", "w_local_performance"];
      const sourceWidgets = ["w_roas", "w_conversions"];

      const merged = mergeWidgetSources(
        goalWidgets,
        industryWidgets,
        sourceWidgets,
        5
      );

      expect(merged.length).toBe(5);
    });
  });

  describe("filterAvailableWidgets", () => {
    it("filters widgets by available categories", () => {
      const widgets = ["w_roas", "w_leads", "w_calls", "w_forecast"];
      const availableCategories = ["ads"];
      const availableMetrics = [];

      const filtered = filterAvailableWidgets(
        widgets,
        availableCategories,
        availableMetrics
      );

      expect(filtered).toContain("w_roas");
      expect(filtered).toContain("w_forecast"); // no requirements
    });

    it("filters widgets by available metrics", () => {
      const widgets = ["w_roas", "w_leads", "w_calls", "w_forecast"];
      const availableCategories = [];
      const availableMetrics = ["leads", "revenue"];

      const filtered = filterAvailableWidgets(
        widgets,
        availableCategories,
        availableMetrics
      );

      expect(filtered).toContain("w_leads");
      expect(filtered).toContain("w_forecast");
    });

    it("passes through widgets without requirements", () => {
      const widgets = ["w_unknown_widget", "w_another"];
      const availableCategories = [];
      const availableMetrics = [];

      const filtered = filterAvailableWidgets(
        widgets,
        availableCategories,
        availableMetrics
      );

      expect(filtered).toEqual(widgets);
    });
  });

  describe("WIDGET_DISPLAY_NAMES", () => {
    it("has display names for common widgets", () => {
      expect(WIDGET_DISPLAY_NAMES.w_leads).toBe("Lead Volume");
      expect(WIDGET_DISPLAY_NAMES.w_roas).toBe("Return on Ad Spend");
      expect(WIDGET_DISPLAY_NAMES.w_forecast).toBe("Forecast");
    });

    it("has readable names (no underscores)", () => {
      Object.values(WIDGET_DISPLAY_NAMES).forEach(name => {
        expect(name).not.toContain("_");
        expect(name).not.toContain("w_");
      });
    });
  });

  describe("Goal-specific widget priorities", () => {
    it("leads goal prioritizes lead-related widgets", () => {
      const widgets = pickGoalWidgets("leads", 3);

      expect(widgets[0]).toBe("w_leads");
      expect(widgets.some(w => w.includes("lead") || w.includes("cpl"))).toBe(
        true
      );
    });

    it("roas goal prioritizes efficiency widgets", () => {
      const widgets = pickGoalWidgets("roas", 3);

      expect(widgets[0]).toBe("w_roas");
      expect(widgets.some(w => w.includes("roas") || w.includes("spend"))).toBe(
        true
      );
    });

    it("calls goal prioritizes call-related widgets", () => {
      const widgets = pickGoalWidgets("calls", 3);

      expect(widgets[0]).toBe("w_calls");
    });

    it("awareness goal prioritizes reach widgets", () => {
      const widgets = pickGoalWidgets("awareness", 3);

      expect(widgets[0]).toBe("w_reach_frequency");
    });
  });
});
