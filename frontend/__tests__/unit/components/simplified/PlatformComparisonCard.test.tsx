import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  PlatformComparisonCard,
  PlatformComparisonGrid,
  PlatformMetrics,
} from "../../../../components/simplified/PlatformComparisonCard";

// Mock TrendArrow component
jest.mock("../../../../components/simplified/TrendArrow", () => ({
  TrendArrow: ({
    direction,
    percentage,
  }: {
    direction?: string;
    percentage?: number;
  }) => (
    <span data-testid="trend-arrow">
      {direction === "up" ? "↑" : direction === "down" ? "↓" : "→"} {percentage}
      %
    </span>
  ),
}));

describe("PlatformComparisonCard Component", () => {
  const createMockPlatform = (
    overrides?: Partial<PlatformMetrics>
  ): PlatformMetrics => ({
    platformName: "Facebook",
    platformIcon: "📘",
    spend: 5000,
    clicks: 2500,
    conversions: 125,
    roi: 3.5,
    roiTrend: "up",
    roiChange: 12.5,
    performanceStatus: "good",
    lastUpdated: "2024-01-15T10:00:00Z",
    ...overrides,
  });

  describe("Full Card View (default)", () => {
    it("renders platform name and icon", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("Facebook")).toBeInTheDocument();
      expect(screen.getByText("📘")).toBeInTheDocument();
    });

    it("displays all core metrics", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("Spend")).toBeInTheDocument();
      expect(screen.getByText("$5,000")).toBeInTheDocument();

      expect(screen.getByText("Clicks")).toBeInTheDocument();
      expect(screen.getByText("2,500")).toBeInTheDocument();

      expect(screen.getByText("Conversions")).toBeInTheDocument();
      expect(screen.getByText("125")).toBeInTheDocument();
    });

    it("displays ROI with trend arrow", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("ROI")).toBeInTheDocument();
      expect(screen.getByText("3.5x")).toBeInTheDocument();
      expect(screen.getByTestId("trend-arrow")).toBeInTheDocument();
    });

    it("hides ROI section when roi is undefined", () => {
      const platform = createMockPlatform({ roi: undefined });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.queryByText("ROI")).not.toBeInTheDocument();
    });

    it("displays last updated date", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText(/Updated:/)).toBeInTheDocument();
    });

    it("hides last updated when not provided", () => {
      const platform = createMockPlatform({ lastUpdated: undefined });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.queryByText(/Updated:/)).not.toBeInTheDocument();
    });
  });

  describe("Compact View", () => {
    it("renders platform name in compact mode", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} compact />);

      expect(screen.getByText("Facebook")).toBeInTheDocument();
    });

    it("displays key metrics in compact layout", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} compact />);

      expect(screen.getByText(/Spend:/)).toBeInTheDocument();
      expect(screen.getByText(/\$5,000/)).toBeInTheDocument();
      expect(screen.getByText(/Conversions:/)).toBeInTheDocument();
      expect(screen.getByText("125")).toBeInTheDocument();
    });

    it("displays ROI in compact mode", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} compact />);

      expect(screen.getByText(/ROI:/)).toBeInTheDocument();
      expect(screen.getByText("3.5x")).toBeInTheDocument();
    });
  });

  describe("Performance Status Styling", () => {
    it('displays "Doing great" for excellent status', () => {
      const platform = createMockPlatform({ performanceStatus: "excellent" });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("Doing great")).toBeInTheDocument();
      expect(screen.getByText("🌟")).toBeInTheDocument();
    });

    it('displays "Good performance" for good status', () => {
      const platform = createMockPlatform({ performanceStatus: "good" });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("Good performance")).toBeInTheDocument();
      expect(screen.getByText("✅")).toBeInTheDocument();
    });

    it('displays "Average" for ok status', () => {
      const platform = createMockPlatform({ performanceStatus: "ok" });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("Average")).toBeInTheDocument();
      expect(screen.getByText("⚡")).toBeInTheDocument();
    });

    it('displays "Needs attention" for needs_attention status', () => {
      const platform = createMockPlatform({
        performanceStatus: "needs_attention",
      });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("Needs attention")).toBeInTheDocument();
      expect(screen.getByText("⚠️")).toBeInTheDocument();
    });
  });

  describe("Status Colors", () => {
    it.each([
      ["excellent", "bg-green-50", "border-green-200"],
      ["good", "bg-blue-50", "border-blue-200"],
      ["ok", "bg-yellow-50", "border-yellow-200"],
      ["needs_attention", "bg-red-50", "border-red-200"],
    ])(
      "applies correct styling for %s status",
      (status, expectedBg, expectedBorder) => {
        const platform = createMockPlatform({
          performanceStatus: status as PlatformMetrics["performanceStatus"],
        });
        const { container } = render(
          <PlatformComparisonCard platform={platform} />
        );

        const card = container.firstChild as HTMLElement;
        expect(card).toHaveClass(expectedBg);
        expect(card).toHaveClass(expectedBorder);
      }
    );
  });

  describe("ROI Trend", () => {
    it("shows trend arrow for positive ROI change", () => {
      const platform = createMockPlatform({ roiTrend: "up", roiChange: 15 });
      render(<PlatformComparisonCard platform={platform} />);

      const trendArrow = screen.getByTestId("trend-arrow");
      expect(trendArrow).toHaveTextContent("↑");
      expect(trendArrow).toHaveTextContent("15%");
    });

    it("shows trend arrow for negative ROI change", () => {
      const platform = createMockPlatform({ roiTrend: "down", roiChange: -8 });
      render(<PlatformComparisonCard platform={platform} />);

      const trendArrow = screen.getByTestId("trend-arrow");
      expect(trendArrow).toHaveTextContent("↓");
    });

    it("hides trend arrow when roiTrend is undefined", () => {
      const platform = createMockPlatform({
        roiTrend: undefined,
        roiChange: undefined,
      });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.queryByTestId("trend-arrow")).not.toBeInTheDocument();
    });
  });

  describe("Number Formatting", () => {
    it("formats large spend values with locale string", () => {
      const platform = createMockPlatform({ spend: 125000 });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("$125,000")).toBeInTheDocument();
    });

    it("formats large click values with locale string", () => {
      const platform = createMockPlatform({ clicks: 50000 });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("50,000")).toBeInTheDocument();
    });

    it("formats ROI to one decimal place", () => {
      const platform = createMockPlatform({ roi: 2.456 });
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByText("2.5x")).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    it("has proper heading structure", () => {
      const platform = createMockPlatform();
      render(<PlatformComparisonCard platform={platform} />);

      expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
        "Facebook"
      );
    });
  });
});

