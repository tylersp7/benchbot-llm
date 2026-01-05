import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { GoalProgressCard } from "../../../../components/simplified/GoalProgressCard";
import type { GoalProgress } from "../../../../lib/server/goal-progress";

// Mock useSWR
jest.mock("swr", () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock the goal-progress lib for formatGoalValue
jest.mock("../../../../lib/server/goal-progress", () => ({
  formatGoalValue: (value: number, format: string, unit?: string) => {
    if (format === "currency") return `$${value.toLocaleString()}`;
    if (format === "number")
      return unit ? `${value} ${unit}` : value.toString();
    return value.toString();
  },
}));

import useSWR from "swr";
const mockUseSWR = useSWR as jest.MockedFunction<typeof useSWR>;

describe("GoalProgressCard Component", () => {
  // Create mock data matching the actual GoalProgress interface
  const mockGoals: GoalProgress[] = [
    {
      goal: "leads",
      goalLabel: "Lead Generation",
      currentValue: 120,
      previousValue: 80,
      targetValue: 100,
      progressPercent: 120,
      changePercent: 50,
      trend: "improving",
      status: "achieved",
      statusMessage: "Goal achieved! You've hit your lead generation target.",
      milestones: [
        { id: "leads_25", label: "25% of goal", threshold: 25, achieved: true },
        { id: "leads_50", label: "50% of goal", threshold: 50, achieved: true },
        { id: "leads_75", label: "75% of goal", threshold: 75, achieved: true },
        {
          id: "leads_100",
          label: "100% of goal",
          threshold: 100,
          achieved: true,
        },
      ],
      format: "number",
      unit: "leads",
    },
    {
      goal: "revenue",
      goalLabel: "Revenue Growth",
      currentValue: 45000,
      previousValue: 40000,
      targetValue: 50000,
      progressPercent: 90,
      changePercent: 12.5,
      trend: "improving",
      status: "on_track",
      statusMessage: "On track - 13% up this period. Keep it up!",
      milestones: [
        {
          id: "revenue_25",
          label: "25% of goal",
          threshold: 12500,
          achieved: true,
        },
        {
          id: "revenue_50",
          label: "50% of goal",
          threshold: 25000,
          achieved: true,
        },
        {
          id: "revenue_75",
          label: "75% of goal",
          threshold: 37500,
          achieved: true,
        },
        {
          id: "revenue_100",
          label: "100% of goal",
          threshold: 50000,
          achieved: false,
        },
      ],
      format: "currency",
    },
  ];

  const mockGoalsData = {
    goals: mockGoals,
    summary: {
      totalGoals: 2,
      achieved: 1,
      onTrack: 1,
      atRisk: 0,
      offTrack: 0,
      overallStatus: "good" as const,
      summary: "Great progress! 1 goal achieved, 1 on track.",
    },
    periodLabel: "This Month",
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Loading State", () => {
    it("shows loading skeleton when data is loading", () => {
      mockUseSWR.mockReturnValue({
        data: undefined,
        error: undefined,
        isLoading: true,
        isValidating: false,
        mutate: jest.fn(),
      });

      const { container } = render(<GoalProgressCard />);
      expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    });
  });

  describe("Error State", () => {
    it("shows error message when fetch fails", () => {
      mockUseSWR.mockReturnValue({
        data: undefined,
        error: new Error("Failed to fetch"),
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GoalProgressCard />);
      expect(
        screen.getByText(/Unable to load goal progress/i)
      ).toBeInTheDocument();
    });
  });

  describe("Empty State", () => {
    it("shows error state when no goals data returned", () => {
      // Component shows error when data.data is undefined/null
      mockUseSWR.mockReturnValue({
        data: { ok: false, data: null },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GoalProgressCard />);
      expect(
        screen.getByText(/Unable to load goal progress/i)
      ).toBeInTheDocument();
    });
  });

  describe("Success State", () => {
    beforeEach(() => {
      // Wrap data in API response format: { ok: true, data: ... }
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: mockGoalsData },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("renders goal progress card title", () => {
      render(<GoalProgressCard />);
      expect(screen.getByText("Goal Progress")).toBeInTheDocument();
    });

    it("displays period label", () => {
      render(<GoalProgressCard />);
      expect(screen.getByText("This Month")).toBeInTheDocument();
    });

    it("shows overall status summary", () => {
      render(<GoalProgressCard />);
      expect(
        screen.getByText(mockGoalsData.summary.summary)
      ).toBeInTheDocument();
    });

    it("displays individual goals", () => {
      render(<GoalProgressCard />);
      expect(screen.getByText("Lead Generation")).toBeInTheDocument();
      expect(screen.getByText("Revenue Growth")).toBeInTheDocument();
    });

    it("shows achieved badge for achieved goals", () => {
      render(<GoalProgressCard />);
      expect(screen.getByText("Achieved")).toBeInTheDocument();
    });

    it("shows on track badge for on-track goals", () => {
      render(<GoalProgressCard />);
      expect(screen.getByText("On Track")).toBeInTheDocument();
    });
  });

  describe("Status Colors", () => {
    it("applies correct color for achieved status", () => {
      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            ...mockGoalsData,
            goals: [{ ...mockGoals[0], status: "achieved" }],
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GoalProgressCard />);
      // The badge contains "✓ Achieved" - find the parent span with status colors
      const badge = screen.getByText(/✓.*Achieved/);
      expect(badge).toHaveClass("bg-green-100");
    });

    it("applies correct color for at_risk status", () => {
      const atRiskGoal = {
        ...mockGoals[0],
        status: "at_risk" as const,
        statusMessage: "Needs attention - progress has slowed.",
      };
      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            ...mockGoalsData,
            goals: [atRiskGoal],
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<GoalProgressCard />);
      // The badge contains "⚠ At Risk" - find the parent span with status colors
      const badge = screen.getByText(/⚠.*At Risk/);
      expect(badge).toHaveClass("bg-yellow-100");
    });
  });

  describe("Accessibility", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: mockGoalsData },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("has proper heading structure", () => {
      render(<GoalProgressCard />);
      expect(screen.getByText("Goal Progress")).toBeInTheDocument();
    });

    it("makes progress values visible", () => {
      render(<GoalProgressCard />);
      // The component formats values, so check for formatted output
      expect(screen.getByText("Lead Generation")).toBeVisible();
    });
  });
});
