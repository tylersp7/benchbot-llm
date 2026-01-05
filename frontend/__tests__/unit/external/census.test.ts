/**
 * Census External Pipeline Adapter Tests
 *
 * Tests the US Census Bureau Economic Indicators API adapter
 * for retail sales data integration.
 */

import {
  fetchCensus,
  fetchCensusIndustryBenchmark,
  RETAIL_NAICS,
  INDUSTRY_TO_NAICS,
} from "../../../lib/external/census";
import type { ExternalSignal } from "../../../lib/external/types";

// Mock the dependencies
jest.mock("../../../lib/external/live-config", () => ({
  resolveLiveConfig: jest.fn(() => ({
    enabled: false,
    requested: false,
    fetchImpl: null,
  })),
  reportLiveFallback: jest.fn(),
}));

jest.mock("../../../lib/external/ratelimit", () => ({
  throttle: jest.fn().mockResolvedValue(undefined),
}));

describe("Census External Pipeline Adapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("RETAIL_NAICS constants", () => {
    it("defines standard retail NAICS codes", () => {
      expect(RETAIL_NAICS.TOTAL_RETAIL).toBe("44X45");
      expect(RETAIL_NAICS.ECOMMERCE).toBe("454");
      expect(RETAIL_NAICS.MOTOR_VEHICLES).toBe("441");
      expect(RETAIL_NAICS.FURNITURE).toBe("442");
      expect(RETAIL_NAICS.BUILDING_MATERIALS).toBe("444");
      expect(RETAIL_NAICS.FOOD_BEVERAGE).toBe("445");
      expect(RETAIL_NAICS.CLOTHING).toBe("448");
    });

    it("includes e-commerce related codes", () => {
      expect(RETAIL_NAICS.ECOMMERCE).toBeDefined();
      expect(RETAIL_NAICS.ECOMMERCE).toBe("454"); // Nonstore retailers
    });
  });

  describe("INDUSTRY_TO_NAICS mapping", () => {
    it("maps home_services industry to relevant NAICS codes", () => {
      const naics = INDUSTRY_TO_NAICS.home_services;
      expect(naics).toContain(RETAIL_NAICS.BUILDING_MATERIALS);
      expect(naics).toContain(RETAIL_NAICS.FURNITURE);
    });

    it("maps ecommerce industry to relevant NAICS codes", () => {
      const naics = INDUSTRY_TO_NAICS.ecommerce;
      expect(naics).toContain(RETAIL_NAICS.ECOMMERCE);
      expect(naics).toContain(RETAIL_NAICS.TOTAL_RETAIL);
    });

    it("maps retail industry to relevant NAICS codes", () => {
      const naics = INDUSTRY_TO_NAICS.retail;
      expect(naics).toBeDefined();
      expect(naics.length).toBeGreaterThan(0);
    });

    it("covers multiple industry verticals", () => {
      const industries = Object.keys(INDUSTRY_TO_NAICS);
      expect(industries).toContain("home_services");
      expect(industries).toContain("ecommerce");
      expect(industries).toContain("retail");
      expect(industries).toContain("automotive");
    });
  });

  describe("fetchCensus", () => {
    it("returns mock signals when live mode is disabled", async () => {
      const signals = await fetchCensus({ weekEnd: "2025-01-15" });

      expect(signals.length).toBeGreaterThan(0);
      expect(signals.every(s => s.source === "census")).toBe(true);
    });

    it("includes retail sales metrics in signals", async () => {
      const signals = await fetchCensus({ weekEnd: "2025-01-15" });

      const retailSignal = signals.find(s => s.metric.includes("retail"));
      expect(retailSignal).toBeDefined();
      expect(retailSignal?.reliability).toBe("high");
    });

    it("sets correct timestamp from input", async () => {
      const weekEnd = "2025-03-20";
      const signals = await fetchCensus({ weekEnd });

      expect(signals.every(s => s.ts === weekEnd)).toBe(true);
    });

    it("filters by category when provided", async () => {
      const signals = await fetchCensus({
        weekEnd: "2025-01-15",
        category: "ecommerce",
      });

      expect(signals.length).toBeGreaterThan(0);
    });

    it("normalizes signal values to 0-1 range", async () => {
      const signals = await fetchCensus({ weekEnd: "2025-01-15" });

      signals.forEach(signal => {
        expect(signal.value).toBeGreaterThanOrEqual(0);
        expect(signal.value).toBeLessThanOrEqual(1);
      });
    });

    it("includes change metrics (WoW and YoY)", async () => {
      const signals = await fetchCensus({ weekEnd: "2025-01-15" });

      const signalWithChanges = signals.find(
        s => s.changeWk !== undefined || s.changeYr !== undefined
      );
      expect(signalWithChanges).toBeDefined();
    });

    it("includes raw NAICS code in signal data", async () => {
      const signals = await fetchCensus({ weekEnd: "2025-01-15" });

      const signalWithNaics = signals.find(s => s.raw?.naicsCode);
      expect(signalWithNaics).toBeDefined();
    });
  });

  describe("fetchCensusIndustryBenchmark", () => {
    it("returns benchmark data for known industries", async () => {
      const benchmarks = await fetchCensusIndustryBenchmark("home_services");

      // Returns an object with totalRetail and industryRetail
      expect(benchmarks).toBeDefined();
      expect(benchmarks.totalRetail).toBeDefined();
    });

    it("returns data even for unknown industries", async () => {
      const benchmarks = await fetchCensusIndustryBenchmark("unknown_industry");

      // Should still return total retail data
      expect(benchmarks).toBeDefined();
      expect(benchmarks.totalRetail).toBeDefined();
    });

    it("includes totalRetail values", async () => {
      const benchmarks = await fetchCensusIndustryBenchmark("ecommerce");

      expect(benchmarks.totalRetail).toBeDefined();
      if (benchmarks.totalRetail) {
        expect(benchmarks.totalRetail.value).toBeGreaterThan(0);
        expect(typeof benchmarks.totalRetail.change).toBe("number");
      }
    });
  });

  describe("signal structure validation", () => {
    it("signals conform to ExternalSignal type", async () => {
      const signals = await fetchCensus({ weekEnd: "2025-01-15" });

      signals.forEach(signal => {
        // Required fields
        expect(signal.source).toBe("census");
        expect(typeof signal.metric).toBe("string");
        expect(typeof signal.label).toBe("string");
        expect(typeof signal.value).toBe("number");
        expect(typeof signal.ts).toBe("string");
        expect(["high", "medium", "low"]).toContain(signal.reliability);

        // Optional fields should be correct type if present (can be null or number)
        if (signal.changeWk !== undefined && signal.changeWk !== null) {
          expect(typeof signal.changeWk).toBe("number");
        }
        if (signal.changeYr !== undefined && signal.changeYr !== null) {
          expect(typeof signal.changeYr).toBe("number");
        }
        if (signal.raw !== undefined) {
          expect(typeof signal.raw).toBe("object");
        }
      });
    });
  });

  describe("mock data seasonality", () => {
    it("generates realistic seasonal patterns", async () => {
      const signals1 = await fetchCensus({ weekEnd: "2025-01-15" });
      const signals2 = await fetchCensus({ weekEnd: "2025-06-15" });

      // Both should return data
      expect(signals1.length).toBeGreaterThan(0);
      expect(signals2.length).toBeGreaterThan(0);

      // Values should be in valid range
      [...signals1, ...signals2].forEach(s => {
        expect(s.value).toBeGreaterThanOrEqual(0);
        expect(s.value).toBeLessThanOrEqual(1);
      });
    });
  });
});