describe("PlatformComparisonGrid Component", () => {
  const createMockPlatforms = (): PlatformMetrics[] => [
    {
      platformName: "Facebook",
      platformIcon: "📘",
      spend: 5000,
      clicks: 2500,
      conversions: 125,
      performanceStatus: "good",
    },
    {
      platformName: "Google",
      platformIcon: "🔍",
      spend: 8000,
      clicks: 4000,
      conversions: 200,
      performanceStatus: "excellent",
    },
    {
      platformName: "Instagram",
      platformIcon: "📷",
      spend: 3000,
      clicks: 1500,
      conversions: 75,
      performanceStatus: "ok",
    },
  ];

  it("renders grid header", () => {
    render(<PlatformComparisonGrid platforms={createMockPlatforms()} />);

    expect(screen.getByText("📱 Platform Performance")).toBeInTheDocument();
    expect(
      screen.getByText("How each of your ad platforms is performing")
    ).toBeInTheDocument();
  });

  it("renders all platform cards", () => {
    render(<PlatformComparisonGrid platforms={createMockPlatforms()} />);

    expect(screen.getByText("Facebook")).toBeInTheDocument();
    expect(screen.getByText("Google")).toBeInTheDocument();
    expect(screen.getByText("Instagram")).toBeInTheDocument();
  });

  it("renders cards in compact mode when specified", () => {
    const { container } = render(
      <PlatformComparisonGrid platforms={createMockPlatforms()} compact />
    );

    // In compact mode, grid uses different column classes
    const grid = container.querySelector(".grid");
    expect(grid).toHaveClass("grid-cols-1");
    expect(grid).toHaveClass("sm:grid-cols-2");
  });

  it("renders cards in full mode by default", () => {
    const { container } = render(
      <PlatformComparisonGrid platforms={createMockPlatforms()} />
    );

    const grid = container.querySelector(".grid");
    expect(grid).toHaveClass("grid-cols-1");
    expect(grid).toHaveClass("md:grid-cols-2");
    expect(grid).toHaveClass("lg:grid-cols-3");
  });

  it("handles empty platforms array", () => {
    render(<PlatformComparisonGrid platforms={[]} />);

    expect(screen.getByText("📱 Platform Performance")).toBeInTheDocument();
    // No platform cards rendered
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });

  describe("Accessibility", () => {
    it("has proper section heading", () => {
      render(<PlatformComparisonGrid platforms={createMockPlatforms()} />);

      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
        "Platform Performance"
      );
    });
  });
});
