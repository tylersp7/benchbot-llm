/**
 * Confidence-Gated Recommendations UI Tests
 *
 * Tests the PlatformRecommendationCard component's display of
 * confidence-gated actions, trends, and recommendations.
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

// Mock the analytics track function
jest.mock("../../../lib/analytics", () => ({
  track: jest.fn(),
}));

// Mock fetch for API calls
const mockFetch = jest.fn();
global.fetch = mockFetch;

// Import after mocks
import { PlatformRecommendationCard } from "../../../components/simplified/PlatformRecommendationCard";

describe("Confidence-Gated Recommendations UI", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const createMockApiResponse = (platforms: any[]) => ({
    success: true,
    data: {
      platforms,
      methodology: "forecast_aware_weighted_performance",
      generated_at: new Date().toISOString(),
    },
  });

  describe("Action badge display", () => {
    it('displays "Increase" for high-confidence scale action', async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "google_ads",
                score: 85,
                forecast: { conversions: 100, roas: 2.5, spend: 1000 },
                confidence: 0.85,
                industry_delta: "+15%",
                reason: "Strong performance trending upward",
                flags: ["validated"],
                action: "scale",
                actionStyle: {
                  verb: "Increase",
                  qualifier: "",
                  actionable: true,
                },
                forecastTrend: "increasing",
                trendMagnitude: 12,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      // Wait for data to load
      const badge = await screen.findByText("Increase");
      expect(badge).toBeInTheDocument();
      expect(badge.className).toContain("bg-green-100");
    });

    it('displays "Consider increasing" for medium-confidence scale action', async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "meta_ads",
                score: 72,
                forecast: { conversions: 80, roas: 2.0, spend: 800 },
                confidence: 0.55,
                industry_delta: "+8%",
                reason: "Good performance but limited data",
                flags: [],
                action: "scale",
                actionStyle: {
                  verb: "Consider increasing",
                  qualifier: "",
                  actionable: true,
                },
                forecastTrend: "stable",
                trendMagnitude: 3,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const badge = await screen.findByText("Consider increasing");
      expect(badge).toBeInTheDocument();
    });

    it('displays "Monitor" for low-confidence action', async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "linkedin_ads",
                score: 45,
                forecast: { conversions: 20, roas: 1.2, spend: 500 },
                confidence: 0.35,
                industry_delta: "-5%",
                reason: "Insufficient data for reliable recommendations",
                flags: ["insufficient_data"],
                action: "monitor",
                actionStyle: {
                  verb: "Monitor",
                  qualifier: "data insufficient for action",
                  actionable: false,
                },
                forecastTrend: "stable",
                trendMagnitude: 0,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const badge = await screen.findByText(/Monitor/);
      expect(badge).toBeInTheDocument();
    });
  });

  describe("Trend indicator display", () => {
    it("shows upward trend with green color", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "google_ads",
                score: 80,
                forecast: { conversions: 100, roas: 2.5, spend: 1000 },
                confidence: 0.8,
                industry_delta: "+10%",
                reason: "Strong performance",
                flags: ["validated"],
                action: "scale",
                actionStyle: {
                  verb: "Increase",
                  qualifier: "",
                  actionable: true,
                },
                forecastTrend: "increasing",
                trendMagnitude: 15,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      // Look for trend indicator in expanded view
      const expandButton = await screen.findByText("Why?");
      fireEvent.click(expandButton);

      // Trend appears in multiple places - use getAllByText
      const trendTexts = await screen.findAllByText(/Trending up 15%/);
      expect(trendTexts.length).toBeGreaterThan(0);
      // Check at least one has green color class
      expect(
        trendTexts.some(el => el.className.includes("text-green-600"))
      ).toBe(true);
    });

    it("shows downward trend with red color", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "meta_ads",
                score: 50,
                forecast: { conversions: 40, roas: 1.5, spend: 600 },
                confidence: 0.65,
                industry_delta: "-8%",
                reason: "Performance declining",
                flags: [],
                action: "optimize",
                actionStyle: {
                  verb: "Optimize",
                  qualifier: "targeting for",
                  actionable: true,
                },
                forecastTrend: "declining",
                trendMagnitude: -12,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const expandButton = await screen.findByText("Why?");
      fireEvent.click(expandButton);

      // Trend appears in multiple places - use getAllByText
      const trendTexts = await screen.findAllByText(/Trending down 12%/);
      expect(trendTexts.length).toBeGreaterThan(0);
      // Check at least one has red color class
      expect(trendTexts.some(el => el.className.includes("text-red-600"))).toBe(
        true
      );
    });
  });

  describe("Low confidence warning", () => {
    it("shows confidence warning for platforms below 0.5", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "tiktok_ads",
                score: 30,
                forecast: { conversions: 10, roas: 0.8, spend: 300 },
                confidence: 0.35,
                industry_delta: "N/A",
                reason: "Limited data available",
                flags: ["insufficient_data"],
                action: "monitor",
                actionStyle: {
                  verb: "Monitor",
                  qualifier: "",
                  actionable: false,
                },
                forecastTrend: "stable",
                trendMagnitude: 0,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const warning = await screen.findByText(/Low confidence/);
      expect(warning).toBeInTheDocument();
      expect(
        screen.getByText(/More data will improve accuracy/)
      ).toBeInTheDocument();
    });

    it("does not show confidence warning for platforms at or above 0.5", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "google_ads",
                score: 75,
                forecast: { conversions: 80, roas: 2.0, spend: 800 },
                confidence: 0.65,
                industry_delta: "+5%",
                reason: "Good performance",
                flags: [],
                action: "maintain",
                actionStyle: {
                  verb: "Maintain",
                  qualifier: "",
                  actionable: true,
                },
                forecastTrend: "stable",
                trendMagnitude: 2,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      await screen.findByText("Google Ads");

      expect(screen.queryByText(/Low confidence/)).not.toBeInTheDocument();
    });
  });

  describe("Expanded view confidence context", () => {
    it("shows high confidence message in expanded view", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "google_ads",
                score: 85,
                forecast: { conversions: 100, roas: 2.5, spend: 1000 },
                confidence: 0.85,
                industry_delta: "+15%",
                reason: "Strong performance",
                flags: ["validated"],
                action: "scale",
                actionStyle: {
                  verb: "Increase",
                  qualifier: "",
                  actionable: true,
                },
                forecastTrend: "increasing",
                trendMagnitude: 10,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const expandButton = await screen.findByText("Why?");
      fireEvent.click(expandButton);

      expect(
        await screen.findByText(/High confidence recommendation/)
      ).toBeInTheDocument();
    });

    it("shows moderate confidence message in expanded view", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "meta_ads",
                score: 70,
                forecast: { conversions: 60, roas: 1.8, spend: 700 },
                confidence: 0.55,
                industry_delta: "+5%",
                reason: "Moderate performance",
                flags: [],
                action: "test",
                actionStyle: {
                  verb: "Consider testing",
                  qualifier: "",
                  actionable: true,
                },
                forecastTrend: "stable",
                trendMagnitude: 0,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const expandButton = await screen.findByText("Why?");
      fireEvent.click(expandButton);

      expect(
        await screen.findByText(/Moderate confidence/)
      ).toBeInTheDocument();
      // Action badge text appears in different contexts
      const testingElements = await screen.findAllByText(/Consider testing/i);
      expect(testingElements.length).toBeGreaterThan(0);
    });

    it("shows low confidence message in expanded view", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "snapchat_ads",
                score: 25,
                forecast: { conversions: 5, roas: 0.5, spend: 200 },
                confidence: 0.3,
                industry_delta: "N/A",
                reason: "Very limited data",
                flags: ["insufficient_data"],
                action: "monitor",
                actionStyle: {
                  verb: "Monitor",
                  qualifier: "",
                  actionable: false,
                },
                forecastTrend: "stable",
                trendMagnitude: 0,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const expandButton = await screen.findByText("Why?");
      fireEvent.click(expandButton);

      expect(
        await screen.findByText(/Low confidence due to limited data/)
      ).toBeInTheDocument();
    });
  });

  describe("Action-trend correlation messaging", () => {
    it("shows scaling opportunity for high-confidence increasing trend", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "google_ads",
                score: 90,
                forecast: { conversions: 120, roas: 3.0, spend: 1200 },
                confidence: 0.85,
                industry_delta: "+20%",
                reason: "Excellent performance with strong growth",
                flags: ["validated"],
                action: "scale",
                actionStyle: {
                  verb: "Increase",
                  qualifier: "",
                  actionable: true,
                },
                forecastTrend: "increasing",
                trendMagnitude: 18,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const expandButton = await screen.findByText("Why?");
      fireEvent.click(expandButton);

      expect(
        await screen.findByText(/scaling opportunity detected/i)
      ).toBeInTheDocument();
    });

    it("shows optimization recommendation for declining trend", async () => {
      mockFetch.mockResolvedValueOnce({
        json: () =>
          Promise.resolve(
            createMockApiResponse([
              {
                name: "meta_ads",
                score: 55,
                forecast: { conversions: 35, roas: 1.4, spend: 500 },
                confidence: 0.65,
                industry_delta: "-10%",
                reason: "Performance declining - needs attention",
                flags: [],
                action: "optimize",
                actionStyle: {
                  verb: "Optimize",
                  qualifier: "targeting for",
                  actionable: true,
                },
                forecastTrend: "declining",
                trendMagnitude: -15,
              },
            ])
          ),
      });

      render(<PlatformRecommendationCard />);

      const expandButton = await screen.findByText("Why?");
      fireEvent.click(expandButton);

      expect(
        await screen.findByText(/optimization recommended over scaling/i)
      ).toBeInTheDocument();
    });
  });
});
