/**
 * Unit Tests for SalesFAQ Component (Spec #4)
 *
 * REASONING:
 * Tests sales objection handling FAQ with accordion interaction,
 * tag filtering, accessibility, and static variant for PDF rendering.
 *
 * TEST COVERAGE:
 * - Component rendering and display
 * - Accordion expand/collapse interaction
 * - Tag filtering functionality
 * - Accessibility (ARIA, keyboard navigation)
 * - Static variant for PDF
 * - Tag color coding
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import SalesFAQ, { SalesFAQStatic } from "../../../components/SalesFAQ";
import type { SalesFAQ as SalesFAQType } from "../../../lib/report-dto";

describe("SalesFAQ Component", () => {
  const mockFaqs: SalesFAQType[] = [
    {
      q: "Your forecast was wrong — why trust it?",
      a: "FunnelLIFT AI shows both accuracy and confidence. If recent error increases, confidence decreases automatically.",
      tag: "forecast",
    },
    {
      q: "We had zero leads — is the tracking broken?",
      a: 'The report marks zero-lead periods as "Gathering data" and suppresses derived metrics like CPL.',
      tag: "tracking",
    },
    {
      q: "What drives the confidence score?",
      a: "Sample size, stability, backtested forecast accuracy (MAPE), and interval coverage.",
      tag: "confidence",
    },
    {
      q: "Can we see the math?",
      a: "Yes — the report includes a brief methodology and the web app offers a deeper view.",
      tag: "method",
    },
  ];

  describe("Basic Rendering", () => {
    it("should render FAQ component with title", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      expect(
        screen.getByText("Frequently Asked Questions")
      ).toBeInTheDocument();
    });

    it("should render custom title when provided", () => {
      render(<SalesFAQ faqs={mockFaqs} title="Common Questions" />);
      expect(screen.getByText("Common Questions")).toBeInTheDocument();
    });

    it("should render all FAQ questions", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
      expect(screen.getByText(/We had zero leads/)).toBeInTheDocument();
      expect(
        screen.getByText(/What drives the confidence/)
      ).toBeInTheDocument();
      expect(screen.getByText(/Can we see the math/)).toBeInTheDocument();
    });

    it("should not render when FAQ array is empty", () => {
      const { container } = render(<SalesFAQ faqs={[]} />);
      expect(container.firstChild).toBeNull();
    });

    it("should render when FAQ array has one item", () => {
      render(<SalesFAQ faqs={[mockFaqs[0]]} />);
      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
    });
  });

  describe("Accordion Interaction", () => {
    it("should start with all FAQs collapsed", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      // Answers should not be visible initially
      expect(
        screen.queryByText(/FunnelLIFT AI shows both accuracy/)
      ).not.toBeInTheDocument();
    });

    it("should expand FAQ when question is clicked", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const questionButton = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });
      fireEvent.click(questionButton);
      expect(
        screen.getByText(/FunnelLIFT AI shows both accuracy/)
      ).toBeInTheDocument();
    });

    it("should collapse FAQ when clicked again", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const questionButton = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });

      // Expand
      fireEvent.click(questionButton);
      expect(
        screen.getByText(/FunnelLIFT AI shows both accuracy/)
      ).toBeInTheDocument();

      // Collapse
      fireEvent.click(questionButton);
      expect(
        screen.queryByText(/FunnelLIFT AI shows both accuracy/)
      ).not.toBeInTheDocument();
    });

    it("should allow multiple FAQs to be expanded simultaneously", () => {
      render(<SalesFAQ faqs={mockFaqs} />);

      const question1 = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });
      const question2 = screen.getByRole("button", {
        name: /We had zero leads/,
      });

      fireEvent.click(question1);
      fireEvent.click(question2);

      expect(
        screen.getByText(/FunnelLIFT AI shows both accuracy/)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/The report marks zero-lead/)
      ).toBeInTheDocument();
    });

    it("should toggle individual FAQs independently", () => {
      render(<SalesFAQ faqs={mockFaqs} />);

      const question1 = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });
      const question2 = screen.getByRole("button", {
        name: /We had zero leads/,
      });

      // Expand first
      fireEvent.click(question1);
      expect(
        screen.getByText(/FunnelLIFT AI shows both accuracy/)
      ).toBeInTheDocument();

      // Expand second
      fireEvent.click(question2);
      expect(
        screen.getByText(/The report marks zero-lead/)
      ).toBeInTheDocument();

      // Collapse first
      fireEvent.click(question1);
      expect(
        screen.queryByText(/FunnelLIFT AI shows both accuracy/)
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(/The report marks zero-lead/)
      ).toBeInTheDocument();
    });
  });

  describe("Tag Filtering", () => {
    it("should show all FAQs when no filterTag provided", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
      expect(screen.getByText(/We had zero leads/)).toBeInTheDocument();
      expect(
        screen.getByText(/What drives the confidence/)
      ).toBeInTheDocument();
      expect(screen.getByText(/Can we see the math/)).toBeInTheDocument();
    });

    it("should filter FAQs by forecast tag", () => {
      render(<SalesFAQ faqs={mockFaqs} filterTag="forecast" />);
      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
      expect(screen.queryByText(/We had zero leads/)).not.toBeInTheDocument();
    });

    it("should filter FAQs by tracking tag", () => {
      render(<SalesFAQ faqs={mockFaqs} filterTag="tracking" />);
      expect(screen.getByText(/We had zero leads/)).toBeInTheDocument();
      expect(
        screen.queryByText(/Your forecast was wrong/)
      ).not.toBeInTheDocument();
    });

    it("should filter FAQs by confidence tag", () => {
      render(<SalesFAQ faqs={mockFaqs} filterTag="confidence" />);
      expect(
        screen.getByText(/What drives the confidence/)
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/Your forecast was wrong/)
      ).not.toBeInTheDocument();
    });

    it("should filter FAQs by method tag", () => {
      render(<SalesFAQ faqs={mockFaqs} filterTag="method" />);
      expect(screen.getByText(/Can we see the math/)).toBeInTheDocument();
      expect(
        screen.queryByText(/Your forecast was wrong/)
      ).not.toBeInTheDocument();
    });

    it("should not render when filter results in empty list", () => {
      const { container } = render(
        <SalesFAQ faqs={mockFaqs} filterTag="data" />
      );
      expect(container.firstChild).toBeNull();
    });
  });

  describe("Tag Display", () => {
    it("should display tags for all FAQs", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      expect(screen.getByText("forecast")).toBeInTheDocument();
      expect(screen.getByText("tracking")).toBeInTheDocument();
      expect(screen.getByText("confidence")).toBeInTheDocument();
      expect(screen.getByText("method")).toBeInTheDocument();
    });

    it("should apply correct color for forecast tag", () => {
      const { container } = render(<SalesFAQ faqs={[mockFaqs[0]]} />);
      const tag = screen.getByText("forecast");
      expect(tag).toHaveClass("bg-indigo-100");
      expect(tag).toHaveClass("text-indigo-800");
    });

    it("should apply correct color for tracking tag", () => {
      render(<SalesFAQ faqs={[mockFaqs[1]]} />);
      const tag = screen.getByText("tracking");
      expect(tag).toHaveClass("bg-green-100");
      expect(tag).toHaveClass("text-green-800");
    });

    it("should apply correct color for confidence tag", () => {
      render(<SalesFAQ faqs={[mockFaqs[2]]} />);
      const tag = screen.getByText("confidence");
      expect(tag).toHaveClass("bg-blue-100");
      expect(tag).toHaveClass("text-blue-800");
    });

    it("should apply correct color for method tag", () => {
      render(<SalesFAQ faqs={[mockFaqs[3]]} />);
      const tag = screen.getByText("method");
      expect(tag).toHaveClass("bg-gray-100");
      expect(tag).toHaveClass("text-gray-800");
    });
  });

  describe("Accessibility", () => {
    it("should have button elements for questions", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const buttons = screen.getAllByRole("button");
      expect(buttons.length).toBe(mockFaqs.length);
    });

    it("should have aria-expanded attribute on buttons", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const button = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });
      expect(button).toHaveAttribute("aria-expanded", "false");
    });

    it("should update aria-expanded when FAQ is expanded", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const button = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });

      fireEvent.click(button);
      expect(button).toHaveAttribute("aria-expanded", "true");
    });

    it("should have aria-controls linking to answer", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const button = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });
      const ariaControls = button.getAttribute("aria-controls");
      expect(ariaControls).toBeTruthy();
      expect(ariaControls).toContain("faq-answer");
    });

    it('should have role="region" on answer sections', () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const button = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });
      fireEvent.click(button);

      const region = screen.getByRole("region");
      expect(region).toBeInTheDocument();
    });

    it("should have focus styles on buttons", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const button = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });
      expect(button).toHaveClass("focus:outline-none");
      expect(button).toHaveClass("focus:ring-2");
      expect(button).toHaveClass("focus:ring-indigo-500");
    });
  });

  describe("SalesFAQStatic Component", () => {
    it("should render static version with all FAQs expanded", () => {
      render(<SalesFAQStatic faqs={mockFaqs} />);
      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
      expect(
        screen.getByText(/FunnelLIFT AI shows both accuracy/)
      ).toBeInTheDocument();
      expect(screen.getByText(/We had zero leads/)).toBeInTheDocument();
      expect(
        screen.getByText(/The report marks zero-lead/)
      ).toBeInTheDocument();
    });

    it("should not have interactive buttons in static version", () => {
      render(<SalesFAQStatic faqs={mockFaqs} />);
      const buttons = screen.queryAllByRole("button");
      expect(buttons.length).toBe(0);
    });

    it("should render custom title in static version", () => {
      render(<SalesFAQStatic faqs={mockFaqs} title="FAQ for PDF" />);
      expect(screen.getByText("FAQ for PDF")).toBeInTheDocument();
    });

    it("should filter FAQs in static version", () => {
      render(<SalesFAQStatic faqs={mockFaqs} filterTag="forecast" />);
      expect(screen.getByText(/Your forecast was wrong/)).toBeInTheDocument();
      expect(screen.queryByText(/We had zero leads/)).not.toBeInTheDocument();
    });

    it("should not render static version when FAQ list is empty", () => {
      const { container } = render(<SalesFAQStatic faqs={[]} />);
      expect(container.firstChild).toBeNull();
    });

    it("should display tags in static version", () => {
      render(<SalesFAQStatic faqs={mockFaqs} />);
      expect(screen.getByText("forecast")).toBeInTheDocument();
      expect(screen.getByText("tracking")).toBeInTheDocument();
    });
  });

  describe("Edge Cases", () => {
    it("should handle FAQs without tags", () => {
      const faqsWithoutTags: SalesFAQType[] = [
        { q: "Question?", a: "Answer." },
      ];
      render(<SalesFAQ faqs={faqsWithoutTags} />);
      expect(screen.getByText("Question?")).toBeInTheDocument();
    });

    it("should handle very long questions", () => {
      const longQuestionFaq: SalesFAQType[] = [
        {
          q: "This is a very long question that should still display properly without breaking the layout or causing any visual issues in the FAQ component?",
          a: "Answer.",
          tag: "forecast",
        },
      ];
      render(<SalesFAQ faqs={longQuestionFaq} />);
      expect(
        screen.getByText(/This is a very long question/)
      ).toBeInTheDocument();
    });

    it("should handle very long answers", () => {
      const longAnswerFaq: SalesFAQType[] = [
        {
          q: "Question?",
          a: "This is a very long answer that contains multiple sentences and detailed information to help address the customer concern thoroughly and professionally. It should wrap properly and display all content without truncation.",
          tag: "forecast",
        },
      ];
      render(<SalesFAQ faqs={longAnswerFaq} />);
      const button = screen.getByRole("button", { name: /Question/ });
      fireEvent.click(button);
      expect(
        screen.getByText(/This is a very long answer/)
      ).toBeInTheDocument();
    });

    it("should handle special characters in questions", () => {
      const specialCharFaq: SalesFAQType[] = [
        {
          q: 'What about "edge cases" & special chars?',
          a: "Test answer.",
          tag: "method",
        },
      ];
      render(<SalesFAQ faqs={specialCharFaq} />);
      expect(screen.getByText(/What about "edge cases"/)).toBeInTheDocument();
    });
  });

  describe("Layout and Styling", () => {
    it("should have proper spacing between FAQ items", () => {
      const { container } = render(<SalesFAQ faqs={mockFaqs} />);
      const faqContainer = container.querySelector(".space-y-3");
      expect(faqContainer).toBeInTheDocument();
    });

    it("should have hover effects on FAQ cards", () => {
      const { container } = render(<SalesFAQ faqs={mockFaqs} />);
      const cards = container.querySelectorAll(".hover\\:shadow-md");
      expect(cards.length).toBeGreaterThan(0);
    });

    it("should have rounded corners on FAQ cards", () => {
      const { container } = render(<SalesFAQ faqs={mockFaqs} />);
      const cards = container.querySelectorAll(".rounded-lg");
      expect(cards.length).toBeGreaterThan(0);
    });

    it("should have expand/collapse arrow icon", () => {
      render(<SalesFAQ faqs={mockFaqs} />);
      const arrows = screen.getAllByText("▼");
      expect(arrows.length).toBe(mockFaqs.length);
    });

    it("should rotate arrow when FAQ is expanded", () => {
      const { container } = render(<SalesFAQ faqs={mockFaqs} />);
      const button = screen.getByRole("button", {
        name: /Your forecast was wrong/,
      });

      fireEvent.click(button);

      const arrow = button.querySelector(".rotate-180");
      expect(arrow).toBeInTheDocument();
    });
  });
});
