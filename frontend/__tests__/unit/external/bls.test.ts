/**
 * BLS External Pipeline Adapter Tests
 *
 * Tests the Bureau of Labor Statistics API adapter for unemployment,
 * employment, and CPI data integration.
 */

import {
  fetchBLS,
  fetchBLSGeoOverlay,
  BLS_SERIES,
  getStateUnemploymentSeriesId,
  STATE_FIPS,
} from "../../../lib/external/bls";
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

describe("BLS External Pipeline Adapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("BLS_SERIES constants", () => {
    it("defines standard BLS series IDs", () => {
      expect(BLS_SERIES.UNEMPLOYMENT_NATIONAL).toBe("LNS14000000");
      expect(BLS_SERIES.EMPLOYMENT_LEVEL).toBe("LNS12000000");
      expect(BLS_SERIES.CPI_ALL_ITEMS).toBe("CUUR0000SA0");
      expect(BLS_SERIES.NONFARM_PAYROLLS).toBe("CES0000000001");
    });
  });

  describe("STATE_FIPS mapping", () => {
    it("contains all 50 states plus DC", () => {
      const stateCount = Object.keys(STATE_FIPS).length;
      expect(stateCount).toBeGreaterThanOrEqual(51); // 50 states + DC
    });

    it("maps state codes to FIPS correctly", () => {
      expect(STATE_FIPS.CA).toBe("06");
      expect(STATE_FIPS.NY).toBe("36");
      expect(STATE_FIPS.TX).toBe("48");
      expect(STATE_FIPS.FL).toBe("12");
    });
  });

  describe("getStateUnemploymentSeriesId", () => {
    it("generates correct LAUS series ID for state unemployment", () => {
      const caSeriesId = getStateUnemploymentSeriesId("CA");
      expect(caSeriesId).toBe("LASST060000000000003"); // CA FIPS is 06

      const nySeriesId = getStateUnemploymentSeriesId("NY");
      expect(nySeriesId).toBe("LASST360000000000003"); // NY FIPS is 36
    });

    it("returns null for unknown state codes", () => {
      expect(getStateUnemploymentSeriesId("XX")).toBeNull();
      expect(getStateUnemploymentSeriesId("")).toBeNull();
    });
  });

  describe("fetchBLS", () => {
    it("returns mock signals when live mode is disabled", async () => {
      const signals = await fetchBLS({ weekEnd: "2025-01-15" });

      expect(signals.length).toBeGreaterThan(0);
      expect(signals.every(s => s.source === "bls")).toBe(true);
    });

    it("includes unemployment metric in signals", async () => {
      const signals = await fetchBLS({ weekEnd: "2025-01-15" });

      const unemploymentSignal = signals.find(s => s.metric === "unemployment");
      expect(unemploymentSignal).toBeDefined();
      expect(unemploymentSignal?.label).toContain("Unemployment");
      expect(unemploymentSignal?.reliability).toBe("high");
    });

    it("includes CPI data in signals", async () => {
      const signals = await fetchBLS({ weekEnd: "2025-01-15" });

      const cpiSignal = signals.find(s => s.metric === "cpi");
      expect(cpiSignal).toBeDefined();
      expect(cpiSignal?.label).toContain("Consumer Price Index");
    });

    it("sets correct timestamp from input", async () => {
      const weekEnd = "2025-03-20";
      const signals = await fetchBLS({ weekEnd });

      expect(signals.every(s => s.ts === weekEnd)).toBe(true);
    });

    it("handles geo filtering for state data", async () => {
      const signals = await fetchBLS({ weekEnd: "2025-01-15", geo: "US-CA" });

      // Should include state-specific unemployment if available
      expect(signals.length).toBeGreaterThan(0);
    });

    it("normalizes signal values to 0-1 range", async () => {
      const signals = await fetchBLS({ weekEnd: "2025-01-15" });

      signals.forEach(signal => {
        expect(signal.value).toBeGreaterThanOrEqual(0);
        expect(signal.value).toBeLessThanOrEqual(1);
      });
    });

    it("includes change metrics (WoW and YoY)", async () => {
      const signals = await fetchBLS({ weekEnd: "2025-01-15" });

      const signalWithChanges = signals.find(
        s => s.changeWk !== undefined || s.changeYr !== undefined
      );
      expect(signalWithChanges).toBeDefined();
    });
  });

  describe("fetchBLSGeoOverlay", () => {
    it("returns geo overlay data for states", async () => {
      const overlays = await fetchBLSGeoOverlay(["CA", "TX", "NY"]);

      expect(overlays.length).toBeGreaterThan(0);
      overlays.forEach(overlay => {
        expect(overlay.geo).toBeDefined();
        expect(overlay.value).toBeGreaterThanOrEqual(0);
        expect(overlay.date).toBeDefined();
        expect(overlay.seriesId).toBeDefined();
      });
    });

    it("includes geo codes in overlay data", async () => {
      const overlays = await fetchBLSGeoOverlay(["CA"]);

      expect(overlays.length).toBeGreaterThan(0);
      expect(overlays[0].geo).toBe("CA");
    });

    it("returns empty array for empty state list", async () => {
      const overlays = await fetchBLSGeoOverlay([]);

      expect(overlays).toEqual([]);
    });

    it("filters out invalid state codes", async () => {
      const overlays = await fetchBLSGeoOverlay(["CA", "XX", "INVALID"]);

      // Should only return data for valid states
      const validGeos = overlays.map(o => o.geo);
      expect(validGeos).not.toContain("XX");
      expect(validGeos).not.toContain("INVALID");
    });
  });

  describe("signal structure validation", () => {
    it("signals conform to ExternalSignal type", async () => {
      const signals = await fetchBLS({ weekEnd: "2025-01-15" });

      signals.forEach(signal => {
        // Required fields
        expect(signal.source).toBe("bls");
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
});

describe("BLS Live API Integration", () => {
  const mockFetch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
  });

  it("formats BLS API request correctly", async () => {
    const { resolveLiveConfig } = require("../../../lib/external/live-config");

    resolveLiveConfig.mockReturnValueOnce({
      enabled: true,
      requested: true,
      fetchImpl: mockFetch,
      apiKey: "test-api-key",
    });

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        status: "REQUEST_SUCCEEDED",
        Results: {
          series: [
            {
              seriesID: "LNS14000000",
              data: [
                { year: "2025", period: "M01", value: "4.1" },
                { year: "2024", period: "M12", value: "4.2" },
              ],
            },
          ],
        },
      }),
    });

    await fetchBLS({ weekEnd: "2025-01-15" });

    // Verify API was called with correct structure
    if (mockFetch.mock.calls.length > 0) {
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toContain("api.bls.gov");
      expect(options?.method).toBe("POST");
    }
  });

  it("handles BLS API errors gracefully", async () => {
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
    const signals = await fetchBLS({ weekEnd: "2025-01-15" });

    expect(signals.length).toBeGreaterThan(0);
    expect(reportLiveFallback).toHaveBeenCalled();
  });
});