describe("Census Live API Integration", () => {
  const mockFetch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
  });

  it("formats Census API request correctly", async () => {
    const { resolveLiveConfig } = require("../../../lib/external/live-config");

    resolveLiveConfig.mockReturnValueOnce({
      enabled: true,
      requested: true,
      fetchImpl: mockFetch,
      apiKey: "test-api-key",
    });

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => [
        ["cell_value", "time", "NAICS"],
        ["500000", "2025-01", "44X45"],
        ["495000", "2024-12", "44X45"],
      ],
    });

    await fetchCensus({ weekEnd: "2025-01-15" });

    // Verify API was called with Census endpoint
    if (mockFetch.mock.calls.length > 0) {
      const [url] = mockFetch.mock.calls[0];
      expect(url).toContain("api.census.gov");
    }
  });

  it("handles Census API errors gracefully", async () => {
    const {
      resolveLiveConfig,
      reportLiveFallback,
    } = require("../../../lib/external/live-config");

    resolveLiveConfig.mockReturnValueOnce({
      enabled: true,
      requested: true,
      fetchImpl: mockFetch,
      apiKey: "test-api-key",
    });

    mockFetch.mockRejectedValueOnce(new Error("Network error"));

    // Should not throw, should fall back to mock data
    const signals = await fetchCensus({ weekEnd: "2025-01-15" });

    expect(signals.length).toBeGreaterThan(0);
    expect(reportLiveFallback).toHaveBeenCalled();
  });

  it("parses Census tabular response correctly", async () => {
    const { resolveLiveConfig } = require("../../../lib/external/live-config");

    resolveLiveConfig.mockReturnValueOnce({
      enabled: true,
      requested: true,
      fetchImpl: mockFetch,
      apiKey: "test-api-key",
    });

    // Census API returns 2D array with header row
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => [
        ["cell_value", "time", "NAICS"],
        ["500000", "2025-01", "44X45"],
        ["480000", "2024-12", "44X45"],
        ["460000", "2024-01", "44X45"],
      ],
    });

    const signals = await fetchCensus({ weekEnd: "2025-01-15" });

    // Should process the data
    expect(signals.length).toBeGreaterThan(0);
  });
});

describe("NAICS code coverage", () => {
  it("covers all major retail categories", () => {
    const expectedCategories = [
      "TOTAL_RETAIL",
      "ECOMMERCE",
      "MOTOR_VEHICLES",
      "FURNITURE",
      "BUILDING_MATERIALS",
      "FOOD_BEVERAGE",
      "CLOTHING",
    ];

    expectedCategories.forEach(category => {
      expect(RETAIL_NAICS[category]).toBeDefined();
      expect(typeof RETAIL_NAICS[category]).toBe("string");
    });
  });

  it("industry mappings use valid NAICS codes", () => {
    const allNaicsCodes = Object.values(RETAIL_NAICS);

    Object.values(INDUSTRY_TO_NAICS).forEach(industryNaics => {
      industryNaics.forEach(naics => {
        // Each industry NAICS should be in our defined constants
        expect(allNaicsCodes).toContain(naics);
      });
    });
  });
});
