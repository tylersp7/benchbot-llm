import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SmartAlertsCard } from "../../../../components/simplified/SmartAlertsCard";

// Mock useSWR
jest.mock("swr", () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock the smart-alerts lib functions
jest.mock("../../../../lib/server/smart-alerts", () => ({
  getAlertIcon: (severity: string) => {
    const icons: Record<string, string> = {
      critical: "🚨",
      warning: "⚠️",
      positive: "✨",
      info: "ℹ️",
    };
    return icons[severity] || "ℹ️";
  },
  getAlertColors: (severity: string) => ({
    bg: `bg-${severity === "critical" ? "red" : severity === "warning" ? "yellow" : severity === "positive" ? "green" : "blue"}-50`,
    border: `border-${severity === "critical" ? "red" : severity === "warning" ? "yellow" : severity === "positive" ? "green" : "blue"}-200`,
    text: `text-${severity === "critical" ? "red" : severity === "warning" ? "yellow" : severity === "positive" ? "green" : "blue"}-800`,
    icon: `text-${severity === "critical" ? "red" : severity === "warning" ? "yellow" : severity === "positive" ? "green" : "blue"}-600`,
  }),
  getCategoryLabel: (category: string) => {
    const labels: Record<string, string> = {
      forecast: "Forecast",
      goal_progress: "Goal Progress",
      external_signal: "Market Signal",
      opportunity: "Opportunity",
      anomaly: "Anomaly",
    };
    return labels[category] || category;
  },
}));

import useSWR from "swr";
const mockUseSWR = useSWR as jest.MockedFunction<typeof useSWR>;

describe("SmartAlertsCard Component", () => {
  // Create mock data matching the actual SmartAlert interface
  const mockAlertsData = {
    alerts: [
      {
        id: "forecast_leads_2024-01-15",
        category: "forecast" as const,
        severity: "warning" as const,
        title: "Leads expected to drop",
        message: "Based on current trends, leads may decrease by 15% next week",
        createdAt: new Date().toISOString(),
        action: {
          label: "Review campaign targeting",
          type: "link" as const,
          href: "/dashboard#recommendations",
        },
        context: {
          metric: "leads",
          changePercent: -15,
        },
      },
      {
        id: "opportunity_season_2024-01-15",
        category: "opportunity" as const,
        severity: "positive" as const,
        title: "Peak season approaching",
        message: "Holiday season typically brings 30% more traffic",
        createdAt: new Date().toISOString(),
        action: {
          label: "Increase budget",
          type: "button" as const,
        },
        context: {
          metric: "traffic",
          changePercent: 30,
        },
      },
    ],
    summary: {
      total: 2,
      critical: 0,
      warnings: 1,
      opportunities: 1,
      overallStatus: "attention" as const,
      headline: "1 area to review",
    },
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

      const { container } = render(<SmartAlertsCard />);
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

      render(<SmartAlertsCard />);
      expect(screen.getByText(/Unable to load alerts/i)).toBeInTheDocument();
    });
  });

  describe("Empty State", () => {
    it("shows healthy status when no alerts", () => {
      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            alerts: [],
            summary: {
              total: 0,
              critical: 0,
              warnings: 0,
              opportunities: 0,
              overallStatus: "healthy",
              headline: "All systems performing well",
            },
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<SmartAlertsCard />);
      // When there are no alerts, the component shows "All Clear" message
      expect(screen.getByText(/All Clear/i)).toBeInTheDocument();
    });
  });

  describe("Success State", () => {
    beforeEach(() => {
      // Wrap data in API response format: { ok: true, data: ... }
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: mockAlertsData },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("renders smart alerts card title", () => {
      render(<SmartAlertsCard />);
      expect(screen.getByText("Smart Alerts")).toBeInTheDocument();
    });

    it("displays headline summary", () => {
      render(<SmartAlertsCard />);
      expect(
        screen.getByText(mockAlertsData.summary.headline)
      ).toBeInTheDocument();
    });

    it("displays individual alerts", () => {
      render(<SmartAlertsCard />);
      expect(screen.getByText("Leads expected to drop")).toBeInTheDocument();
      expect(screen.getByText("Peak season approaching")).toBeInTheDocument();
    });

    it("shows alert messages", () => {
      render(<SmartAlertsCard />);
      expect(
        screen.getByText(/leads may decrease by 15%/i)
      ).toBeInTheDocument();
    });

    it("shows action labels for alerts with actions", () => {
      render(<SmartAlertsCard />);
      expect(screen.getByText(/Review campaign targeting/)).toBeInTheDocument();
    });
  });

  describe("Status Indicators", () => {
    it("shows attention status styling", () => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: mockAlertsData },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<SmartAlertsCard />);
      // Should show the attention icon (⚡) based on STATUS_CONFIG in component
      expect(screen.getByText("⚡")).toBeInTheDocument();
    });

    it("shows critical status styling when critical alerts exist", () => {
      mockUseSWR.mockReturnValue({
        data: {
          ok: true,
          data: {
            alerts: [
              {
                id: "critical-budget-2024-01-15",
                category: "forecast" as const,
                severity: "critical" as const,
                title: "Urgent: Budget depleted",
                message: "Your daily budget has been exhausted",
                createdAt: new Date().toISOString(),
              },
            ],
            summary: {
              total: 1,
              critical: 1,
              warnings: 0,
              opportunities: 0,
              overallStatus: "critical" as const,
              headline: "1 issue needs immediate attention",
            },
          },
        },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });

      render(<SmartAlertsCard />);
      // There are multiple 🚨 icons (one in header, one in alert item)
      const criticalIcons = screen.getAllByText("🚨");
      expect(criticalIcons.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("Alert Categories", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: mockAlertsData },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("displays category labels", () => {
      render(<SmartAlertsCard />);
      expect(screen.getByText("Forecast")).toBeInTheDocument();
      expect(screen.getByText("Opportunity")).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    beforeEach(() => {
      mockUseSWR.mockReturnValue({
        data: { ok: true, data: mockAlertsData },
        error: undefined,
        isLoading: false,
        isValidating: false,
        mutate: jest.fn(),
      });
    });

    it("has proper heading structure", () => {
      render(<SmartAlertsCard />);
      expect(screen.getByText("Smart Alerts")).toBeInTheDocument();
    });

    it("makes alert content visible", () => {
      render(<SmartAlertsCard />);
      expect(screen.getByText("Leads expected to drop")).toBeVisible();
    });
  });
});
