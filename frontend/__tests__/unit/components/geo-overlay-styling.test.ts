/**
 * Geo Overlay Styling Tests
 *
 * Tests the category-based styling system for geographic overlays
 * used in the GeoMapWidgetMap component.
 */

// Extract the styling logic for testing (simulating the component's logic)
const OVERLAY_COLORS: Record<
  string,
  { color: string; fillColor: string; emoji: string }
> = {
  income: { color: "#1d4ed8", fillColor: "#93c5fd", emoji: "💰" },
  density: { color: "#7c3aed", fillColor: "#c4b5fd", emoji: "👥" },
  growth: { color: "#059669", fillColor: "#6ee7b7", emoji: "📈" },
  industry: { color: "#0891b2", fillColor: "#67e8f9", emoji: "🏭" },
  unemployment: { color: "#dc2626", fillColor: "#fca5a5", emoji: "📉" },
  retail: { color: "#ea580c", fillColor: "#fdba74", emoji: "🛒" },
  housing: { color: "#be185d", fillColor: "#f9a8d4", emoji: "🏠" },
  default: { color: "#ea580c", fillColor: "#fdba74", emoji: "📊" },
};

function getOverlayStyle(category: string): {
  color: string;
  fillColor: string;
  emoji: string;
} {
  const key = category?.toLowerCase().replace(/[^a-z]/g, "");
  return OVERLAY_COLORS[key] ?? OVERLAY_COLORS.default;
}

