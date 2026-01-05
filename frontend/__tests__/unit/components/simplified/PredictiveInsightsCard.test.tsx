import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { PredictiveInsightsCard } from "../../../../components/simplified/PredictiveInsightsCard";

// Mock useSWR
jest.mock("swr", () => ({
  __esModule: true,
  default: jest.fn(),
}));

import useSWR from "swr";

const mockUseSWR = useSWR as jest.MockedFunction<typeof useSWR>;

describe("PredictiveInsightsCard Component", () => {
  const createMockData = () => ({
    recommendations: [
      {
        type: "opportunity" as const,
        horizon: "7d" as const,
        signal: "Rising search interest",
        prediction: "Category interest is up 25% in your target market",
        suggestedAction:
          "Consider increasing budget for high-performing campaigns",
        confidence: 0.85,
        metadata: {
          sources: ["Google Trends", "Internal Data"],
          signalStrength: "strong" as const,
          expiresAt: "2024-01-22T00:00:00Z",
        },
      },
      {
        type: "risk" as const,
        horizon: "30d" as const,
        signal: "Economic headwinds",
        prediction: "Consumer confidence declining in your region",
        suggestedAction:
          "Monitor spend efficiency and prepare for potential slowdown",
        confidence: 0.72,
        metadata: {
          sources: ["FRED"],
          signalStrength: "moderate" as const,
          expiresAt: "2024-02-15T00:00:00Z",
        },
      },
      {
        type: "preparation" as const,
        horizon: "90d" as const,
        signal: "Peak season approaching",
        prediction: "Holiday shopping season starts in 90 days",
        suggestedAction: "Begin creative refresh and inventory planning",
        confidence: 0.95,
        metadata: {
          sources: ["Calendar", "Historical Data"],
          signalStrength: "strong" as const,
          expiresAt: "2024-04-01T00:00:00Z",
        },
      },
      {
        type: "opportunity" as const,
        horizon: "7d" as const,
        signal: "Competitor pullback",
        prediction: "Reduced auction pressure detected",
        suggestedAction: "Opportunity to capture market share",
        confidence: 0.68,
        metadata: {
          sources: ["Auction Data"],
          signalStrength: "weak" as const,
          expiresAt: "2024-01-20T00:00:00Z",
        },
      },
    ],
    summary: {
      outlook: "Favorable conditions for growth in the short term",
      opportunityCount: 2,
      riskCount: 1,
      preparationCount: 1,
      topHorizon: "7d" as const,
    },
    seasonal: {
      currentPatterns: [
        { period: "Winter Sale", effect: 1.15, category: "retail" },
        { period: "Post-Holiday", effect: 0.85, category: "general" },
      ],
      nextMajorEvent: "Valentine's Day",
    },
    _meta: {
      hasExternalSignals: true,
      hasForecasts: true,
      externalSignalCount: 5,
      forecastCount: 3,
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Loading State", () => {
    it("renders loading skeleton", () => {
      mockUseSWR.mockReturnValue({
        data: undefined,
        error: undefined,
        isLoading: true,
        isValidating: false,
        mutate: jest.fn(),
      });

      const { container } = render(<PredictiveInsightsCard />);

      expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    });
  });

  describe("Error State", () => {
    it("renders error message when fetch fails", () => {
      mockUseSWR.mockReturnValue({
        data: undefined,
        error: new Error("Failed to fetch"),
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<PredictiveInsightsCard />);

      expect(
        screen.getByText("Unable to load predictive insights")
      ).toBeInTheDocument();
    });
  });

  describe("Empty State", () => {
    it("renders empty state when no recommendations", () => {
      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            ...createMockData(),
            recommendations: [],
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<PredictiveInsightsCard />);

      expect(screen.getByText("Predictive Insights")).toBeInTheDocument();
      expect(
        screen.getByText(/No significant market signals detected/)
      ).toBeInTheDocument();
    });

    it("shows seasonal patterns in empty state when available", () => {
      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            ...createMockData(),
            recommendations: [],
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<PredictiveInsightsCard />);

      expect(screen.getByText("Current seasonal factors:")).toBeInTheDocument();
      expect(screen.getByText("Winter Sale")).toBeInTheDocument();
    });
  });

  describe("Success State", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("renders header with title and outlook", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("Predictive Insights")).toBeInTheDocument();
      expect(
        screen.getByText("Favorable conditions for growth in the short term")
      ).toBeInTheDocument();
    });

    it("displays quick stats", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("2 opportunities")).toBeInTheDocument();
      expect(screen.getByText("1 risks")).toBeInTheDocument();
      expect(screen.getByText("1 prep items")).toBeInTheDocument();
    });

    it("displays seasonal patterns", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("Active seasonal factors:")).toBeInTheDocument();
      expect(screen.getByText("Winter Sale")).toBeInTheDocument();
    });

    it("shows first 3 recommendations by default", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("Rising search interest")).toBeInTheDocument();
      expect(screen.getByText("Economic headwinds")).toBeInTheDocument();
      expect(screen.getByText("Peak season approaching")).toBeInTheDocument();
      // 4th recommendation hidden
      expect(screen.queryByText("Competitor pullback")).not.toBeInTheDocument();
    });

    it('shows "Show more" button when more recommendations exist', () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("Show 1 more insight")).toBeInTheDocument();
    });

    it('expands to show all recommendations when "Show more" clicked', () => {
      render(<PredictiveInsightsCard />);

      fireEvent.click(screen.getByText("Show 1 more insight"));

      expect(screen.getByText("Competitor pullback")).toBeInTheDocument();
      expect(screen.getByText("Show fewer insights")).toBeInTheDocument();
    });
  });

  describe("Recommendation Types", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays opportunity recommendations with correct styling", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("🚀")).toBeInTheDocument();
      expect(screen.getAllByText("Opportunity").length).toBeGreaterThan(0);
    });

    it("displays risk recommendations with correct styling", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("⚠️")).toBeInTheDocument();
      expect(screen.getByText("Risk")).toBeInTheDocument();
    });

    it("displays preparation recommendations with correct styling", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByText("📋")).toBeInTheDocument();
      expect(screen.getByText("Prep")).toBeInTheDocument();
    });
  });

  describe("Horizon Badges", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays horizon badges", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getAllByText("7 days").length).toBeGreaterThan(0);
      expect(screen.getByText("30 days")).toBeInTheDocument();
      expect(screen.getByText("90 days")).toBeInTheDocument();
    });
  });

  describe("Expandable Recommendations", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("expands recommendation on click", () => {
      render(<PredictiveInsightsCard />);

      // Click on first recommendation
      fireEvent.click(screen.getByText("Rising search interest"));

      // Should show suggested action
      expect(screen.getByText("Suggested Action")).toBeInTheDocument();
      expect(
        screen.getByText(/Consider increasing budget/)
      ).toBeInTheDocument();
    });

    it("shows confidence in expanded view", () => {
      render(<PredictiveInsightsCard />);

      fireEvent.click(screen.getByText("Rising search interest"));

      expect(screen.getByText("Confidence: 85%")).toBeInTheDocument();
    });

    it("collapses when clicked again", () => {
      render(<PredictiveInsightsCard />);

      // Expand
      fireEvent.click(screen.getByText("Rising search interest"));
      expect(screen.getByText("Suggested Action")).toBeInTheDocument();

      // Collapse
      fireEvent.click(screen.getByText("Rising search interest"));
      expect(screen.queryByText("Suggested Action")).not.toBeInTheDocument();
    });

    it("only one recommendation expanded at a time", () => {
      render(<PredictiveInsightsCard />);

      // Expand first
      fireEvent.click(screen.getByText("Rising search interest"));
      expect(
        screen.getByText(/Consider increasing budget/)
      ).toBeInTheDocument();

      // Click second - first should collapse
      fireEvent.click(screen.getByText("Economic headwinds"));
      expect(
        screen.queryByText(/Consider increasing budget/)
      ).not.toBeInTheDocument();
      expect(screen.getByText(/Monitor spend efficiency/)).toBeInTheDocument();
    });
  });

  describe("Signal Strength", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays signal sources", () => {
      render(<PredictiveInsightsCard />);

      expect(
        screen.getByText("Google Trends, Internal Data")
      ).toBeInTheDocument();
    });
  });

  describe("Missing Data Guidance", () => {
    it("shows tip when external signals are missing", () => {
      const dataWithoutSignals = createMockData();
      dataWithoutSignals._meta = {
        hasExternalSignals: false,
        hasForecasts: true,
      };

      mockUseSWR.mockReturnValue({
        data: { ok: true, data: dataWithoutSignals },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<PredictiveInsightsCard />);

      expect(
        screen.getByText(/Enable Google Trends or FRED signals/)
      ).toBeInTheDocument();
    });

    it("shows tip when forecasts are missing", () => {
      const dataWithoutForecasts = createMockData();
      dataWithoutForecasts._meta = {
        hasExternalSignals: true,
        hasForecasts: false,
      };

      mockUseSWR.mockReturnValue({
        data: { ok: true, data: dataWithoutForecasts },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<PredictiveInsightsCard />);

      expect(
        screen.getByText(/Upload historical data to enable/)
      ).toBeInTheDocument();
    });
  });

  describe("Custom Props", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("applies custom className", () => {
      const { container } = render(
        <PredictiveInsightsCard className="custom-class" />
      );

      expect(container.firstChild).toHaveClass("custom-class");
    });

    it("respects custom maxDisplay", () => {
      render(<PredictiveInsightsCard maxDisplay={2} />);

      expect(screen.getByText("Rising search interest")).toBeInTheDocument();
      expect(screen.getByText("Economic headwinds")).toBeInTheDocument();
      expect(
        screen.queryByText("Peak season approaching")
      ).not.toBeInTheDocument();
      expect(screen.getByText("Show 2 more insights")).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("has proper heading structure", () => {
      render(<PredictiveInsightsCard />);

      expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
        "Predictive Insights"
      );
    });

    it("recommendation items are clickable buttons", () => {
      render(<PredictiveInsightsCard />);

      const buttons = screen.getAllByRole("button");
      expect(buttons.length).toBeGreaterThan(0);
    });
  });
});
