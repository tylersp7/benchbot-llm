import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { PerformanceSummary } from "../../../../components/simplified/PerformanceSummary";
import type { SimplifiedPerformanceSummary } from "../../../../types/simplified-dashboard";

// Mock TrendArrow component
jest.mock("../../../../components/simplified/TrendArrow", () => ({
  TrendArrow: ({
    direction,
    percentage,
  }: {
    direction: string;
    percentage: number;
  }) => (
    <span data-testid="trend-arrow">
      {direction === "up" ? "↑" : direction === "down" ? "↓" : "→"} {percentage}
      %
    </span>
  ),
}));

describe("PerformanceSummary Component", () => {
  const createMockData = (
    overrides?: Partial<SimplifiedPerformanceSummary>
  ): SimplifiedPerformanceSummary => ({
    traffic: {
      value: "12.5K",
      change: "+15%",
      changeType: "increase",
    },
    costEfficiency: {
      status: "Good",
      details: "Your cost per click is below industry average",
    },
    roiForecast: {
      value: "3.2x",
      period: "next 30 days",
    },
    focusToday: "Review your top performing ad groups",
    ...overrides,
  });

  describe("Desktop View", () => {
    it("renders all main sections", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText("📊 How your ads are doing")).toBeInTheDocument();
      expect(screen.getByText("Traffic")).toBeInTheDocument();
      expect(screen.getByText("Cost Efficiency")).toBeInTheDocument();
      expect(screen.getByText("ROI Forecast")).toBeInTheDocument();
    });

    it("displays traffic value correctly", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText("12.5K")).toBeInTheDocument();
    });

    it("displays cost efficiency status", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText(/Good/)).toBeInTheDocument();
      expect(screen.getByText(data.costEfficiency.details)).toBeInTheDocument();
    });

    it("displays ROI forecast", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText("3.2x")).toBeInTheDocument();
      expect(screen.getByText("next 30 days")).toBeInTheDocument();
    });

    it("displays focus today message", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} />);

      expect(
        screen.getByText("💡 What you should focus on today")
      ).toBeInTheDocument();
      expect(screen.getByText(data.focusToday)).toBeInTheDocument();
    });
  });

  describe("Compact/Mobile View", () => {
    it("renders compact layout", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} compact />);

      expect(screen.getByText("How you're doing")).toBeInTheDocument();
    });

    it("shows focus today in compact view", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} compact />);

      expect(screen.getByText("💡 Focus today:")).toBeInTheDocument();
    });
  });

  describe("Cost Efficiency Status Styling", () => {
    it('shows green styling for "Good" status', () => {
      const data = createMockData({
        costEfficiency: { status: "Good", details: "Great!" },
      });
      render(<PerformanceSummary data={data} />);

      // Emoji is combined with status text in one element
      expect(screen.getByText(/✅.*Good/)).toBeInTheDocument();
    });

    it('shows green styling for "Excellent" status', () => {
      const data = createMockData({
        costEfficiency: { status: "Excellent", details: "Outstanding!" },
      });
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText(/✅.*Excellent/)).toBeInTheDocument();
    });

    it('shows yellow styling for "OK" status', () => {
      const data = createMockData({
        costEfficiency: { status: "OK", details: "Room for improvement" },
      });
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText(/⚡.*OK/)).toBeInTheDocument();
    });

    it("shows red styling for attention-needed status", () => {
      const data = createMockData({
        costEfficiency: {
          status: "Needs Attention",
          details: "Costs are high",
        },
      });
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText(/⚠️.*Needs Attention/)).toBeInTheDocument();
    });
  });

  describe("Traffic Change Display", () => {
    it("shows increase trend", () => {
      const data = createMockData({
        traffic: { value: "10K", change: "+20%", changeType: "increase" },
      });
      render(<PerformanceSummary data={data} />);

      const trendArrow = screen.getByTestId("trend-arrow");
      expect(trendArrow).toHaveTextContent("↑");
    });

    it("shows decrease trend", () => {
      const data = createMockData({
        traffic: { value: "10K", change: "-10%", changeType: "decrease" },
      });
      render(<PerformanceSummary data={data} />);

      const trendArrow = screen.getByTestId("trend-arrow");
      expect(trendArrow).toHaveTextContent("↓");
    });

    it("shows neutral trend", () => {
      const data = createMockData({
        traffic: { value: "10K", change: "0%", changeType: "neutral" },
      });
      render(<PerformanceSummary data={data} />);

      const trendArrow = screen.getByTestId("trend-arrow");
      expect(trendArrow).toHaveTextContent("→");
    });
  });

  describe("Accessibility", () => {
    it("has proper heading in desktop view", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} />);

      expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
    });

    it("has proper heading in compact view", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} compact />);

      expect(
        screen.getByRole("heading", { level: 2, name: "How you're doing" })
      ).toBeInTheDocument();
    });

    it("makes all values visible", () => {
      const data = createMockData();
      render(<PerformanceSummary data={data} />);

      expect(screen.getByText("12.5K")).toBeVisible();
      expect(screen.getByText("3.2x")).toBeVisible();
    });
  });
});
