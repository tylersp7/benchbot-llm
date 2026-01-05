import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { GeoInsightsCard } from "../../../../components/simplified/GeoInsightsCard";

// Mock useSWR
jest.mock("swr", () => ({
  __esModule: true,
  default: jest.fn(),
}));

import useSWR from "swr";

const mockUseSWR = useSWR as jest.MockedFunction<typeof useSWR>;

describe("GeoInsightsCard Component", () => {
  const createMockData = () => ({
    regions: [
      {
        geoCode: "CA",
        geoName: "California",
        spend: 25000,
        conversions: 450,
        roi: 28.5,
        trend: "up" as const,
        economicContext: {
          overall: "strong" as const,
          summary: "Strong consumer spending and employment",
        },
        economicSignals: [
          { type: "unemployment", value: 4.2, trend: "improving" as const },
          { type: "consumer_confidence", value: 102, trend: "stable" as const },
        ],
      },
      {
        geoCode: "TX",
        geoName: "Texas",
        spend: 18000,
        conversions: 320,
        roi: 15.2,
        trend: "stable" as const,
        economicContext: {
          overall: "moderate" as const,
          summary: "Mixed economic signals",
        },
        economicSignals: [
          { type: "unemployment", value: 5.1, trend: "stable" as const },
        ],
      },
      {
        geoCode: "NY",
        geoName: "New York",
        spend: 22000,
        conversions: 280,
        roi: -5.3,
        trend: "down" as const,
        economicContext: {
          overall: "weak" as const,
          summary: "Economic headwinds present",
        },
        economicSignals: [
          {
            type: "consumer_confidence",
            value: 95,
            trend: "declining" as const,
          },
        ],
      },
    ],
    summary: {
      regionsWithSignals: 3,
      totalRegions: 5,
      dominantTrend: "improving" as const,
      keyInsight:
        "Strong performance in California driven by favorable economics",
    },
    topInsights: [
      {
        region: "California",
        type: "opportunity" as const,
        headline: "California showing strong growth",
        detail:
          "Economic indicators support continued expansion in this market",
        confidence: 0.88,
      },
      {
        region: "New York",
        type: "risk" as const,
        headline: "New York underperforming",
        detail:
          "ROI declining despite economic stability - review campaign targeting",
        confidence: 0.75,
      },
      {
        region: "Texas",
        type: "divergence" as const,
        headline: "Texas performance diverging from economy",
        detail: "Your results differ from regional economic trends",
        confidence: 0.65,
      },
    ],
    _meta: {
      hasGeoData: true,
      hasExternalSignals: true,
      signalCount: 5,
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

      const { container } = render(<GeoInsightsCard />);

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

      render(<GeoInsightsCard />);

      expect(
        screen.getByText("Unable to load geo insights")
      ).toBeInTheDocument();
    });
  });

  describe("Empty State", () => {
    it("renders empty state when no regions", () => {
      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            ...createMockData(),
            regions: [],
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GeoInsightsCard />);

      expect(screen.getByText("Geo Insights")).toBeInTheDocument();
      expect(
        screen.getByText(/Strong performance in California/)
      ).toBeInTheDocument();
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

    it("renders header with title and key insight", () => {
      render(<GeoInsightsCard />);

      expect(screen.getByText("Geo + Economic Insights")).toBeInTheDocument();
      expect(
        screen.getByText(/Strong performance in California/)
      ).toBeInTheDocument();
    });

    it("displays regions with signals count", () => {
      render(<GeoInsightsCard />);

      expect(screen.getByText("3/5 regions w/ signals")).toBeInTheDocument();
    });

    it("displays dominant trend", () => {
      render(<GeoInsightsCard />);

      expect(screen.getByText(/Improving/)).toBeInTheDocument();
    });

    it("shows first 3 insights by default", () => {
      render(<GeoInsightsCard />);

      expect(
        screen.getByText("California showing strong growth")
      ).toBeInTheDocument();
      expect(screen.getByText("New York underperforming")).toBeInTheDocument();
      expect(
        screen.getByText("Texas performance diverging from economy")
      ).toBeInTheDocument();
    });
  });

  describe("Insight Types", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays opportunity insights with correct styling", () => {
      render(<GeoInsightsCard />);

      expect(screen.getByText("📈")).toBeInTheDocument();
      expect(screen.getByText("Opportunity")).toBeInTheDocument();
    });

    it("displays risk insights with correct styling", () => {
      render(<GeoInsightsCard />);

      expect(screen.getByText("⚠️")).toBeInTheDocument();
      expect(screen.getByText("Risk")).toBeInTheDocument();
    });

    it("displays divergence insights with correct styling", () => {
      render(<GeoInsightsCard />);

      expect(screen.getByText("🔀")).toBeInTheDocument();
      expect(screen.getByText("Divergence")).toBeInTheDocument();
    });
  });

  describe("Regional Breakdown Toggle", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("shows toggle button for regional breakdown", () => {
      render(<GeoInsightsCard />);

      expect(
        screen.getByText("View 3 regional breakdowns")
      ).toBeInTheDocument();
    });

    it("expands to show regions when toggle clicked", () => {
      render(<GeoInsightsCard />);

      fireEvent.click(screen.getByText("View 3 regional breakdowns"));

      expect(screen.getByText("California")).toBeInTheDocument();
      expect(screen.getByText("Texas")).toBeInTheDocument();
      expect(screen.getByText("New York")).toBeInTheDocument();
    });

    it("shows region metrics in expanded view", () => {
      render(<GeoInsightsCard />);

      fireEvent.click(screen.getByText("View 3 regional breakdowns"));

      expect(screen.getByText("$25,000 spend")).toBeInTheDocument();
      expect(screen.getByText("450 conv.")).toBeInTheDocument();
      expect(screen.getByText("+29% ROI")).toBeInTheDocument();
    });

    it("shows economic context badges", () => {
      render(<GeoInsightsCard />);

      fireEvent.click(screen.getByText("View 3 regional breakdowns"));

      expect(screen.getByText("strong")).toBeInTheDocument();
      expect(screen.getByText("moderate")).toBeInTheDocument();
      expect(screen.getByText("weak")).toBeInTheDocument();
    });

    it("collapses when toggle clicked again", () => {
      render(<GeoInsightsCard />);

      // Expand
      fireEvent.click(screen.getByText("View 3 regional breakdowns"));
      expect(screen.getByText("Hide regional breakdown")).toBeInTheDocument();

      // Collapse
      fireEvent.click(screen.getByText("Hide regional breakdown"));
      expect(
        screen.getByText("View 3 regional breakdowns")
      ).toBeInTheDocument();
    });
  });

  describe("Confidence Display", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays confidence percentage for insights", () => {
      render(<GeoInsightsCard />);

      expect(screen.getByText("Confidence: 88%")).toBeInTheDocument();
      expect(screen.getByText("Confidence: 75%")).toBeInTheDocument();
      expect(screen.getByText("Confidence: 65%")).toBeInTheDocument();
    });
  });

  describe("Missing External Signals", () => {
    it("shows tip when external signals are missing", () => {
      const dataWithoutSignals = createMockData();
      dataWithoutSignals._meta = {
        hasGeoData: true,
        hasExternalSignals: false,
      };

      mockUseSWR.mockReturnValue({
        data: { ok: true, data: dataWithoutSignals },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GeoInsightsCard />);

      expect(
        screen.getByText(/Enable BLS, Census, or FRED signals/)
      ).toBeInTheDocument();
    });
  });

  describe("No Actionable Insights", () => {
    it("shows message when no insights but has regions", () => {
      const dataWithNoInsights = createMockData();
      dataWithNoInsights.topInsights = [];

      mockUseSWR.mockReturnValue({
        data: { ok: true, data: dataWithNoInsights },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GeoInsightsCard />);

      expect(
        screen.getByText(/No significant geo-economic divergences detected/)
      ).toBeInTheDocument();
    });
  });

  describe("ROI Display", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockData() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("shows positive ROI with plus sign", () => {
      render(<GeoInsightsCard />);

      fireEvent.click(screen.getByText("View 3 regional breakdowns"));

      expect(screen.getByText("+29% ROI")).toBeInTheDocument();
      expect(screen.getByText("+15% ROI")).toBeInTheDocument();
    });

    it("shows negative ROI with minus sign", () => {
      render(<GeoInsightsCard />);

      fireEvent.click(screen.getByText("View 3 regional breakdowns"));

      expect(screen.getByText("-5% ROI")).toBeInTheDocument();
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
        <GeoInsightsCard className="custom-class" />
      );

      expect(container.firstChild).toHaveClass("custom-class");
    });

    it("respects custom maxInsights", () => {
      render(<GeoInsightsCard maxInsights={2} />);

      expect(
        screen.getByText("California showing strong growth")
      ).toBeInTheDocument();
      expect(screen.getByText("New York underperforming")).toBeInTheDocument();
      expect(
        screen.queryByText("Texas performance diverging from economy")
      ).not.toBeInTheDocument();
    });
  });

  describe("Many Regions", () => {
    it('shows "+X more regions" when more than 10 regions', () => {
      const manyRegions = [];
      for (let i = 0; i < 15; i++) {
        manyRegions.push({
          geoCode: `R${i}`,
          geoName: `Region ${i}`,
          spend: 1000 * i,
          conversions: 100 * i,
          roi: 10 + i,
          economicContext: { overall: "moderate" as const, summary: "Test" },
          economicSignals: [],
        });
      }

      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            ...createMockData(),
            regions: manyRegions,
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GeoInsightsCard />);

      fireEvent.click(screen.getByText("View 15 regional breakdowns"));

      expect(screen.getByText("+ 5 more regions")).toBeInTheDocument();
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
      render(<GeoInsightsCard />);

      expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
        "Geo + Economic Insights"
      );
    });

    it("toggle button is accessible", () => {
      render(<GeoInsightsCard />);

      const toggleButton = screen.getByRole("button", {
        name: /View \d+ regional breakdowns/,
      });
      expect(toggleButton).toBeInTheDocument();
    });
  });
});
