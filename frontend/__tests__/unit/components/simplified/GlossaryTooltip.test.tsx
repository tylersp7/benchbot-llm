import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  GlossaryTooltip,
  type GlossaryTerm,
} from "../../../../components/simplified/GlossaryTooltip";

describe("GlossaryTooltip Component", () => {
  const mockDefinition: GlossaryTerm = {
    term: "CTR",
    simpleDefinition: "How often people click your ad after seeing it",
    technicalDefinition:
      "Click-through rate: The ratio of users who click on a link to the number of total users who view it",
    example: "If 100 people see your ad and 5 click it, your CTR is 5%",
    relatedTerms: ["CPC", "Impressions"],
  };

  const defaultProps = {
    term: "CTR",
    definition: mockDefinition,
  };

  describe("Trigger Element", () => {
    it("renders the term text", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      expect(screen.getByRole("button")).toHaveTextContent("CTR");
    });

    it("shows question mark indicator", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      expect(screen.getByRole("button")).toHaveTextContent("?");
    });

    it("has screen reader text for accessibility", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      // Component uses sr-only text instead of title attribute
      expect(screen.getByText(", click for definition")).toBeInTheDocument();
    });
  });

  describe("Tooltip Visibility", () => {
    it("tooltip is hidden by default", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      expect(
        screen.queryByText(mockDefinition.simpleDefinition)
      ).not.toBeInTheDocument();
    });

    it("shows tooltip on hover", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      fireEvent.mouseEnter(screen.getByRole("button"));
      expect(
        screen.getByText(mockDefinition.simpleDefinition)
      ).toBeInTheDocument();
    });

    it("hides tooltip on mouse leave", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      fireEvent.mouseEnter(screen.getByRole("button"));
      expect(
        screen.getByText(mockDefinition.simpleDefinition)
      ).toBeInTheDocument();

      fireEvent.mouseLeave(screen.getByRole("button"));
      expect(
        screen.queryByText(mockDefinition.simpleDefinition)
      ).not.toBeInTheDocument();
    });

    it("toggles tooltip on click", () => {
      render(<GlossaryTooltip {...defaultProps} />);

      // Click to show
      fireEvent.click(screen.getByRole("button"));
      expect(
        screen.getByText(mockDefinition.simpleDefinition)
      ).toBeInTheDocument();

      // Click to hide
      fireEvent.click(screen.getByRole("button"));
      expect(
        screen.queryByText(mockDefinition.simpleDefinition)
      ).not.toBeInTheDocument();
    });
  });

  describe("Tooltip Content", () => {
    beforeEach(() => {
      render(<GlossaryTooltip {...defaultProps} />);
      fireEvent.mouseEnter(screen.getByRole("button"));
    });

    it("displays the term name in tooltip", () => {
      // There will be multiple "CTR" elements - button trigger and tooltip header
      const ctrElements = screen.getAllByText("CTR");
      expect(ctrElements.length).toBeGreaterThanOrEqual(2);
    });

    it("displays simple definition by default", () => {
      expect(
        screen.getByText(mockDefinition.simpleDefinition)
      ).toBeInTheDocument();
    });

    it("displays example when provided", () => {
      expect(screen.getByText("Example:")).toBeInTheDocument();
      expect(screen.getByText(mockDefinition.example!)).toBeInTheDocument();
    });
  });

  describe("Mode Switching", () => {
    it("shows simple definition in simple mode", () => {
      render(<GlossaryTooltip {...defaultProps} mode="simple" />);
      fireEvent.mouseEnter(screen.getByRole("button"));
      expect(
        screen.getByText(mockDefinition.simpleDefinition)
      ).toBeInTheDocument();
    });

    it("shows technical definition in technical mode", () => {
      render(<GlossaryTooltip {...defaultProps} mode="technical" />);
      fireEvent.mouseEnter(screen.getByRole("button"));
      expect(
        screen.getByText(mockDefinition.technicalDefinition!)
      ).toBeInTheDocument();
    });

    it("falls back to simple definition when technical not available", () => {
      const definitionWithoutTechnical: GlossaryTerm = {
        term: "Test",
        simpleDefinition: "Simple only definition",
      };
      render(
        <GlossaryTooltip
          term="Test"
          definition={definitionWithoutTechnical}
          mode="technical"
        />
      );
      fireEvent.mouseEnter(screen.getByRole("button"));
      expect(screen.getByText("Simple only definition")).toBeInTheDocument();
    });
  });

  describe("Position", () => {
    it("applies top position class by default", () => {
      const { container } = render(<GlossaryTooltip {...defaultProps} />);
      fireEvent.mouseEnter(screen.getByRole("button"));
      const tooltip = container.querySelector(".absolute");
      expect(tooltip).toHaveClass("bottom-full");
    });

    it("applies bottom position class", () => {
      const { container } = render(
        <GlossaryTooltip {...defaultProps} position="bottom" />
      );
      fireEvent.mouseEnter(screen.getByRole("button"));
      const tooltip = container.querySelector(".absolute");
      expect(tooltip).toHaveClass("top-full");
    });

    it("applies left position class", () => {
      const { container } = render(
        <GlossaryTooltip {...defaultProps} position="left" />
      );
      fireEvent.mouseEnter(screen.getByRole("button"));
      const tooltip = container.querySelector(".absolute");
      expect(tooltip).toHaveClass("right-full");
    });

    it("applies right position class", () => {
      const { container } = render(
        <GlossaryTooltip {...defaultProps} position="right" />
      );
      fireEvent.mouseEnter(screen.getByRole("button"));
      const tooltip = container.querySelector(".absolute");
      expect(tooltip).toHaveClass("left-full");
    });
  });

  describe("Without Optional Fields", () => {
    it("renders without example", () => {
      const minimalDefinition: GlossaryTerm = {
        term: "CPC",
        simpleDefinition: "Cost per click",
      };
      render(<GlossaryTooltip term="CPC" definition={minimalDefinition} />);
      fireEvent.mouseEnter(screen.getByRole("button"));

      expect(screen.getByText("Cost per click")).toBeInTheDocument();
      expect(screen.queryByText("Example:")).not.toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    it("trigger is a button element", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      expect(screen.getByRole("button")).toBeInTheDocument();
    });

    it("has cursor-help class for visual indication", () => {
      render(<GlossaryTooltip {...defaultProps} />);
      expect(screen.getByRole("button")).toHaveClass("cursor-help");
    });
  });
});
