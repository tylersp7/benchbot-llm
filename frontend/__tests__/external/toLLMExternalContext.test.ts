// tests/external/toLLMExternalContext.test.ts
import { toLLMExternalContext } from "../../lib/external/toLLMExternalContext";
import type { ExternalSignal } from "../../lib/external/types";

const sig = (partial: Partial<ExternalSignal>): ExternalSignal => ({
  source: "gtrends",
  metric: "category_interest" as any,
  label: "x",
  value: 0.5,
  ts: "2025-10-12",
  reliability: "medium",
  ...partial,
});

describe("toLLMExternalContext", () => {
  it("maps known metrics and keeps values normalized", () => {
    const pack = {
      weekEnd: "2025-10-12",
      geo: "US",
      category: "construction crm",
      brandTerms: ["acme"],
      categoryTerms: ["construction crm"],
      annotations: ["Demand rising", "Competitive pressure is high."],
      signals: [
        sig({
          source: "semrush",
          metric: "demand_index",
          value: 0.72,
          changeWk: 0.14,
          changeYr: 0.21,
        }),
        sig({
          source: "gtrends",
          metric: "category_interest",
          value: 0.69,
          changeWk: 0.12,
          changeYr: 0.18,
        }),
        sig({
          source: "gtrends",
          metric: "brand_interest",
          value: 0.31,
          changeWk: -0.04,
          changeYr: 0.05,
        }),
        sig({ source: "semrush", metric: "competitiveness", value: 0.77 }),
        sig({
          source: "similarweb",
          metric: "traffic_share",
          value: 0.64,
          changeWk: 0.05,
          changeYr: 0.11,
        }),
        sig({
          source: "calendar",
          metric: "seasonality",
          value: 1.0,
          label: "Pre-holiday",
        }),
        // extra unknown metric should be ignored by exporter:
        sig({ source: "moz", metric: "visibility" as any, value: 0.55 }),
      ],
    };

    const out = toLLMExternalContext(pack as any);

    expect(out.weekEnd).toBe("2025-10-12");
    expect(out.geo).toBe("US");
    expect(out.category).toBe("construction crm");
    // Ensure shape and normalization
    expect(out.external.demand_index).toEqual({
      value: 0.72,
      changeWk: 0.14,
      changeYr: 0.21,
      source: "semrush",
    });
    expect(out.external.category_interest?.value).toBeCloseTo(0.69);
    expect(out.external.brand_interest?.changeWk).toBeCloseTo(-0.04);
    expect(out.external.competitiveness?.value).toBeCloseTo(0.77);
    expect(out.external.traffic_share?.changeYr).toBeCloseTo(0.11);
    expect(out.external.seasonality?.value).toBe(1.0);

    // Unknown metrics do not appear
    // @ts-expect-error visibility is not exported
    expect(out.external.visibility).toBeUndefined();

    // Notes capped
    expect(out.notes).toEqual([
      "Demand rising",
      "Competitive pressure is high.",
    ]);
  });

  it("outputs nulls when metrics are missing", () => {
    const pack = {
      weekEnd: "2025-10-12",
      geo: undefined,
      category: undefined,
      brandTerms: [],
      categoryTerms: [],
      annotations: [],
      signals: [], // no signals
    };

    const out = toLLMExternalContext(pack as any);

    expect(out.geo).toBeNull();
    expect(out.category).toBeNull();
    expect(out.external).toEqual({
      demand_index: null,
      category_interest: null,
      brand_interest: null,
      competitiveness: null,
      traffic_share: null,
      seasonality: null,
    });
    expect(out.notes).toEqual([]);
  });
});
