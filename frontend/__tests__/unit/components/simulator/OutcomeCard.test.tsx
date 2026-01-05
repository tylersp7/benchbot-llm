/**
 * OutcomeCard Component Tests
 *
 * Tests for the projected outcome display component.
 */

import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { OutcomeCard } from "../../../../components/pro/simulator/OutcomeCard";
import type { ProjectedOutcome } from "../../../../types/budget-simulator";

describe("OutcomeCard Component", () => {
  const createMockOutcome = (
    overrides?: Partial<ProjectedOutcome>
  ): ProjectedOutcome => ({
    platform: "google_ads",
    projectedConversions: 150,
    projectedCPA: 100,
    projectedROAS: 3.0,
    projectedRevenue: 45000,
    confidence: 0.65,
    deltaConversions: 50,
    deltaCPA: -10,
    deltaROAS: 0.5,
    deltaConversionsPercent: 50,
    warnings: [],
    ...overrides,
  });

  describe("Platform Display", () => {
    it("renders platform name correctly formatted", () => {
      render(<OutcomeCard outcome={createMockOutcome()} />);
      expect(screen.getByText("Google")).toBeInTheDocument();
    });

    it("displays platform icon", () => {
      render(<OutcomeCard outcome={createMockOutcome()} />);
      expect(screen.getByText("🔍")).toBeInTheDocument();
    });

    it("formats different platforms correctly", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({ platform: "linkedin_ads" })}
        />
      );
      expect(screen.getByText("Linkedin")).toBeInTheDocument();
      expect(screen.getByText("💼")).toBeInTheDocument();
    });
  });

  describe("Metrics Display", () => {
    it("displays projected conversions", () => {
      render(<OutcomeCard outcome={createMockOutcome()} />);
      expect(screen.getByText("Conversions")).toBeInTheDocument();
      expect(screen.getByText("150")).toBeInTheDocument();
    });

    it("displays projected CPA with currency formatting", () => {
      render(<OutcomeCard outcome={createMockOutcome()} />);
      expect(screen.getByText("CPA")).toBeInTheDocument();
      // Component may format as $100 or $100.00
      expect(screen.getByText(/\$100/)).toBeInTheDocument();
    });

    it("displays projected ROAS with multiplier", () => {
      render(<OutcomeCard outcome={createMockOutcome()} />);
      expect(screen.getByText("ROAS")).toBeInTheDocument();
      expect(screen.getByText("3.00x")).toBeInTheDocument();
    });
  });

  describe("Confidence Indicator", () => {
    it("shows green badge for high confidence (>=0.7)", () => {
      render(<OutcomeCard outcome={createMockOutcome({ confidence: 0.75 })} />);
      const badge = screen.getByText(/75% conf/);
      expect(badge).toHaveClass("bg-green-100");
    });

    it("shows yellow badge for medium confidence (0.5-0.7)", () => {
      render(<OutcomeCard outcome={createMockOutcome({ confidence: 0.6 })} />);
      const badge = screen.getByText(/60% conf/);
      expect(badge).toHaveClass("bg-yellow-100");
    });

    it("shows red badge for low confidence (<0.5)", () => {
      render(<OutcomeCard outcome={createMockOutcome({ confidence: 0.3 })} />);
      const badge = screen.getByText(/30% conf/);
      expect(badge).toHaveClass("bg-red-100");
    });
  });

  describe("Delta Badges", () => {
    it("shows positive delta badge for conversion increase", () => {
      render(
        <OutcomeCard outcome={createMockOutcome({ deltaConversions: 50 })} />
      );
      expect(screen.getByText("+50.0%")).toBeInTheDocument();
    });

    it("shows negative delta badge for conversion decrease", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({
            deltaConversions: -25,
            deltaConversionsPercent: -25,
          })}
        />
      );
      // Note: The component shows the value without percentage for deltas without explicit percent
      expect(screen.getByText(/-25/)).toBeInTheDocument();
    });

    it("applies inverted styling for CPA (lower is better)", () => {
      const { container } = render(
        <OutcomeCard outcome={createMockOutcome({ deltaCPA: -10 })} />
      );
      // CPA decrease should show as positive (green)
      const cpaBadge = container.querySelector(".bg-green-100");
      expect(cpaBadge).toBeInTheDocument();
    });

    it("does not show badge for negligible changes", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({
            deltaConversions: 0.001,
            deltaConversionsPercent: 0.001,
          })}
        />
      );
      // Should not render a badge for such small changes
      expect(screen.queryByText(/\+0\.001/)).not.toBeInTheDocument();
    });
  });

  describe("Warnings", () => {
    it("displays warnings when present", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({
            warnings: [
              "Large budget increase may see 30% efficiency reduction",
            ],
          })}
        />
      );
      expect(
        screen.getByText(
          /Large budget increase may see 30% efficiency reduction/
        )
      ).toBeInTheDocument();
    });

    it("displays warning icon", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({
            warnings: ["Test warning"],
          })}
        />
      );
      expect(screen.getByText(/⚠️/)).toBeInTheDocument();
    });

    it("displays multiple warnings", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({
            warnings: ["Warning 1", "Warning 2"],
          })}
        />
      );
      expect(screen.getByText(/Warning 1/)).toBeInTheDocument();
      expect(screen.getByText(/Warning 2/)).toBeInTheDocument();
    });

    it("does not show warning section when no warnings", () => {
      render(<OutcomeCard outcome={createMockOutcome({ warnings: [] })} />);
      // No warning icon should appear when warnings array is empty
      expect(screen.queryByText(/⚠️/)).not.toBeInTheDocument();
    });
  });

  describe("Edge Cases", () => {
    it("handles zero conversions", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({
            projectedConversions: 0,
            projectedCPA: 0,
          })}
        />
      );
      expect(screen.getByText("0")).toBeInTheDocument();
    });

    it("handles unknown platform gracefully", () => {
      render(
        <OutcomeCard
          outcome={createMockOutcome({ platform: "unknown_platform" })}
        />
      );
      expect(screen.getByText("Unknown Platform")).toBeInTheDocument();
      expect(screen.getByText("📊")).toBeInTheDocument(); // Default icon
    });
  });
});
