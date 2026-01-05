import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SimpleNarrative } from "../../../../components/simplified/SimpleNarrative";

describe("SimpleNarrative Component", () => {
  const defaultProps = {
    text: "Your Google Ads are doing well",
  };

  describe("Basic Rendering", () => {
    it("renders the text content", () => {
      render(<SimpleNarrative {...defaultProps} />);
      expect(screen.getByText(defaultProps.text)).toBeInTheDocument();
    });

    it("renders icon when provided", () => {
      render(<SimpleNarrative {...defaultProps} icon="🌟" />);
      expect(screen.getByText("🌟")).toBeInTheDocument();
    });

    it("renders detail text when provided", () => {
      const detail = "Based on last 7 days of data";
      render(<SimpleNarrative {...defaultProps} detail={detail} />);
      expect(screen.getByText(detail)).toBeInTheDocument();
    });
  });

  describe("Tone Styling", () => {
    it("applies positive tone styling", () => {
      const { container } = render(
        <SimpleNarrative {...defaultProps} tone="positive" />
      );
      expect(container.firstChild).toHaveClass("bg-green-50");
      expect(container.firstChild).toHaveClass("border-green-200");
    });

    it("applies warning tone styling", () => {
      const { container } = render(
        <SimpleNarrative {...defaultProps} tone="warning" />
      );
      expect(container.firstChild).toHaveClass("bg-yellow-50");
      expect(container.firstChild).toHaveClass("border-yellow-200");
    });

    it("applies neutral tone styling (default)", () => {
      const { container } = render(<SimpleNarrative {...defaultProps} />);
      expect(container.firstChild).toHaveClass("bg-blue-50");
      expect(container.firstChild).toHaveClass("border-blue-200");
    });

    it("applies alert tone styling", () => {
      const { container } = render(
        <SimpleNarrative {...defaultProps} tone="alert" />
      );
      expect(container.firstChild).toHaveClass("bg-red-50");
      expect(container.firstChild).toHaveClass("border-red-200");
    });
  });

  describe("Variant Styling", () => {
    it("renders box variant by default", () => {
      const { container } = render(<SimpleNarrative {...defaultProps} />);
      expect(container.firstChild).toHaveClass("border-l-4");
      expect(container.firstChild).toHaveClass("pl-4");
    });

    it("renders inline variant correctly", () => {
      const { container } = render(
        <SimpleNarrative {...defaultProps} variant="inline" />
      );
      expect(container.querySelector("p")).toHaveClass("text-sm");
      expect(container.querySelector("div")).toBeNull(); // No wrapper div
    });

    it("renders card variant correctly", () => {
      const { container } = render(
        <SimpleNarrative {...defaultProps} variant="card" />
      );
      expect(container.firstChild).toHaveClass("rounded-lg");
      expect(container.firstChild).toHaveClass("p-4");
    });
  });

  describe("Combined Props", () => {
    it("renders with all props", () => {
      const props = {
        text: "Revenue increased by 15%",
        icon: "📈",
        tone: "positive" as const,
        detail: "Compared to last week",
        variant: "card" as const,
      };

      render(<SimpleNarrative {...props} />);

      expect(screen.getByText(props.text)).toBeInTheDocument();
      expect(screen.getByText(props.icon)).toBeInTheDocument();
      expect(screen.getByText(props.detail)).toBeInTheDocument();
    });

    it("renders inline variant with detail as block text", () => {
      const { container } = render(
        <SimpleNarrative
          text="Main text"
          detail="Detail text"
          variant="inline"
        />
      );

      const detailSpan = container.querySelector("span.block");
      expect(detailSpan).toBeInTheDocument();
      expect(detailSpan).toHaveClass("text-xs");
    });
  });

  describe("Accessibility", () => {
    it("renders text content accessible to screen readers", () => {
      render(<SimpleNarrative {...defaultProps} />);
      // Text should be in the document and accessible
      expect(screen.getByText(defaultProps.text)).toBeVisible();
    });

    it("maintains semantic structure with detail text", () => {
      render(<SimpleNarrative {...defaultProps} detail="Additional info" />);
      // Both main text and detail should be accessible
      expect(screen.getByText(defaultProps.text)).toBeVisible();
      expect(screen.getByText("Additional info")).toBeVisible();
    });
  });
});
