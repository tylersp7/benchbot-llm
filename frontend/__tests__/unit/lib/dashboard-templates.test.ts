import {
  selectDashboardTemplate,
  generateWidgetsForDashboard,
  getDefaultKpis,
  DASHBOARD_TEMPLATES,
  DEFAULT_TEMPLATE,
} from "@/lib/server/dashboard-templates";

describe("dashboard-templates", () => {
  describe("selectDashboardTemplate", () => {
    it("selects local_services template for home_services industry", () => {
      const template = selectDashboardTemplate("home_services");
      expect(template.id).toBe("local_services");
    });

    it("selects ecommerce template for ecommerce industry", () => {
      const template = selectDashboardTemplate("ecommerce");
      expect(template.id).toBe("ecommerce");
    });

    it("selects professional_services template for b2b_saas industry", () => {
      const template = selectDashboardTemplate("b2b_saas");
      expect(template.id).toBe("professional_services");
    });

    it("selects awareness template for nonprofit industry", () => {
      const template = selectDashboardTemplate("nonprofit");
      expect(template.id).toBe("awareness");
    });

    it("prioritizes goal match over industry match", () => {
      // 'sales' goal should match ecommerce template even if no industry specified
      const template = selectDashboardTemplate(undefined, "sales");
      expect(template.id).toBe("ecommerce");
    });

    it("falls back to default template for unknown industry", () => {
      const template = selectDashboardTemplate("unknown_industry");
      expect(template.id).toBe("default");
    });

    it("falls back to default template when no industry or goal", () => {
      const template = selectDashboardTemplate();
      expect(template.id).toBe("default");
    });

    it("matches leads goal to local_services template", () => {
      const template = selectDashboardTemplate(undefined, "leads");
      expect(template.id).toBe("local_services");
    });

    it("matches awareness goal to awareness template", () => {
      const template = selectDashboardTemplate(undefined, "awareness");
      expect(template.id).toBe("awareness");
    });
  });

  describe("generateWidgetsForDashboard", () => {
    it("generates widgets from template", () => {
      const template = DASHBOARD_TEMPLATES.find(
        t => t.id === "local_services"
      )!;
      const widgets = generateWidgetsForDashboard(template, []);

      expect(widgets.length).toBeGreaterThan(0);
      expect(widgets.every(w => w.id && w.position)).toBe(true);
    });

    it("assigns sequential positions to widgets", () => {
      const template = DASHBOARD_TEMPLATES.find(t => t.id === "ecommerce")!;
      const widgets = generateWidgetsForDashboard(template, []);

      const positions = widgets.map(w => w.position);
      for (let i = 1; i < positions.length; i++) {
        expect(positions[i]).toBe(positions[i - 1] + 1);
      }
    });

    it("adds traffic_trend widget when ga4 is connected", () => {
      const template = DEFAULT_TEMPLATE;
      const widgets = generateWidgetsForDashboard(template, ["ga4"]);

      const hasTrafficTrend = widgets.some(w => w.id === "traffic_trend");
      expect(hasTrafficTrend).toBe(true);
    });

    it("adds traffic_trend widget when gsc is connected", () => {
      const template = DEFAULT_TEMPLATE;
      const widgets = generateWidgetsForDashboard(template, ["gsc"]);

      const hasTrafficTrend = widgets.some(w => w.id === "traffic_trend");
      expect(hasTrafficTrend).toBe(true);
    });

    it("does not duplicate traffic_trend if already in template", () => {
      const template = DASHBOARD_TEMPLATES.find(
        t => t.id === "professional_services"
      )!;
      const widgets = generateWidgetsForDashboard(template, ["ga4"]);

      const trafficTrendCount = widgets.filter(
        w => w.id === "traffic_trend"
      ).length;
      expect(trafficTrendCount).toBe(1);
    });

    it("adds geo_performance widget for higher budgets with geo option", () => {
      const template = DEFAULT_TEMPLATE;
      const widgets = generateWidgetsForDashboard(template, [], {
        includeGeoMap: true,
        budgetRange: "10k_plus",
      });

      const hasGeoWidget = widgets.some(w => w.id === "geo_performance");
      expect(hasGeoWidget).toBe(true);
    });

    it("does not add geo_performance for low budgets", () => {
      const template = DEFAULT_TEMPLATE;
      const widgets = generateWidgetsForDashboard(template, [], {
        includeGeoMap: true,
        budgetRange: "under_500",
      });

      const hasGeoWidget = widgets.some(w => w.id === "geo_performance");
      expect(hasGeoWidget).toBe(false);
    });

    it("preserves widget config from template", () => {
      const template = DASHBOARD_TEMPLATES.find(t => t.id === "ecommerce")!;
      const widgets = generateWidgetsForDashboard(template, []);

      const revenueKpi = widgets.find(w => w.id === "revenue_kpi");
      expect(revenueKpi?.config).toBeDefined();
      expect(revenueKpi?.config?.showDelta).toBe(true);
    });
  });

  describe("getDefaultKpis", () => {
    it("returns template default KPIs", () => {
      const template = DASHBOARD_TEMPLATES.find(t => t.id === "ecommerce")!;
      const kpis = getDefaultKpis(template, []);

      expect(kpis).toContain("Revenue");
      expect(kpis).toContain("ROAS");
    });

    it("adds Orders and AOV when shopify is connected", () => {
      const template = DEFAULT_TEMPLATE;
      const kpis = getDefaultKpis(template, ["shopify"]);

      expect(kpis).toContain("Orders");
      expect(kpis).toContain("AOV");
    });

    it("adds Sessions when ga4 is connected", () => {
      const template = DEFAULT_TEMPLATE;
      const kpis = getDefaultKpis(template, ["ga4"]);

      expect(kpis).toContain("Sessions");
    });

    it("adds Sessions when gsc is connected", () => {
      const template = DEFAULT_TEMPLATE;
      const kpis = getDefaultKpis(template, ["gsc"]);

      expect(kpis).toContain("Sessions");
    });

    it("limits KPIs to 6 for simplified view", () => {
      const template = DASHBOARD_TEMPLATES.find(
        t => t.id === "professional_services"
      )!;
      // Connect multiple sources that would add extra KPIs
      const kpis = getDefaultKpis(template, ["shopify", "ga4", "gsc"]);

      expect(kpis.length).toBeLessThanOrEqual(6);
    });

    it("deduplicates KPIs", () => {
      const template = DASHBOARD_TEMPLATES.find(
        t => t.id === "professional_services"
      )!;
      // Template already has Sessions, connecting ga4 shouldn't duplicate it
      const kpis = getDefaultKpis(template, ["ga4"]);

      const sessionsCount = kpis.filter(k => k === "Sessions").length;
      expect(sessionsCount).toBeLessThanOrEqual(1);
    });
  });

  describe("template structure", () => {
    it("all templates have required fields", () => {
      for (const template of DASHBOARD_TEMPLATES) {
        expect(template.id).toBeDefined();
        expect(template.name).toBeDefined();
        expect(template.description).toBeDefined();
        expect(Array.isArray(template.industries)).toBe(true);
        expect(Array.isArray(template.goals)).toBe(true);
        expect(Array.isArray(template.widgets)).toBe(true);
        expect(Array.isArray(template.defaultKpis)).toBe(true);
      }
    });

    it("all template widgets have required fields", () => {
      for (const template of DASHBOARD_TEMPLATES) {
        for (const widget of template.widgets) {
          expect(widget.id).toBeDefined();
          expect(widget.type).toBeDefined();
          expect(widget.title).toBeDefined();
          expect(Array.isArray(widget.metrics)).toBe(true);
        }
      }
    });

    it("default template exists and is valid", () => {
      expect(DEFAULT_TEMPLATE.id).toBe("default");
      expect(DEFAULT_TEMPLATE.widgets.length).toBeGreaterThan(0);
      expect(DEFAULT_TEMPLATE.defaultKpis.length).toBeGreaterThan(0);
    });
  });
});
