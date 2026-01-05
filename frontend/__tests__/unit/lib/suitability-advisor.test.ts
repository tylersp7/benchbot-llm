import {
  isDataSufficient,
  hasMinimalData,
  getSuitabilityGuidance,
  isPlatformRecommendedForIndustry,
  getRecommendedPlatformsForIndustry,
  getPlatformsToAvoidForIndustry,
} from "@/lib/server/suitability-advisor";
import { withPgClient } from "@/lib/server/db";

// Mock the database client
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

const mockWithPgClient = withPgClient as jest.MockedFunction<
  typeof withPgClient
>;

describe("suitability-advisor", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("isDataSufficient", () => {
    it("should return true when data meets thresholds", () => {
      expect(isDataSufficient(30, 5)).toBe(true);
      expect(isDataSufficient(60, 10)).toBe(true);
    });

    it("should return false when data points are insufficient", () => {
      expect(isDataSufficient(29, 5)).toBe(false);
      expect(isDataSufficient(15, 10)).toBe(false);
    });

    it("should return false when conversion volume is insufficient", () => {
      expect(isDataSufficient(30, 4)).toBe(false);
      expect(isDataSufficient(60, 0)).toBe(false);
    });

    it("should return false when both are insufficient", () => {
      expect(isDataSufficient(10, 2)).toBe(false);
    });
  });

  describe("hasMinimalData", () => {
    it("should return true when data points meet minimal threshold", () => {
      expect(hasMinimalData(7)).toBe(true);
      expect(hasMinimalData(30)).toBe(true);
    });

    it("should return false when data points are below minimal threshold", () => {
      expect(hasMinimalData(6)).toBe(false);
      expect(hasMinimalData(0)).toBe(false);
    });
  });

  describe("getSuitabilityGuidance", () => {
    beforeEach(() => {
      // Mock benchmark lookup to return null (no benchmark)
      mockWithPgClient.mockImplementation(async callback => {
        const client = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return callback(client as any);
      });
    });

    it("should return low confidence for insufficient data", async () => {
      const guidance = await getSuitabilityGuidance({
        orgId: "org-1",
        platform: "google_ads",
        industry: "ecommerce",
        dataPoints: 5,
        conversionVolume: 0,
      });

      expect(guidance.confidence).toBe(0.3);
      expect(guidance.source).toBe("default");
      expect(guidance.guidance).toContain("insufficient data");
    });

    it("should return medium confidence for industry-only data", async () => {
      const guidance = await getSuitabilityGuidance({
        orgId: "org-1",
        platform: "google_ads",
        industry: "ecommerce",
        dataPoints: 20,
        conversionVolume: 3,
      });

      expect(guidance.confidence).toBe(0.45);
      expect(guidance.source).toBe("industry");
    });

    it("should return higher confidence for adequate data", async () => {
      const guidance = await getSuitabilityGuidance({
        orgId: "org-1",
        platform: "google_ads",
        industry: "ecommerce",
        dataPoints: 35,
        conversionVolume: 5, // Must be >= MIN_CONVERSION_VOLUME (5) for 'category' confidence
      });

      expect(guidance.confidence).toBe(0.6);
      expect(guidance.source).toBe("category");
    });

    it("should include platform-specific advice", async () => {
      const guidance = await getSuitabilityGuidance({
        orgId: "org-1",
        platform: "linkedin_ads",
        industry: "ecommerce",
        dataPoints: 15,
        conversionVolume: 1,
      });

      // LinkedIn in ecommerce should have caution
      expect(guidance.guidance).toBeTruthy();
    });

    it("should include suggested action", async () => {
      const guidance = await getSuitabilityGuidance({
        orgId: "org-1",
        platform: "google_ads",
        industry: "ecommerce",
        dataPoints: 5,
        conversionVolume: 0,
      });

      expect(guidance.suggestedAction).toBeTruthy();
      expect(guidance.suggestedAction).toContain("7 more days");
    });
  });

  describe("isPlatformRecommendedForIndustry", () => {
    it("should recommend Google Ads for home_services", () => {
      const result = isPlatformRecommendedForIndustry(
        "google_ads",
        "home_services"
      );
      expect(result.recommended).toBe(true);
      expect(result.reason).toContain("top-performing");
    });

    it("should not recommend LinkedIn for ecommerce", () => {
      const result = isPlatformRecommendedForIndustry(
        "linkedin_ads",
        "ecommerce"
      );
      expect(result.recommended).toBe(false);
      expect(result.reason).toContain("underperforms");
    });

    it("should recommend LinkedIn for b2b_saas", () => {
      const result = isPlatformRecommendedForIndustry(
        "linkedin_ads",
        "b2b_saas"
      );
      expect(result.recommended).toBe(true);
    });

    it("should return neutral for unknown combinations", () => {
      const result = isPlatformRecommendedForIndustry(
        "reddit_ads",
        "automotive"
      );
      expect(result.recommended).toBe(true);
      expect(result.reason).toContain("can work");
    });
  });

  describe("getRecommendedPlatformsForIndustry", () => {
    it("should return recommended platforms for ecommerce", () => {
      const platforms = getRecommendedPlatformsForIndustry("ecommerce");
      expect(platforms).toContain("meta_ads");
      expect(platforms).toContain("amazon_ads");
      expect(platforms).toContain("tiktok_ads");
    });

    it("should return recommended platforms for b2b_saas", () => {
      const platforms = getRecommendedPlatformsForIndustry("b2b_saas");
      expect(platforms).toContain("linkedin_ads");
      expect(platforms).toContain("microsoft_ads");
      expect(platforms).toContain("reddit_ads");
    });

    it("should return empty array for unknown industry", () => {
      const platforms = getRecommendedPlatformsForIndustry("other");
      expect(platforms).toEqual([]);
    });
  });

  describe("getPlatformsToAvoidForIndustry", () => {
    it("should return platforms to avoid for ecommerce", () => {
      const platforms = getPlatformsToAvoidForIndustry("ecommerce");
      expect(platforms).toContain("linkedin_ads");
    });

    it("should return platforms to avoid for b2b_saas", () => {
      const platforms = getPlatformsToAvoidForIndustry("b2b_saas");
      expect(platforms).toContain("tiktok_ads");
    });

    it("should return empty array when no platforms to avoid", () => {
      const platforms = getPlatformsToAvoidForIndustry("other");
      expect(platforms).toEqual([]);
    });
  });
});
