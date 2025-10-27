/**
 * Integration Tests for Disclaimer Rendering (Spec #4)
 *
 * REASONING:
 * Tests end-to-end disclaimer rendering flow from API response through
 * component rendering, ensuring server-side logic integrates properly
 * with client-side UI components.
 *
 * TEST COVERAGE:
 * - Full disclaimer rendering pipeline
 * - Conditional rendering based on report state
 * - Multiple disclaimer display
 * - Integration with main report page
 * - FAQ integration with disclaimers
 * - Footer disclaimer display
 */

import React from "react";
import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import DisclaimerCallout from "../../components/DisclaimerCallout";
import SalesFAQ from "../../components/SalesFAQ";
import { DISCLAIMERS, SALES_FAQ, FOOTER_DISCLAIMER } from "../../lib/copy";
import type { DisclaimerBlock } from "../../lib/report-dto";

describe("Disclaimer Rendering Integration", () => {
  describe("Full Report Scenario", () => {
    it("should render all disclaimers for a complete report", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: true,
        },
        {
          id: "data_readiness",
          title: DISCLAIMERS.data_readiness_gathering.title,
          body: DISCLAIMERS.data_readiness_gathering.body,
          style: DISCLAIMERS.data_readiness_gathering.style,
          show: true,
        },
        {
          id: "confidence_adjusts",
          title: DISCLAIMERS.confidence_adjusts.title,
          body: DISCLAIMERS.confidence_adjusts.body,
          style: DISCLAIMERS.confidence_adjusts.style,
          show: true,
        },
        {
          id: "external_factors",
          title: DISCLAIMERS.external_factors.title,
          body: DISCLAIMERS.external_factors.body,
          style: DISCLAIMERS.external_factors.style,
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      const { container } = render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      // Verify all disclaimers rendered
      expect(screen.getByText("Forecasts are projections")).toBeInTheDocument();
      expect(
        screen.getByText("Data readiness affects reliability")
      ).toBeInTheDocument();
      expect(screen.getByText(/Confidence adapts/)).toBeInTheDocument();
      expect(screen.getByText(/External factors/)).toBeInTheDocument();
      expect(screen.getByText("How this is calculated")).toBeInTheDocument();

      // Verify correct styles applied
      const alerts = container.querySelectorAll('[role="alert"]');
      expect(alerts.length).toBe(5);
    });

    it("should render disclaimers with FAQ section", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      render(
        <div>
          <section data-testid="disclaimers">
            {disclaimers.map((disclaimer, index) => (
              <DisclaimerCallout key={index} disclaimer={disclaimer} />
            ))}
          </section>
          <section data-testid="faq">
            <SalesFAQ faqs={SALES_FAQ} />
          </section>
        </div>
      );

      // Verify disclaimers section
      const disclaimersSection = screen.getByTestId("disclaimers");
      expect(
        within(disclaimersSection).getByText("Forecasts are projections")
      ).toBeInTheDocument();

      // Verify FAQ section
      const faqSection = screen.getByTestId("faq");
      expect(
        within(faqSection).getByText("Frequently Asked Questions")
      ).toBeInTheDocument();
      expect(
        within(faqSection).getByText(/Your forecast was wrong/)
      ).toBeInTheDocument();
    });
  });

  describe("Minimal Report Scenario", () => {
    it("should render only methodology disclaimer for minimal report", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      expect(screen.getByText("How this is calculated")).toBeInTheDocument();
      expect(
        screen.queryByText("Forecasts are projections")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Data readiness affects reliability")
      ).not.toBeInTheDocument();
    });
  });

  describe("Data Quality Issues Scenario", () => {
    it("should render data readiness disclaimer with caution styling", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "data_readiness",
          title: DISCLAIMERS.data_readiness_gathering.title,
          body: DISCLAIMERS.data_readiness_gathering.body,
          style: DISCLAIMERS.data_readiness_gathering.style,
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      const { container } = render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      // Verify data readiness disclaimer
      expect(
        screen.getByText("Data readiness affects reliability")
      ).toBeInTheDocument();
      expect(screen.getByText(/Insufficient samples/)).toBeInTheDocument();

      // Verify caution styling
      const alerts = container.querySelectorAll('[role="alert"]');
      const dataReadinessAlert = Array.from(alerts).find(alert =>
        alert.textContent?.includes("Data readiness")
      );
      expect(dataReadinessAlert).toHaveClass("bg-yellow-50");
      expect(dataReadinessAlert).toHaveClass("border-yellow-200");
    });

    it("should render limited data disclaimer with appropriate messaging", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "data_readiness",
          title: DISCLAIMERS.data_readiness_limited.title,
          body: DISCLAIMERS.data_readiness_limited.body,
          style: DISCLAIMERS.data_readiness_limited.style,
          show: true,
        },
      ];

      render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      expect(
        screen.getByText("Data readiness affects reliability")
      ).toBeInTheDocument();
      expect(screen.getByText(/Low sample size/)).toBeInTheDocument();
    });
  });

  describe("Forecasting Scenario", () => {
    it("should render forecast and confidence disclaimers together", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: true,
        },
        {
          id: "confidence_adjusts",
          title: DISCLAIMERS.confidence_adjusts.title,
          body: DISCLAIMERS.confidence_adjusts.body,
          style: DISCLAIMERS.confidence_adjusts.style,
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      expect(screen.getByText("Forecasts are projections")).toBeInTheDocument();
      expect(screen.getByText(/Confidence adapts/)).toBeInTheDocument();
      expect(screen.getByText("How this is calculated")).toBeInTheDocument();
    });

    it("should render forecast-specific FAQ entries", () => {
      render(<SalesFAQ faqs={SALES_FAQ} filterTag="forecast" />);

      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
      expect(screen.getByText(/Is this a guarantee/)).toBeInTheDocument();
      expect(screen.queryByText(/We had zero leads/)).not.toBeInTheDocument();
    });
  });

  describe("Conditional Rendering", () => {
    it("should hide disclaimers when show is false", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: false,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      render(
        <div>
          {disclaimers
            .filter(d => d.show !== false)
            .map((disclaimer, index) => (
              <DisclaimerCallout key={index} disclaimer={disclaimer} />
            ))}
        </div>
      );

      expect(
        screen.queryByText("Forecasts are projections")
      ).not.toBeInTheDocument();
      expect(screen.getByText("How this is calculated")).toBeInTheDocument();
    });

    it("should render all disclaimers when show is true or undefined", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          // show: undefined (not set)
        },
      ];

      render(
        <div>
          {disclaimers
            .filter(d => d.show !== false)
            .map((disclaimer, index) => (
              <DisclaimerCallout key={index} disclaimer={disclaimer} />
            ))}
        </div>
      );

      expect(screen.getByText("Forecasts are projections")).toBeInTheDocument();
      expect(screen.getByText("How this is calculated")).toBeInTheDocument();
    });
  });

  describe("FAQ Integration", () => {
    it("should render FAQ with all entries", () => {
      render(<SalesFAQ faqs={SALES_FAQ} />);

      expect(
        screen.getByText("Frequently Asked Questions")
      ).toBeInTheDocument();
      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
      expect(screen.getByText(/We had zero leads/)).toBeInTheDocument();
      expect(
        screen.getByText(/What drives the confidence/)
      ).toBeInTheDocument();
    });

    it("should filter FAQ by tag", () => {
      render(<SalesFAQ faqs={SALES_FAQ} filterTag="tracking" />);

      expect(screen.getByText(/We had zero leads/)).toBeInTheDocument();
      expect(
        screen.queryByText(/Your forecast was wrong/)
      ).not.toBeInTheDocument();
    });

    it("should render custom FAQ title", () => {
      render(<SalesFAQ faqs={SALES_FAQ} title="Common Questions" />);

      expect(screen.getByText("Common Questions")).toBeInTheDocument();
      expect(
        screen.queryByText("Frequently Asked Questions")
      ).not.toBeInTheDocument();
    });
  });

  describe("Footer Disclaimer Integration", () => {
    it("should render footer disclaimer text", () => {
      render(
        <footer>
          <p className="text-xs italic text-gray-500">{FOOTER_DISCLAIMER}</p>
        </footer>
      );

      expect(screen.getByText(FOOTER_DISCLAIMER)).toBeInTheDocument();
      expect(screen.getByText(/model-based projections/)).toBeInTheDocument();
      expect(screen.getByText(/not guaranteed/)).toBeInTheDocument();
    });
  });

  describe("Visual Hierarchy", () => {
    it("should render disclaimers in correct order: forecasts, data, confidence, external, methodology", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: true,
        },
        {
          id: "data_readiness",
          title: DISCLAIMERS.data_readiness_gathering.title,
          body: DISCLAIMERS.data_readiness_gathering.body,
          style: DISCLAIMERS.data_readiness_gathering.style,
          show: true,
        },
        {
          id: "confidence_adjusts",
          title: DISCLAIMERS.confidence_adjusts.title,
          body: DISCLAIMERS.confidence_adjusts.body,
          style: DISCLAIMERS.confidence_adjusts.style,
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      const { container } = render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      const alerts = container.querySelectorAll('[role="alert"]');
      const titles = Array.from(alerts).map(alert => {
        const h3 = alert.querySelector("h3");
        return h3?.textContent || "";
      });

      expect(titles[0]).toBe("Forecasts are projections");
      expect(titles[1]).toBe("Data readiness affects reliability");
      expect(titles[2]).toContain("Confidence");
      expect(titles[3]).toBe("How this is calculated");
    });

    it("should apply correct color hierarchy: blue (info), yellow (caution), gray (muted)", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: "info",
          show: true,
        },
        {
          id: "data_readiness",
          title: DISCLAIMERS.data_readiness_gathering.title,
          body: DISCLAIMERS.data_readiness_gathering.body,
          style: "caution",
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: "muted",
          show: true,
        },
      ];

      const { container } = render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      const alerts = Array.from(container.querySelectorAll('[role="alert"]'));
      expect(alerts[0]).toHaveClass("bg-blue-50");
      expect(alerts[1]).toHaveClass("bg-yellow-50");
      expect(alerts[2]).toHaveClass("bg-gray-50");
    });
  });

  describe("Accessibility Integration", () => {
    it("should have proper ARIA structure for all disclaimers", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: true,
        },
        {
          id: "methodology_summary",
          title: DISCLAIMERS.methodology_summary.title,
          body: DISCLAIMERS.methodology_summary.body,
          style: DISCLAIMERS.methodology_summary.style,
          show: true,
        },
      ];

      const { container } = render(
        <div>
          {disclaimers.map((disclaimer, index) => (
            <DisclaimerCallout key={index} disclaimer={disclaimer} />
          ))}
        </div>
      );

      const alerts = container.querySelectorAll('[role="alert"]');
      expect(alerts.length).toBe(2);

      alerts.forEach(alert => {
        expect(alert).toHaveAttribute("aria-labelledby");
        const labelId = alert.getAttribute("aria-labelledby");
        expect(container.querySelector(`#${labelId}`)).toBeInTheDocument();
      });
    });

    it("should maintain accessibility in FAQ component", () => {
      render(<SalesFAQ faqs={SALES_FAQ} />);

      const buttons = screen.getAllByRole("button");
      expect(buttons.length).toBe(SALES_FAQ.length);

      buttons.forEach(button => {
        expect(button).toHaveAttribute("aria-expanded");
        expect(button).toHaveAttribute("aria-controls");
      });
    });
  });

  describe("Empty State Handling", () => {
    it("should render nothing when disclaimers array is empty", () => {
      render(
        <div data-testid="disclaimers-container">
          {[].map((disclaimer, index) => (
            <DisclaimerCallout
              key={index}
              disclaimer={disclaimer as DisclaimerBlock}
            />
          ))}
        </div>
      );

      const disclaimersContainer = screen.getByTestId("disclaimers-container");
      expect(disclaimersContainer.children.length).toBe(0);
    });

    it("should render nothing when FAQ array is empty", () => {
      const { container } = render(<SalesFAQ faqs={[]} />);
      expect(container.firstChild).toBeNull();
    });

    it("should render nothing when all disclaimers have show=false", () => {
      const disclaimers: DisclaimerBlock[] = [
        {
          id: "forecasts_are_projections",
          title: DISCLAIMERS.forecasts_are_projections.title,
          body: DISCLAIMERS.forecasts_are_projections.body,
          style: DISCLAIMERS.forecasts_are_projections.style,
          show: false,
        },
      ];

      render(
        <div data-testid="disclaimers-container">
          {disclaimers
            .filter(d => d.show !== false)
            .map((disclaimer, index) => (
              <DisclaimerCallout key={index} disclaimer={disclaimer} />
            ))}
        </div>
      );

      const disclaimersContainer = screen.getByTestId("disclaimers-container");
      expect(disclaimersContainer.children.length).toBe(0);
    });
  });
});
