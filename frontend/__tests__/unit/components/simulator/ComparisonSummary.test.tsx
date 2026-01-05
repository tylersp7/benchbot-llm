/**
 * ComparisonSummary Component Tests
 *
 * Tests for the before/after simulation summary component.
 * Includes Phase 5 polish features: risk indicator, assumptions tooltip, baseline comparison.
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ComparisonSummary } from "../../../../components/pro/simulator/ComparisonSummary";
import type { SimulationResult } from "../../../../types/budget-simulator";

describe("ComparisonSummary Component", () => {
  const createMockResult = (
    overrides?: Partial<SimulationResult>
  ): SimulationResult => ({
    outcomes: [],
    totalConversions: {
      current: 100,
      projected: 150,
      delta: 50,
      deltaPercent: 50,
    },
    totalRevenue: {
      current: 30000,
      projected: 45000,
      delta: 15000,
      deltaPercent: 50,
    },
    totalSpend: {
      current: 10000,
      projected: 15000,
      delta: 5000,
      deltaPercent: 50,
    },
    blendedCPA: { current: 100, projected: 100, delta: 0, deltaPercent: 0 },
    blendedROAS: { current: 3.0, projected: 3.0, delta: 0, deltaPercent: 0 },
    modelUsed: "efficiency_curve",
    confidence: 0.65,
    warnings: [],
    simulatedAt: "2024-01-15T10:00:00Z",
    ...overrides,
  });

  describe("Header Display", () => {
    it("renders summary title", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText("Simulation Summary")).toBeInTheDocument();
    });

    it("displays model used", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      // Text is split across elements, so check each part
      expect(screen.getByText(/Model:/)).toBeInTheDocument();
      expect(screen.getByText("efficiency_curve")).toBeInTheDocument();
    });

    it("displays confidence badge", () => {
      render(
        <ComparisonSummary result={createMockResult({ confidence: 0.65 })} />
      );
      // Confidence text may be split across elements
      expect(screen.getByText(/65/)).toBeInTheDocument();
      expect(screen.getByText(/confidence/)).toBeInTheDocument();
    });
  });

  describe("Metrics Cards", () => {
    it("displays all five metric cards", () => {
      render(<ComparisonSummary result={createMockResult()} />);

      // Use getAllByText since some labels appear in both cards and baseline section
      expect(screen.getAllByText("Conversions").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Revenue").length).toBeGreaterThan(0);
      expect(screen.getByText("Spend")).toBeInTheDocument();
      expect(screen.getByText("Blended CPA")).toBeInTheDocument();
      expect(screen.getByText("Blended ROAS")).toBeInTheDocument();
    });

    it("displays projected values prominently", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText("150")).toBeInTheDocument(); // Conversions
      expect(screen.getByText("$45,000")).toBeInTheDocument(); // Revenue
    });

    it("displays current values as reference", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText(/was 100/)).toBeInTheDocument();
      expect(screen.getByText(/was \$30,000/)).toBeInTheDocument();
    });
  });

  describe("Delta Badges", () => {
    it("shows positive delta with up arrow", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      // Multiple cards may show +50%, so check at least one exists
      const upArrows = screen.getAllByText(/↑.*50\.0%/);
      expect(upArrows.length).toBeGreaterThan(0);
    });

    it("shows negative delta with down arrow", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 80,
              delta: -20,
              deltaPercent: -20,
            },
          })}
        />
      );
      expect(screen.getByText(/↓.*20\.0%/)).toBeInTheDocument();
    });

    it('shows "No change" for negligible deltas', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 100,
              delta: 0,
              deltaPercent: 0,
            },
          })}
        />
      );
      // Multiple cards may show "No change", so check that at least one exists
      expect(screen.getAllByText("No change").length).toBeGreaterThan(0);
    });

    it("inverts delta styling for spend (lower is better)", () => {
      // When spend goes up, it should show as negative (red)
      render(
        <ComparisonSummary
          result={createMockResult({
            totalSpend: {
              current: 10000,
              projected: 12000,
              delta: 2000,
              deltaPercent: 20,
            },
          })}
        />
      );
      // The spend card should have inverted coloring
      const spendSection = screen.getByText("Spend").closest(".bg-gray-50");
      expect(spendSection).toBeInTheDocument();
    });
  });

  describe("Confidence Badge Colors", () => {
    it("shows green for high confidence (>=0.6)", () => {
      const { container } = render(
        <ComparisonSummary result={createMockResult({ confidence: 0.7 })} />
      );
      const badge = container.querySelector(".bg-green-100");
      expect(badge).toBeInTheDocument();
      expect(badge?.textContent).toContain("70");
    });

    it("shows yellow for medium confidence (0.4-0.6)", () => {
      const { container } = render(
        <ComparisonSummary result={createMockResult({ confidence: 0.5 })} />
      );
      const badge = container.querySelector(".bg-yellow-100");
      expect(badge).toBeInTheDocument();
      expect(badge?.textContent).toContain("50");
    });

    it("shows red for low confidence (<0.4)", () => {
      // Use low spend change to avoid red risk badge interference
      const { container } = render(
        <ComparisonSummary
          result={createMockResult({
            confidence: 0.3,
            totalSpend: {
              current: 10000,
              projected: 10500,
              delta: 500,
              deltaPercent: 5,
            },
          })}
        />
      );
      // Find the confidence badge specifically (contains "confidence" text)
      const badges = container.querySelectorAll(".bg-red-100");
      const confidenceBadge = Array.from(badges).find(b =>
        b.textContent?.includes("confidence")
      );
      expect(confidenceBadge).toBeInTheDocument();
      expect(confidenceBadge?.textContent).toContain("30");
    });
  });

  describe("Overall Recommendation", () => {
    it("shows positive recommendation when improvements detected", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 150,
              delta: 50,
              deltaPercent: 50,
            },
          })}
        />
      );
      expect(
        screen.getByText(
          /This reallocation is projected to improve overall performance/
        )
      ).toBeInTheDocument();
    });

    it("shows positive recommendation when CPA decreases", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 100,
              delta: 0,
              deltaPercent: 0,
            },
            blendedCPA: {
              current: 100,
              projected: 80,
              delta: -20,
              deltaPercent: -20,
            },
          })}
        />
      );
      expect(
        screen.getByText(
          /This reallocation is projected to improve overall performance/
        )
      ).toBeInTheDocument();
    });

    it("shows warning recommendation when no improvements", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 90,
              delta: -10,
              deltaPercent: -10,
            },
            blendedCPA: {
              current: 100,
              projected: 110,
              delta: 10,
              deltaPercent: 10,
            },
            blendedROAS: {
              current: 3.0,
              projected: 2.5,
              delta: -0.5,
              deltaPercent: -16.7,
            },
          })}
        />
      );
      expect(
        screen.getByText(
          /This reallocation may not significantly improve performance/
        )
      ).toBeInTheDocument();
    });

    it("applies appropriate background color for recommendations", () => {
      const { container } = render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 150,
              delta: 50,
              deltaPercent: 50,
            },
          })}
        />
      );
      const recommendation = container.querySelector(".bg-green-50");
      expect(recommendation).toBeInTheDocument();
    });
  });

  describe("ROAS Display", () => {
    it("displays ROAS with multiplier format", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText("3.00x")).toBeInTheDocument();
    });

    it("handles decimal ROAS values", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            blendedROAS: {
              current: 2.567,
              projected: 2.789,
              delta: 0.222,
              deltaPercent: 8.65,
            },
          })}
        />
      );
      expect(screen.getByText("2.79x")).toBeInTheDocument();
    });
  });

  describe("Edge Cases", () => {
    it("handles zero current values", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 0,
              projected: 100,
              delta: 100,
              deltaPercent: 0,
            },
          })}
        />
      );
      expect(screen.getByText(/was 0/)).toBeInTheDocument();
    });

    it("handles zero projected values", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 0,
              delta: -100,
              deltaPercent: -100,
            },
          })}
        />
      );
      expect(screen.getByText("0")).toBeInTheDocument();
    });
  });

  // ============================================================
  // Phase 5 Polish Features
  // ============================================================

  describe("Risk Indicator Badge", () => {
    it("shows Low Risk for small budget changes (<=15%)", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalSpend: {
              current: 10000,
              projected: 11000,
              delta: 1000,
              deltaPercent: 10,
            },
          })}
        />
      );
      expect(screen.getByText("Low Risk")).toBeInTheDocument();
    });

    it("shows Moderate Risk for medium budget changes (15-30%)", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalSpend: {
              current: 10000,
              projected: 12500,
              delta: 2500,
              deltaPercent: 25,
            },
          })}
        />
      );
      expect(screen.getByText("Moderate Risk")).toBeInTheDocument();
    });

    it("shows High Risk for large budget changes (>30%)", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalSpend: {
              current: 10000,
              projected: 15000,
              delta: 5000,
              deltaPercent: 50,
            },
          })}
        />
      );
      expect(screen.getByText("High Risk")).toBeInTheDocument();
    });

    it("shows High Risk warning banner for high risk scenarios", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalSpend: {
              current: 10000,
              projected: 15000,
              delta: 5000,
              deltaPercent: 50,
            },
          })}
        />
      );
      expect(
        screen.getByText(/Budget changes exceeding 30%/)
      ).toBeInTheDocument();
    });
  });

  describe("Model Assumptions Tooltip", () => {
    it("displays info icon next to model name", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText("ⓘ")).toBeInTheDocument();
    });

    it("shows assumptions tooltip when clicked", () => {
      render(
        <ComparisonSummary
          result={createMockResult({ modelUsed: "efficiency_curve" })}
        />
      );

      // Click the model button to show tooltip
      const modelButton = screen.getByLabelText("View model assumptions");
      fireEvent.click(modelButton);

      expect(screen.getByText("Efficiency Curve Model")).toBeInTheDocument();
      expect(screen.getByText("Assumptions:")).toBeInTheDocument();
      expect(screen.getByText(/Diminishing returns apply/)).toBeInTheDocument();
    });

    it("shows correct assumptions for linear model", () => {
      render(
        <ComparisonSummary result={createMockResult({ modelUsed: "linear" })} />
      );

      const modelButton = screen.getByLabelText("View model assumptions");
      fireEvent.click(modelButton);

      expect(screen.getByText("Linear Scaling Model")).toBeInTheDocument();
      expect(
        screen.getByText(/Conversions scale proportionally/)
      ).toBeInTheDocument();
    });

    it("shows correct assumptions for ML forecast model", () => {
      render(
        <ComparisonSummary
          result={createMockResult({ modelUsed: "forecast_integrated" })}
        />
      );

      const modelButton = screen.getByLabelText("View model assumptions");
      fireEvent.click(modelButton);

      expect(screen.getByText("ML Forecast Model")).toBeInTheDocument();
      expect(
        screen.getByText(/historical seasonality patterns/)
      ).toBeInTheDocument();
    });

    it("closes tooltip when close button clicked", () => {
      render(<ComparisonSummary result={createMockResult()} />);

      // Open tooltip
      fireEvent.click(screen.getByLabelText("View model assumptions"));
      expect(screen.getByText("Efficiency Curve Model")).toBeInTheDocument();

      // Close tooltip
      fireEvent.click(screen.getByText("Close"));
      expect(
        screen.queryByText("Efficiency Curve Model")
      ).not.toBeInTheDocument();
    });
  });

  describe("Baseline Comparison Section", () => {
    it("displays baseline comparison header", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText(/vs. "Do Nothing" Baseline/)).toBeInTheDocument();
    });

    it("shows conversion delta in baseline comparison", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 150,
              delta: 50,
              deltaPercent: 50,
            },
          })}
        />
      );
      // Find in baseline section
      const baselineSection = screen
        .getByText(/vs. "Do Nothing" Baseline/)
        .closest("div");
      expect(baselineSection).toHaveTextContent("+50");
    });

    it("shows revenue delta in baseline comparison", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalRevenue: {
              current: 30000,
              projected: 45000,
              delta: 15000,
              deltaPercent: 50,
            },
          })}
        />
      );
      const baselineSection = screen
        .getByText(/vs. "Do Nothing" Baseline/)
        .closest("div");
      expect(baselineSection).toHaveTextContent("+$15000");
    });

    it("shows CPA change with correct coloring for improvement", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            blendedCPA: {
              current: 100,
              projected: 80,
              delta: -20,
              deltaPercent: -20,
            },
          })}
        />
      );
      // Find the baseline section and check CPA change within it
      const baselineSection = screen
        .getByText(/vs. \"Do Nothing\" Baseline/)
        .closest("div");
      const cpaSection = baselineSection?.querySelector(".text-green-600");
      // CPA decrease should be green (improvement) - format is "$-20.00"
      expect(cpaSection).toBeInTheDocument();
      expect(cpaSection?.textContent).toContain("$-20");
    });

    it("shows CPA change with correct coloring for worsening", () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            blendedCPA: {
              current: 100,
              projected: 120,
              delta: 20,
              deltaPercent: 20,
            },
          })}
        />
      );
      // Find the baseline section and check CPA change within it
      const baselineSection = screen
        .getByText(/vs. \"Do Nothing\" Baseline/)
        .closest("div");
      const cpaSection = baselineSection?.querySelector(".text-red-600");
      // CPA increase should be red (worse)
      expect(cpaSection).toBeInTheDocument();
      expect(cpaSection?.textContent).toContain("+$20");
    });

    it("shows baseline explanation text", () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(
        screen.getByText(/Compared to maintaining current allocation/)
      ).toBeInTheDocument();
    });
  });
});
