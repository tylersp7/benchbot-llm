/**
 * Unit Tests for DisclaimerCallout Component (Spec #4)
 *
 * REASONING:
 * Tests disclaimer rendering, styling, accessibility, and conditional display
 * to ensure professional messaging across all report states.
 *
 * TEST COVERAGE:
 * - Component rendering and display
 * - Style variants (info/caution/muted)
 * - Accessibility (ARIA labels, roles, semantic HTML)
 * - Conditional rendering based on show flag
 * - Icon and color selection
 */

import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import DisclaimerCallout from "../../../components/DisclaimerCallout";
import type { DisclaimerBlock } from "../../../lib/report-dto";

describe("DisclaimerCallout Component", () => {
  const mockDisclaimerInfo: DisclaimerBlock = {
    id: "forecasts_are_projections",
    title: "Forecasts are projections",
    body: "FunnelLIFT AI uses historical performance and current trends to project likely outcomes.",
    style: "info",
    show: true,
  };

  const mockDisclaimerCaution: DisclaimerBlock = {
    id: "data_readiness",
    title: "Data readiness affects reliability",
    body: "Insufficient samples this period. Derived metrics are temporarily unavailable.",
    style: "caution",
    show: true,
  };

  const mockDisclaimerMuted: DisclaimerBlock = {
    id: "methodology_summary",
    title: "How this is calculated",
    body: "Key rates use stabilized formulas with minimum-sample rules.",
    style: "muted",
    show: true,
  };

  describe("Basic Rendering", () => {
    it("should render disclaimer with title and body", () => {
      render(<DisclaimerCallout disclaimer={mockDisclaimerInfo} />);
      expect(screen.getByText("Forecasts are projections")).toBeInTheDocument();
      expect(
        screen.getByText(/FunnelLIFT AI uses historical performance/)
      ).toBeInTheDocument();
    });

    it("should not render when show is false", () => {
      const hiddenDisclaimer = { ...mockDisclaimerInfo, show: false };
      const { container } = render(
        <DisclaimerCallout disclaimer={hiddenDisclaimer} />
      );
      expect(container.firstChild).toBeNull();
    });

    it("should render when show is undefined (defaults to true)", () => {
      const { show, ...disclaimerWithoutShow } = mockDisclaimerInfo;
      render(
        <DisclaimerCallout
          disclaimer={disclaimerWithoutShow as DisclaimerBlock}
        />
      );
      expect(screen.getByText("Forecasts are projections")).toBeInTheDocument();
    });

    it("should render when show is explicitly true", () => {
      render(<DisclaimerCallout disclaimer={mockDisclaimerInfo} />);
      expect(screen.getByText("Forecasts are projections")).toBeInTheDocument();
    });
  });

  describe("Style Variants", () => {
    it("should apply info styling for info style", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("bg-blue-50");
      expect(callout).toHaveClass("border-blue-200");
      expect(callout).toHaveClass("text-blue-900");
    });

    it("should apply caution styling for caution style", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerCaution} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("bg-yellow-50");
      expect(callout).toHaveClass("border-yellow-200");
      expect(callout).toHaveClass("text-yellow-900");
    });

    it("should apply muted styling for muted style", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerMuted} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("bg-gray-50");
      expect(callout).toHaveClass("border-gray-200");
      expect(callout).toHaveClass("text-gray-700");
    });

    it("should default to info styling for invalid style", () => {
      const invalidStyleDisclaimer = {
        ...mockDisclaimerInfo,
        style: "invalid" as any,
      };
      const { container } = render(
        <DisclaimerCallout disclaimer={invalidStyleDisclaimer} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("bg-blue-50");
    });
  });

  describe("Icons", () => {
    it("should display info icon for info style", () => {
      render(<DisclaimerCallout disclaimer={mockDisclaimerInfo} />);
      expect(screen.getByText("ⓘ")).toBeInTheDocument();
    });

    it("should display warning icon for caution style", () => {
      render(<DisclaimerCallout disclaimer={mockDisclaimerCaution} />);
      expect(screen.getByText("⚠")).toBeInTheDocument();
    });

    it("should display clipboard icon for muted style", () => {
      render(<DisclaimerCallout disclaimer={mockDisclaimerMuted} />);
      expect(screen.getByText("📋")).toBeInTheDocument();
    });

    it("should hide icon from screen readers with aria-hidden", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const icon = container.querySelector('[aria-hidden="true"]');
      expect(icon).toBeInTheDocument();
      expect(icon).toHaveTextContent("ⓘ");
    });
  });

  describe("Accessibility", () => {
    it('should have role="alert" for screen readers', () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const alert = container.querySelector('[role="alert"]');
      expect(alert).toBeInTheDocument();
    });

    it("should have aria-labelledby pointing to title", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const callout = container.querySelector("[aria-labelledby]");
      expect(callout).toHaveAttribute(
        "aria-labelledby",
        "disclaimer-forecasts_are_projections-title"
      );
    });

    it("should have title with matching id for aria-labelledby", () => {
      render(<DisclaimerCallout disclaimer={mockDisclaimerInfo} />);
      const title = screen.getByText("Forecasts are projections");
      expect(title).toHaveAttribute(
        "id",
        "disclaimer-forecasts_are_projections-title"
      );
    });

    it("should have semantic HTML structure", () => {
      render(<DisclaimerCallout disclaimer={mockDisclaimerInfo} />);
      const title = screen.getByText("Forecasts are projections");
      expect(title.tagName).toBe("H3");
    });

    it("should have proper text hierarchy", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const title = container.querySelector("h3");
      const body = container.querySelector("p");
      expect(title).toBeInTheDocument();
      expect(body).toBeInTheDocument();
    });
  });

  describe("Content Display", () => {
    it("should display long body text correctly", () => {
      const longBodyDisclaimer: DisclaimerBlock = {
        id: "test",
        title: "Test Title",
        body: "This is a very long disclaimer body that should wrap properly and display all content without truncation or issues. It contains multiple sentences to test text wrapping and display.",
        style: "info",
        show: true,
      };
      render(<DisclaimerCallout disclaimer={longBodyDisclaimer} />);
      expect(
        screen.getByText(/This is a very long disclaimer body/)
      ).toBeInTheDocument();
    });

    it("should handle special characters in title", () => {
      const specialCharDisclaimer: DisclaimerBlock = {
        id: "test",
        title: "Data & Metrics™",
        body: "Test body",
        style: "info",
        show: true,
      };
      render(<DisclaimerCallout disclaimer={specialCharDisclaimer} />);
      expect(screen.getByText("Data & Metrics™")).toBeInTheDocument();
    });

    it("should handle special characters in body", () => {
      const specialCharDisclaimer: DisclaimerBlock = {
        id: "test",
        title: "Test",
        body: 'Values ≥ 80% indicate high confidence. Use "caution" when < 50%.',
        style: "info",
        show: true,
      };
      render(<DisclaimerCallout disclaimer={specialCharDisclaimer} />);
      expect(screen.getByText(/Values ≥ 80%/)).toBeInTheDocument();
    });
  });

  describe("Layout and Styling", () => {
    it("should have border-left-4 for visual emphasis", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("border-l-4");
    });

    it("should have padding for readability", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("p-4");
    });

    it("should have margin bottom for spacing", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("mb-4");
    });

    it("should have rounded corners", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const callout = container.firstChild as HTMLElement;
      expect(callout).toHaveClass("rounded");
    });

    it("should use flex layout for icon and content", () => {
      const { container } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      const flexContainer = container.querySelector(".flex");
      expect(flexContainer).toBeInTheDocument();
      expect(flexContainer).toHaveClass("items-start");
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty title gracefully", () => {
      const emptyTitleDisclaimer: DisclaimerBlock = {
        id: "test",
        title: "",
        body: "Test body",
        style: "info",
        show: true,
      };
      const { container } = render(
        <DisclaimerCallout disclaimer={emptyTitleDisclaimer} />
      );
      expect(container.firstChild).toBeInTheDocument();
    });

    it("should handle empty body gracefully", () => {
      const emptyBodyDisclaimer: DisclaimerBlock = {
        id: "test",
        title: "Test title",
        body: "",
        style: "info",
        show: true,
      };
      const { container } = render(
        <DisclaimerCallout disclaimer={emptyBodyDisclaimer} />
      );
      expect(container.firstChild).toBeInTheDocument();
    });

    it("should handle missing style gracefully", () => {
      const noStyleDisclaimer: DisclaimerBlock = {
        id: "test",
        title: "Test",
        body: "Test body",
        show: true,
      } as any;
      const { container } = render(
        <DisclaimerCallout disclaimer={noStyleDisclaimer} />
      );
      expect(container.firstChild).toBeInTheDocument();
    });
  });

  describe("Multiple Instances", () => {
    it("should render multiple disclaimers independently", () => {
      const { rerender } = render(
        <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
      );
      expect(screen.getByText("Forecasts are projections")).toBeInTheDocument();

      rerender(<DisclaimerCallout disclaimer={mockDisclaimerCaution} />);
      expect(
        screen.getByText("Data readiness affects reliability")
      ).toBeInTheDocument();
    });

    it("should maintain unique IDs for aria-labelledby", () => {
      const { container } = render(
        <>
          <DisclaimerCallout disclaimer={mockDisclaimerInfo} />
          <DisclaimerCallout disclaimer={mockDisclaimerCaution} />
        </>
      );

      const ids = Array.from(container.querySelectorAll("h3")).map(h3 => h3.id);
      const uniqueIds = new Set(ids);
      expect(ids.length).toBe(uniqueIds.size);
    });
  });
});
