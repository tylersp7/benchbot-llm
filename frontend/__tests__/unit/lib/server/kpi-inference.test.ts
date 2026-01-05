import { inferKPIs } from "@/lib/server/kpi-inference";

describe("kpi inference service", () => {
  it("collects KPIs based on goals and industries", () => {
    const recommendation = inferKPIs({
      goals: ["revenue", "lower ad cost"],
      industry: "Ecommerce",
    });

    expect(recommendation.kpis).toEqual(
      expect.arrayContaining(["revenue", "roas", "cpc", "cpm", "aov"])
    );
  });

  it("adds data source hints and keeps output small", () => {
    const recommendation = inferKPIs({
      goals: ["leads"],
      dataSources: ["hubspot", "mailchimp", "quickbooks"],
    });

    expect(recommendation.kpis.length).toBeLessThanOrEqual(8);
    expect(recommendation.widgetHints).toEqual(
      expect.arrayContaining(["Show pipeline and lead flow"])
    );
  });
});
