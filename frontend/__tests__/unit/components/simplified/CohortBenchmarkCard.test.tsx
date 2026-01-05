import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { CohortBenchmarkCard } from "../../../../components/simplified/CohortBenchmarkCard";
import type { CohortBenchmark } from "../../../../lib/server/cohort-benchmarking";

// Mock useSWR
jest.mock("swr", () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock cohort-benchmarking utilities
jest.mock("../../../../lib/server/cohort-benchmarking", () => ({
  formatBenchmarkValue: (value: number, metric: string) => {
    if (metric === "ctr" || metric === "cvr") return `${value.toFixed(2)}%`;
    if (metric === "cpc" || metric === "cpa" || metric === "cpm")
      return `$${value.toFixed(2)}`;
    if (metric === "roas") return `${value.toFixed(1)}x`;
    return value.toString();
  },
  getPercentileBadge: (percentile: number) => {
    if (percentile >= 80)
      return {
        label: "Top Performer",
        color: "text-green-600 bg-green-100",
        icon: "🏆",
      };
    if (percentile >= 60)
      return {
        label: "Above Average",
        color: "text-blue-600 bg-blue-100",
        icon: "⬆️",
      };
    if (percentile >= 40)
      return {
        label: "Average",
        color: "text-gray-600 bg-gray-100",
        icon: "➡️",
      };
    if (percentile >= 20)
      return {
        label: "Below Average",
        color: "text-yellow-600 bg-yellow-100",
        icon: "⬇️",
      };
    return {
      label: "Needs Improvement",
      color: "text-red-600 bg-red-100",
      icon: "⚠️",
    };
  },
  getMetricConfig: (metric: string) => {
    const configs: Record<string, { label: string }> = {
      ctr: { label: "Click-Through Rate" },
      cvr: { label: "Conversion Rate" },
      cpc: { label: "Cost Per Click" },
      cpa: { label: "Cost Per Acquisition" },
      roas: { label: "Return on Ad Spend" },
      cpm: { label: "Cost Per Mille" },
    };
    return configs[metric] || { label: metric.toUpperCase() };
  },
}));

import useSWR from "swr";

const mockUseSWR = useSWR as jest.MockedFunction<typeof useSWR>;

describe("CohortBenchmarkCard Component", () => {
  const createMockBenchmark = (): CohortBenchmark => ({
    industry: "ecommerce",
    industryLabel: "E-commerce",
    sampleSize: 1250,
    overallPerformance: {
      score: 72,
      label: "Above Average" as const,
      summary:
        "Your performance is above the industry median across most metrics.",
    },
    metrics: [
      {
        metric: "ctr",
        userValue: 3.5,
        industryMedian: 2.8,
        percentile: 75,
        trend: "above" as const,
        deltaPercent: 25,
      },
      {
        metric: "cvr",
        userValue: 4.2,
        industryMedian: 3.5,
        percentile: 68,
        trend: "above" as const,
        deltaPercent: 20,
      },
      {
        metric: "cpc",
        userValue: 1.25,
        industryMedian: 1.5,
        percentile: 65,
        trend: "above" as const,
        deltaPercent: -17,
      },
      {
        metric: "cpa",
        userValue: 45.0,
        industryMedian: 52.0,
        percentile: 62,
        trend: "above" as const,
        deltaPercent: -13,
      },
      {
        metric: "roas",
        userValue: 4.2,
        industryMedian: 3.5,
        percentile: 70,
        trend: "above" as const,
        deltaPercent: 20,
      },
    ],
    strengths: ["Strong click-through rate", "Efficient cost per click"],
    opportunities: ["Improve conversion rate further"],
    lastUpdated: "2024-01-15",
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

      const { container } = render(<CohortBenchmarkCard />);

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

      render(<CohortBenchmarkCard />);

      expect(
        screen.getByText("Unable to load benchmark data")
      ).toBeInTheDocument();
    });

    it("renders error when data is not ok", () => {
      mockUseSWR.mockReturnValue({
        data: { ok: false },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<CohortBenchmarkCard />);

      expect(
        screen.getByText("Unable to load benchmark data")
      ).toBeInTheDocument();
    });
  });

  describe("Success State - Compact Mode", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockBenchmark() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("renders header with industry info", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText("Industry Benchmark")).toBeInTheDocument();
      expect(screen.getByText(/1,250/)).toBeInTheDocument();
      expect(screen.getByText(/E-commerce businesses/)).toBeInTheDocument();
    });

    it("displays overall performance score", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText("72")).toBeInTheDocument();
      expect(screen.getByText("Above Average")).toBeInTheDocument();
    });

    it("displays performance summary", () => {
      render(<CohortBenchmarkCard />);

      expect(
        screen.getByText(/Your performance is above the industry median/)
      ).toBeInTheDocument();
    });

    it("renders metric labels", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText("Click-Through Rate")).toBeInTheDocument();
      expect(screen.getByText("Conversion Rate")).toBeInTheDocument();
      expect(screen.getByText("Cost Per Click")).toBeInTheDocument();
      expect(screen.getByText("Cost Per Acquisition")).toBeInTheDocument();
    });

    it("shows first 4 metrics by default", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText("Click-Through Rate")).toBeInTheDocument();
      expect(screen.getByText("Conversion Rate")).toBeInTheDocument();
      expect(screen.getByText("Cost Per Click")).toBeInTheDocument();
      expect(screen.getByText("Cost Per Acquisition")).toBeInTheDocument();
      // 5th metric should be hidden initially
      expect(screen.queryByText("Return on Ad Spend")).not.toBeInTheDocument();
    });

    it('shows "Show more" button when more than 4 metrics', () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText("Show 1 more metrics")).toBeInTheDocument();
    });

    it('expands to show all metrics when "Show more" is clicked', () => {
      render(<CohortBenchmarkCard />);

      fireEvent.click(screen.getByText("Show 1 more metrics"));

      expect(screen.getByText("Return on Ad Spend")).toBeInTheDocument();
      expect(screen.getByText("Show fewer metrics")).toBeInTheDocument();
    });

    it('collapses metrics when "Show fewer" is clicked', () => {
      render(<CohortBenchmarkCard />);

      // Expand
      fireEvent.click(screen.getByText("Show 1 more metrics"));
      expect(screen.getByText("Return on Ad Spend")).toBeInTheDocument();

      // Collapse
      fireEvent.click(screen.getByText("Show fewer metrics"));
      expect(screen.queryByText("Return on Ad Spend")).not.toBeInTheDocument();
    });
  });

  describe("Strengths and Opportunities", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockBenchmark() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays strengths section", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText("Strengths")).toBeInTheDocument();
      expect(screen.getByText("Strong click-through rate")).toBeInTheDocument();
      expect(screen.getByText("Efficient cost per click")).toBeInTheDocument();
    });

    it("displays opportunities section", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText("Opportunities")).toBeInTheDocument();
      expect(
        screen.getByText("Improve conversion rate further")
      ).toBeInTheDocument();
    });
  });

  describe("Footer", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockBenchmark() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays last updated date", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByText(/Last updated: 2024-01-15/)).toBeInTheDocument();
    });

    it("displays anonymized data disclaimer", () => {
      render(<CohortBenchmarkCard />);

      expect(
        screen.getByText(/Based on anonymized industry data/)
      ).toBeInTheDocument();
    });
  });

  describe("Detailed Display Mode", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockBenchmark() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("renders cards grid in detailed mode", () => {
      const { container } = render(
        <CohortBenchmarkCard displayMode="detailed" />
      );

      // In detailed mode, should use grid layout
      expect(container.querySelector(".grid-cols-2")).toBeInTheDocument();
    });
  });

  describe("Custom className", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockBenchmark() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("applies custom className", () => {
      const { container } = render(
        <CohortBenchmarkCard className="custom-class" />
      );

      expect(container.firstChild).toHaveClass("custom-class");
    });
  });

  describe("Empty Strengths/Opportunities", () => {
    it("does not render strengths section when empty", () => {
      const benchmark = createMockBenchmark();
      benchmark.strengths = [];
      benchmark.opportunities = [];

      mockUseSWR.mockReturnValue({
        data: { ok: true, data: benchmark },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<CohortBenchmarkCard />);

      expect(screen.queryByText("Strengths")).not.toBeInTheDocument();
      expect(screen.queryByText("Opportunities")).not.toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: createMockBenchmark() },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("has proper heading structure", () => {
      render(<CohortBenchmarkCard />);

      expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
        "Industry Benchmark"
      );
    });

    it("has accessible expand/collapse button", () => {
      render(<CohortBenchmarkCard />);

      const expandButton = screen.getByRole("button", {
        name: /Show \d+ more metrics/,
      });
      expect(expandButton).toBeInTheDocument();
    });
  });
});
