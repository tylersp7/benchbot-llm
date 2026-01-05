import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ForecastBlock } from "../../../../components/simplified/ForecastBlock";
import type {
  SimplifiedForecastBlock,
  ContextSignal,
} from "../../../../types/simplified-dashboard";

// Mock the ContextChips component
jest.mock("../../../../components/simplified/ContextChips", () => ({
  ContextChips: ({ signals }: { signals: ContextSignal[] }) => (
    <div data-testid="context-chips">
      {signals.map((s, i) => (
        <span key={i}>{s.label}</span>
      ))}
    </div>
  ),
}));

describe("ForecastBlock Component", () => {
  const createMockData = (
    overrides?: Partial<SimplifiedForecastBlock>
  ): SimplifiedForecastBlock => ({
    sevenDay: {
      metric: "Leads",
      projection: "150",
      trend: "up",
    },
    thirtyDay: {
      metric: "Leads",
      projection: "600",
      trend: "up",
    },
    explanation: "Based on current trends, expect steady growth.",
    confidence: 80,
    isReady: true,
    ...overrides,
  });

  describe("Ready State Rendering", () => {
    it("renders forecast data when ready", () => {
      const data = createMockData();
      render(<ForecastBlock data={data} />);

      expect(screen.getByText("What's Coming")).toBeInTheDocument();
      expect(screen.getByText("150")).toBeInTheDocument();
      expect(screen.getByText("600")).toBeInTheDocument();
    });

    it("displays confidence badge when ready", () => {
      const data = createMockData({ confidence: 85 });
      render(<ForecastBlock data={data} />);

      expect(screen.getByText("High confidence")).toBeInTheDocument();
    });

    it("displays explanation when ready", () => {
      const data = createMockData();
      render(<ForecastBlock data={data} />);

      expect(screen.getByText("What this means")).toBeInTheDocument();
      expect(screen.getByText(data.explanation)).toBeInTheDocument();
    });
  });

  describe("Not Ready State", () => {
    it("shows readiness warning when not ready", () => {
      const data = createMockData({
        isReady: false,
        readinessMessage: "Need 7 days of data",
        dataPointsAvailable: 3,
        minDataPointsRequired: 7,
      });
      render(<ForecastBlock data={data} />);

      expect(screen.getByText("Gathering Data")).toBeInTheDocument();
      expect(screen.getByText("Need 7 days of data")).toBeInTheDocument();
      expect(screen.getByText("3 of 7 days")).toBeInTheDocument();
    });

    it("shows progress bar with correct percentage", () => {
      const data = createMockData({
        isReady: false,
        dataPointsAvailable: 5,
        minDataPointsRequired: 10,
      });
      render(<ForecastBlock data={data} />);

      expect(screen.getByText("50%")).toBeInTheDocument();
    });

    it("applies opacity to forecast grid when not ready", () => {
      const data = createMockData({ isReady: false });
      const { container } = render(<ForecastBlock data={data} />);

      const grid = container.querySelector(".grid");
      expect(grid).toHaveClass("opacity-50");
    });
  });

  describe("Confidence Levels", () => {
    it("shows high confidence for score >= 75", () => {
      const data = createMockData({ confidence: 75 });
      render(<ForecastBlock data={data} />);
      expect(screen.getByText("High confidence")).toBeInTheDocument();
    });

    it("shows medium confidence for score 50-74", () => {
      const data = createMockData({ confidence: 60 });
      render(<ForecastBlock data={data} />);
      expect(screen.getByText("Medium confidence")).toBeInTheDocument();
    });

    it("shows low confidence for score < 50", () => {
      const data = createMockData({ confidence: 30 });
      render(<ForecastBlock data={data} />);
      expect(screen.getByText("Low confidence")).toBeInTheDocument();
    });
  });

  describe("Trend Display", () => {
    it("shows up trend with green styling", () => {
      const data = createMockData({
        sevenDay: { metric: "Leads", projection: "100", trend: "up" },
        thirtyDay: { metric: "Leads", projection: "400", trend: "neutral" },
      });
      render(<ForecastBlock data={data} />);

      // Should have at least one "Expected growth" badge
      expect(
        screen.getAllByText("Expected growth").length
      ).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("↑").length).toBeGreaterThanOrEqual(1);
    });

    it("shows down trend with red styling", () => {
      const data = createMockData({
        sevenDay: { metric: "Leads", projection: "100", trend: "down" },
        thirtyDay: { metric: "Leads", projection: "200", trend: "neutral" },
      });
      render(<ForecastBlock data={data} />);

      expect(screen.getAllByText("Risk/Decline").length).toBeGreaterThanOrEqual(
        1
      );
      expect(screen.getAllByText("↓").length).toBeGreaterThanOrEqual(1);
    });

    it("shows neutral trend with yellow styling", () => {
      const data = createMockData({
        sevenDay: { metric: "Leads", projection: "100", trend: "neutral" },
        thirtyDay: { metric: "Leads", projection: "300", trend: "up" },
      });
      render(<ForecastBlock data={data} />);

      expect(screen.getAllByText("Stable").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("→").length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("Color Coding", () => {
    it("applies color coding by default", () => {
      const data = createMockData();
      const { container } = render(<ForecastBlock data={data} />);

      const forecastCards = container.querySelectorAll(".border-2");
      expect(forecastCards[0]).toHaveClass("bg-green-50");
    });

    it("disables color coding when prop is false", () => {
      const data = createMockData();
      const { container } = render(
        <ForecastBlock data={data} colorCoded={false} />
      );

      const forecastCards = container.querySelectorAll(".border-2");
      expect(forecastCards[0]).toHaveClass("bg-white");
      expect(forecastCards[0]).not.toHaveClass("bg-green-50");
    });
  });

  describe("Context Signals", () => {
    it("renders context signals when provided", () => {
      const data = createMockData();
      const signals: ContextSignal[] = [
        {
          label: "Holiday Season",
          source: "calendar",
          impact: "positive",
          confidence: 0.8,
        },
      ];

      render(<ForecastBlock data={data} contextSignals={signals} />);

      expect(screen.getByText("Market Context")).toBeInTheDocument();
      expect(screen.getByTestId("context-chips")).toBeInTheDocument();
      expect(screen.getByText("Holiday Season")).toBeInTheDocument();
    });

    it("does not render context section without signals", () => {
      const data = createMockData();
      render(<ForecastBlock data={data} />);

      expect(screen.queryByText("Market Context")).not.toBeInTheDocument();
    });
  });

  describe("7-Day vs 30-Day Forecasts", () => {
    it("displays both forecast periods", () => {
      const data = createMockData();
      render(<ForecastBlock data={data} />);

      expect(screen.getByText("Next 7 Days")).toBeInTheDocument();
      expect(screen.getByText("Next 30 Days")).toBeInTheDocument();
    });

    it("shows different trends for different periods", () => {
      const data = createMockData({
        sevenDay: { metric: "Leads", projection: "100", trend: "up" },
        thirtyDay: { metric: "Leads", projection: "300", trend: "down" },
      });
      render(<ForecastBlock data={data} />);

      // Should have both up and down indicators
      expect(screen.getByText("↑")).toBeInTheDocument();
      expect(screen.getByText("↓")).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    it("has proper heading structure", () => {
      const data = createMockData();
      render(<ForecastBlock data={data} />);

      expect(
        screen.getByRole("heading", { level: 2, name: "What's Coming" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { level: 3, name: "What this means" })
      ).toBeInTheDocument();
    });

    it("makes forecast values visible", () => {
      const data = createMockData();
      render(<ForecastBlock data={data} />);

      expect(screen.getByText("150")).toBeVisible();
      expect(screen.getByText("600")).toBeVisible();
    });
  });
});
