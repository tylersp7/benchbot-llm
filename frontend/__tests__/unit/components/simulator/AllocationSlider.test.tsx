/**
 * AllocationSlider Component Tests
 *
 * Tests for the budget allocation slider component.
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AllocationSlider } from "../../../../components/pro/simulator/AllocationSlider";

describe("AllocationSlider Component", () => {
  const defaultProps = {
    platform: "google_ads",
    currentBudget: 10000,
    proposedBudget: 10000,
    totalBudget: 20000,
    onChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Platform Display", () => {
    it("renders platform name correctly formatted", () => {
      render(<AllocationSlider {...defaultProps} />);
      expect(screen.getByText("Google")).toBeInTheDocument();
    });

    it("displays platform icon for known platforms", () => {
      render(<AllocationSlider {...defaultProps} />);
      expect(screen.getByText("🔍")).toBeInTheDocument();
    });

    it("displays fallback icon for unknown platforms", () => {
      render(
        <AllocationSlider {...defaultProps} platform="unknown_platform" />
      );
      expect(screen.getByText("📊")).toBeInTheDocument();
    });

    it("formats Meta Ads correctly", () => {
      render(<AllocationSlider {...defaultProps} platform="meta_ads" />);
      expect(screen.getByText("Meta")).toBeInTheDocument();
      expect(screen.getByText("📘")).toBeInTheDocument();
    });
  });

  describe("Budget Display", () => {
    it("displays current budget", () => {
      render(<AllocationSlider {...defaultProps} />);
      expect(screen.getByText(/Current:.*\$10,000/)).toBeInTheDocument();
    });

    it("displays proposed budget in input", () => {
      render(<AllocationSlider {...defaultProps} proposedBudget={15000} />);
      const input = screen.getByRole("spinbutton");
      expect(input).toHaveValue(15000);
    });

    it("displays budget share percentage", () => {
      render(<AllocationSlider {...defaultProps} />);
      expect(screen.getByText(/Share:.*50\.0%/)).toBeInTheDocument();
    });
  });

  describe("Change Indicator", () => {
    it("shows positive change badge for budget increase", () => {
      render(<AllocationSlider {...defaultProps} proposedBudget={15000} />);
      expect(screen.getByText(/\+50\.0%/)).toBeInTheDocument();
    });

    it("shows negative change badge for budget decrease", () => {
      render(<AllocationSlider {...defaultProps} proposedBudget={5000} />);
      expect(screen.getByText(/-50\.0%/)).toBeInTheDocument();
    });

    it("does not show change badge for small changes", () => {
      render(<AllocationSlider {...defaultProps} proposedBudget={10050} />);
      // 0.5% change should not show badge
      expect(screen.queryByText(/\+0\.5%/)).not.toBeInTheDocument();
    });

    it("shows absolute change amount", () => {
      render(<AllocationSlider {...defaultProps} proposedBudget={15000} />);
      expect(screen.getByText(/\$5,000/)).toBeInTheDocument();
    });
  });

  describe("Slider Interaction", () => {
    it("calls onChange when slider value changes", () => {
      const onChange = jest.fn();
      render(<AllocationSlider {...defaultProps} onChange={onChange} />);

      const slider = screen.getByRole("slider");
      fireEvent.change(slider, { target: { value: "15000" } });

      expect(onChange).toHaveBeenCalledWith(15000);
    });

    it("calls onChange when input value changes", () => {
      const onChange = jest.fn();
      render(<AllocationSlider {...defaultProps} onChange={onChange} />);

      const input = screen.getByRole("spinbutton");
      fireEvent.change(input, { target: { value: "20000" } });

      expect(onChange).toHaveBeenCalledWith(20000);
    });

    it("prevents negative values in input", () => {
      const onChange = jest.fn();
      render(<AllocationSlider {...defaultProps} onChange={onChange} />);

      const input = screen.getByRole("spinbutton");
      fireEvent.change(input, { target: { value: "-1000" } });

      expect(onChange).toHaveBeenCalledWith(0);
    });
  });

  describe("Budget Share Visualization", () => {
    it("renders share bar with correct width", () => {
      const { container } = render(<AllocationSlider {...defaultProps} />);
      // 50% of total budget
      const shareBar = container.querySelector(".bg-blue-500");
      expect(shareBar).toHaveStyle({ width: "50%" });
    });

    it("caps share bar at 100%", () => {
      const { container } = render(
        <AllocationSlider {...defaultProps} proposedBudget={25000} />
      );
      const shareBar = container.querySelector(".bg-blue-500");
      // 125% should be capped at 100%
      expect(shareBar).toHaveStyle({ width: "100%" });
    });
  });

  describe("Edge Cases", () => {
    it("handles zero current budget", () => {
      render(<AllocationSlider {...defaultProps} currentBudget={0} />);
      expect(screen.getByText(/Current:.*\$0/)).toBeInTheDocument();
    });

    it("handles zero total budget", () => {
      render(<AllocationSlider {...defaultProps} totalBudget={0} />);
      expect(screen.getByText(/Share:.*0\.0%/)).toBeInTheDocument();
    });

    it("handles NaN input gracefully", () => {
      const onChange = jest.fn();
      render(<AllocationSlider {...defaultProps} onChange={onChange} />);

      const input = screen.getByRole("spinbutton");
      fireEvent.change(input, { target: { value: "abc" } });

      expect(onChange).toHaveBeenCalledWith(0);
    });
  });
});