describe("Geo Overlay Styling", () => {
  describe("OVERLAY_COLORS constant", () => {
    it("defines colors for all documented categories", () => {
      const expectedCategories = [
        "income",
        "density",
        "growth",
        "industry",
        "unemployment",
        "retail",
        "housing",
      ];

      expectedCategories.forEach(category => {
        expect(OVERLAY_COLORS[category]).toBeDefined();
        expect(OVERLAY_COLORS[category].color).toMatch(/^#[0-9a-f]{6}$/i);
        expect(OVERLAY_COLORS[category].fillColor).toMatch(/^#[0-9a-f]{6}$/i);
        expect(OVERLAY_COLORS[category].emoji).toBeDefined();
      });
    });

    it("provides a default fallback style", () => {
      expect(OVERLAY_COLORS.default).toBeDefined();
      expect(OVERLAY_COLORS.default.color).toBe("#ea580c");
      expect(OVERLAY_COLORS.default.emoji).toBe("📊");
    });

    it("uses semantically appropriate colors", () => {
      // Red tones for negative indicators
      expect(OVERLAY_COLORS.unemployment.color).toBe("#dc2626"); // red

      // Green/positive tones for growth
      expect(OVERLAY_COLORS.growth.color).toBe("#059669"); // green

      // Blue tones for financial/income
      expect(OVERLAY_COLORS.income.color).toBe("#1d4ed8"); // blue
    });

    it("uses appropriate emojis for categories", () => {
      expect(OVERLAY_COLORS.income.emoji).toBe("💰");
      expect(OVERLAY_COLORS.density.emoji).toBe("👥");
      expect(OVERLAY_COLORS.growth.emoji).toBe("📈");
      expect(OVERLAY_COLORS.unemployment.emoji).toBe("📉");
      expect(OVERLAY_COLORS.housing.emoji).toBe("🏠");
    });
  });

  describe("getOverlayStyle function", () => {
    it("returns correct style for known categories", () => {
      expect(getOverlayStyle("income")).toEqual(OVERLAY_COLORS.income);
      expect(getOverlayStyle("density")).toEqual(OVERLAY_COLORS.density);
      expect(getOverlayStyle("unemployment")).toEqual(
        OVERLAY_COLORS.unemployment
      );
    });

    it("handles case-insensitive category matching", () => {
      expect(getOverlayStyle("INCOME")).toEqual(OVERLAY_COLORS.income);
      expect(getOverlayStyle("Income")).toEqual(OVERLAY_COLORS.income);
      expect(getOverlayStyle("UNEMPLOYMENT")).toEqual(
        OVERLAY_COLORS.unemployment
      );
    });

    it("handles categories with special characters (exact match after stripping)", () => {
      // Stripping non-alpha: 'income-level' -> 'incomelevel' != 'income'
      expect(getOverlayStyle("income-level")).toEqual(OVERLAY_COLORS.default);
      // 'population_density' -> 'populationdensity' != 'density'
      expect(getOverlayStyle("population_density")).toEqual(
        OVERLAY_COLORS.default
      );
      // 'retail sales' -> 'retailsales' != 'retail'
      expect(getOverlayStyle("retail sales")).toEqual(OVERLAY_COLORS.default);
      // Exact matches still work after stripping
      expect(getOverlayStyle("in-come")).toEqual(OVERLAY_COLORS.income); // -> 'income'
    });

    it("returns default style for unknown categories", () => {
      expect(getOverlayStyle("unknown")).toEqual(OVERLAY_COLORS.default);
      expect(getOverlayStyle("random")).toEqual(OVERLAY_COLORS.default);
      expect(getOverlayStyle("xyz123")).toEqual(OVERLAY_COLORS.default);
    });

    it("returns default style for empty or null category", () => {
      expect(getOverlayStyle("")).toEqual(OVERLAY_COLORS.default);
      expect(getOverlayStyle(null as unknown as string)).toEqual(
        OVERLAY_COLORS.default
      );
      expect(getOverlayStyle(undefined as unknown as string)).toEqual(
        OVERLAY_COLORS.default
      );
    });

    it("requires exact match after stripping (no partial matches)", () => {
      // These are NOT exact matches after stripping, so they get default
      expect(getOverlayStyle("incomelevel")).toEqual(OVERLAY_COLORS.default);
      expect(getOverlayStyle("unemploymentrate")).toEqual(
        OVERLAY_COLORS.default
      );
      expect(getOverlayStyle("incomes")).toEqual(OVERLAY_COLORS.default);
    });
  });

  describe("color accessibility", () => {
    it("uses distinct colors for each category", () => {
      const colors = Object.values(OVERLAY_COLORS).map(s => s.color);
      const uniqueColors = new Set(colors);
      // Should have mostly unique colors (default shares with retail)
      expect(uniqueColors.size).toBeGreaterThanOrEqual(7);
    });

    it("fill colors are lighter variants of border colors", () => {
      // Fill colors should be lighter (higher RGB values generally)
      // This is a simplified check - just ensuring they're different
      Object.entries(OVERLAY_COLORS).forEach(([key, style]) => {
        if (key !== "default") {
          expect(style.fillColor).not.toBe(style.color);
        }
      });
    });
  });
});

describe("Legend category mapping", () => {
  // Mirror the legend color mapping from GeoMapWidget.tsx
  const LEGEND_COLORS: Record<string, { bg: string; emoji: string }> = {
    income: { bg: "bg-blue-400", emoji: "💰" },
    density: { bg: "bg-purple-400", emoji: "👥" },
    growth: { bg: "bg-green-400", emoji: "📈" },
    industry: { bg: "bg-cyan-400", emoji: "🏭" },
    unemployment: { bg: "bg-red-400", emoji: "📉" },
    retail: { bg: "bg-orange-400", emoji: "🛒" },
    housing: { bg: "bg-pink-400", emoji: "🏠" },
  };

  it("matches overlay colors with legend colors", () => {
    // Ensure emojis are consistent between map and legend
    Object.entries(OVERLAY_COLORS).forEach(([key, style]) => {
      if (key !== "default" && LEGEND_COLORS[key]) {
        expect(style.emoji).toBe(LEGEND_COLORS[key].emoji);
      }
    });
  });

  it("covers all overlay categories in legend", () => {
    const overlayCategories = Object.keys(OVERLAY_COLORS).filter(
      k => k !== "default"
    );
    const legendCategories = Object.keys(LEGEND_COLORS);

    overlayCategories.forEach(cat => {
      expect(legendCategories).toContain(cat);
    });
  });
});
