/**
 * Tests for metric mapping registry
 */

import {
  METRIC_MAPPINGS,
  getProviderMapping,
  extractField,
  extractNumeric,
  extractDate,
  extractGeoCode,
  extractDevice,
} from "@/lib/server/metric-mappings";

describe("metric-mappings", () => {
  describe("METRIC_MAPPINGS registry", () => {
    it("should contain mappings for major providers", () => {
      const providers = METRIC_MAPPINGS.map(m => m.provider);
      expect(providers).toContain("google_ads");
      expect(providers).toContain("ga4");
      expect(providers).toContain("meta_ads");
      expect(providers).toContain("linkedin_ads");
      expect(providers).toContain("tiktok_ads");
      expect(providers).toContain("shopify");
      expect(providers).toContain("hubspot");
      expect(providers).toContain("_default");
    });

    it("should have all required field candidates", () => {
      for (const mapping of METRIC_MAPPINGS) {
        expect(mapping.fields.date).toBeDefined();
        expect(Array.isArray(mapping.fields.date)).toBe(true);
        expect(mapping.fields.spend).toBeDefined();
        expect(mapping.fields.impressions).toBeDefined();
        expect(mapping.fields.clicks).toBeDefined();
      }
    });
  });

  describe("getProviderMapping", () => {
    it("should return correct mapping for known provider", () => {
      const mapping = getProviderMapping("google_ads");
      expect(mapping.provider).toBe("google_ads");
      expect(mapping.fields.spend).toContain("cost_micros");
      expect(mapping.transforms?.spendDivisor).toBe(1_000_000);
    });

    it("should return default mapping for unknown provider", () => {
      const mapping = getProviderMapping("unknown_provider");
      expect(mapping.provider).toBe("_default");
    });
  });

  describe("extractField", () => {
    it("should extract simple field", () => {
      const row = { name: "test", value: 123 };
      expect(extractField(row, ["name"])).toBe("test");
      expect(extractField(row, ["value"])).toBe(123);
    });

    it("should try multiple candidates in order", () => {
      const row = { fallback: "found" };
      expect(extractField(row, ["first", "second", "fallback"])).toBe("found");
    });

    it("should handle nested paths", () => {
      const row = { segments: { date: "2025-01-01" } };
      expect(extractField(row, ["segments.date"])).toBe("2025-01-01");
    });

    it("should return null for missing fields", () => {
      const row = { other: "value" };
      expect(extractField(row, ["missing"])).toBeNull();
    });

    it("should apply transform function", () => {
      const row = { value: "123" };
      const result = extractField(
        row,
        ["value"],
        v => parseInt(String(v), 10) * 2
      );
      expect(result).toBe(246);
    });
  });

  describe("extractNumeric", () => {
    it("should extract and parse numeric values", () => {
      const row = { cost: 1000, clicks: "500" };
      expect(extractNumeric(row, ["cost"])).toBe(1000);
      expect(extractNumeric(row, ["clicks"])).toBe(500);
    });

    it("should apply divisor", () => {
      const row = { cost_micros: 5000000 };
      expect(extractNumeric(row, ["cost_micros"], 1_000_000)).toBe(5);
    });

    it("should return null for non-numeric values", () => {
      const row = { text: "hello" };
      expect(extractNumeric(row, ["text"])).toBeNull();
    });

    it("should return null for missing fields", () => {
      const row = {};
      expect(extractNumeric(row, ["missing"])).toBeNull();
    });
  });

  describe("extractDate", () => {
    it("should extract ISO date strings", () => {
      const row = { date: "2025-01-15" };
      expect(extractDate(row, ["date"])).toBe("2025-01-15");
    });

    it("should parse and normalize non-ISO dates", () => {
      const row = { date: "January 15, 2025" };
      expect(extractDate(row, ["date"])).toBe("2025-01-15");
    });

    it("should handle Date objects", () => {
      const row = { date: new Date("2025-01-15") };
      expect(extractDate(row, ["date"])).toBe("2025-01-15");
    });

    it("should return null for invalid dates", () => {
      const row = { date: "not a date" };
      expect(extractDate(row, ["date"])).toBeNull();
    });
  });

  describe("extractGeoCode", () => {
    it("should extract and normalize country codes", () => {
      const row = { country: "us" };
      expect(extractGeoCode(row, ["country"])).toBe("US");
    });

    it("should handle state/region codes", () => {
      const row = { region: "US-CA" };
      expect(extractGeoCode(row, ["region"])).toBe("US-CA");
    });

    it("should handle US ZIP codes", () => {
      const row = { zip: "90210" };
      expect(extractGeoCode(row, ["zip"])).toBe("90210");
    });

    it("should return null for missing geo", () => {
      const row = {};
      expect(extractGeoCode(row, ["country", "region"])).toBeNull();
    });
  });

  describe("extractDevice", () => {
    it("should normalize mobile devices", () => {
      expect(extractDevice({ device: "MOBILE" }, ["device"])).toBe("mobile");
      expect(extractDevice({ device: "phone" }, ["device"])).toBe("mobile");
    });

    it("should normalize tablet devices", () => {
      expect(extractDevice({ device: "TABLET" }, ["device"])).toBe("tablet");
      expect(extractDevice({ device: "iPad" }, ["device"])).toBe("tablet");
    });

    it("should normalize desktop devices", () => {
      expect(extractDevice({ device: "DESKTOP" }, ["device"])).toBe("desktop");
      expect(extractDevice({ device: "computer" }, ["device"])).toBe("desktop");
    });

    it("should normalize connected TV", () => {
      expect(extractDevice({ device: "connected_tv" }, ["device"])).toBe(
        "connected_tv"
      );
      expect(extractDevice({ device: "TV" }, ["device"])).toBe("connected_tv");
    });

    it("should return null for missing device", () => {
      expect(extractDevice({}, ["device"])).toBeNull();
    });
  });
});
