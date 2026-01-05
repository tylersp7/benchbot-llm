/**
 * Tests for UpgradeCTA component
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { UpgradeCTA, LockedFeatureOverlay } from "@/components/UpgradeCTA";

// Mock analytics
jest.mock("@/lib/analytics", () => ({
  track: jest.fn(),
}));

import { track } from "@/lib/analytics";
const mockTrack = track as jest.Mock;

describe("UpgradeCTA", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Mock window.location
    Object.defineProperty(window, "location", {
      value: { href: "" },
      writable: true,
    });
  });

  const defaultProps = {
    feature: "recommendations",
    title: "Unlock All Recommendations",
    description: "Upgrade to see all AI-powered recommendations",
    targetTier: "essentials" as const,
  };

  describe("card variant (default)", () => {
    it("renders title and description", () => {
      render(<UpgradeCTA {...defaultProps} />);

      expect(
        screen.getByText("Unlock All Recommendations")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Upgrade to see all AI-powered recommendations")
      ).toBeInTheDocument();
    });

    it("shows lock icon by default", () => {
      render(<UpgradeCTA {...defaultProps} />);

      // Lock icon should be present (via heroicons)
      const lockIcon = document.querySelector("svg");
      expect(lockIcon).toBeInTheDocument();
    });

    it("hides lock icon when showLockIcon is false", () => {
      render(<UpgradeCTA {...defaultProps} showLockIcon={false} />);

      // Should only have sparkles and arrow icons in the button
      const icons = document.querySelectorAll("svg");
      // Just sparkles and arrow in button
      expect(icons.length).toBe(2);
    });

    it("displays tier-specific button text", () => {
      render(<UpgradeCTA {...defaultProps} targetTier="pro" />);

      expect(
        screen.getByRole("button", { name: /upgrade to pro/i })
      ).toBeInTheDocument();
    });

    it("uses custom button text when provided", () => {
      render(<UpgradeCTA {...defaultProps} buttonText="Get Started" />);

      expect(
        screen.getByRole("button", { name: /get started/i })
      ).toBeInTheDocument();
    });

    it("tracks analytics and navigates on click", () => {
      render(<UpgradeCTA {...defaultProps} />);

      fireEvent.click(screen.getByRole("button"));

      expect(mockTrack).toHaveBeenCalledWith("recommendation_upgrade_clicked", {
        feature: "recommendations",
        targetTier: "essentials",
        variant: "card",
      });
      expect(window.location.href).toBe("/settings/billing");
    });

    it("calls onUpgradeClick callback instead of navigating", () => {
      const onUpgradeClick = jest.fn();
      render(<UpgradeCTA {...defaultProps} onUpgradeClick={onUpgradeClick} />);

      fireEvent.click(screen.getByRole("button"));

      expect(onUpgradeClick).toHaveBeenCalled();
      expect(window.location.href).toBe(""); // Should not navigate
    });
  });

  describe("inline variant", () => {
    it("renders as inline text link", () => {
      render(<UpgradeCTA {...defaultProps} variant="inline" />);

      expect(screen.getByText(/upgrade to essentials/i)).toBeInTheDocument();
    });

    it("tracks analytics on click", () => {
      render(<UpgradeCTA {...defaultProps} variant="inline" />);

      fireEvent.click(screen.getByText(/upgrade to essentials/i));

      expect(mockTrack).toHaveBeenCalledWith("recommendation_upgrade_clicked", {
        feature: "recommendations",
        targetTier: "essentials",
        variant: "inline",
      });
    });
  });

  describe("banner variant", () => {
    it("renders as alert banner", () => {
      render(<UpgradeCTA {...defaultProps} variant="banner" />);

      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(
        screen.getByText("Unlock All Recommendations")
      ).toBeInTheDocument();
    });

    it("displays both title and description", () => {
      render(<UpgradeCTA {...defaultProps} variant="banner" />);

      expect(
        screen.getByText("Unlock All Recommendations")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Upgrade to see all AI-powered recommendations")
      ).toBeInTheDocument();
    });
  });

  describe("overlay variant", () => {
    it("renders as centered overlay", () => {
      render(<UpgradeCTA {...defaultProps} variant="overlay" />);

      expect(
        screen.getByText("Unlock All Recommendations")
      ).toBeInTheDocument();
      // Overlay has backdrop blur
      const overlay = document.querySelector(".backdrop-blur-\\[2px\\]");
      expect(overlay).toBeInTheDocument();
    });

    it("centers content in overlay", () => {
      render(<UpgradeCTA {...defaultProps} variant="overlay" />);

      const overlay = document.querySelector(
        ".flex.flex-col.items-center.justify-center"
      );
      expect(overlay).toBeInTheDocument();
    });
  });

  describe("tier colors", () => {
    it("applies essentials tier colors", () => {
      render(<UpgradeCTA {...defaultProps} targetTier="essentials" />);

      const container = document.querySelector(".bg-blue-50");
      expect(container).toBeInTheDocument();
    });

    it("applies pro tier colors", () => {
      render(<UpgradeCTA {...defaultProps} targetTier="pro" />);

      const container = document.querySelector(".bg-indigo-50");
      expect(container).toBeInTheDocument();
    });

    it("applies enterprise tier colors", () => {
      render(<UpgradeCTA {...defaultProps} targetTier="enterprise" />);

      const container = document.querySelector(".bg-purple-50");
      expect(container).toBeInTheDocument();
    });
  });
});

describe("LockedFeatureOverlay", () => {
  const defaultProps = {
    locked: true,
    feature: "simulator",
    title: "Access Scenario Simulator",
    description: "Model budget scenarios with projected outcomes",
    targetTier: "essentials" as const,
    children: <div data-testid="child-content">Feature Content</div>,
  };

  it("renders children normally when not locked", () => {
    render(<LockedFeatureOverlay {...defaultProps} locked={false} />);

    expect(screen.getByTestId("child-content")).toBeInTheDocument();
    expect(
      screen.queryByText("Access Scenario Simulator")
    ).not.toBeInTheDocument();
  });

  it("renders children with blur when locked", () => {
    render(<LockedFeatureOverlay {...defaultProps} locked={true} />);

    const blurredContent = document.querySelector(".blur-sm");
    expect(blurredContent).toBeInTheDocument();
  });

  it("shows upgrade overlay when locked", () => {
    render(<LockedFeatureOverlay {...defaultProps} locked={true} />);

    expect(screen.getByText("Access Scenario Simulator")).toBeInTheDocument();
    expect(
      screen.getByText("Model budget scenarios with projected outcomes")
    ).toBeInTheDocument();
  });

  it("makes children non-interactive when locked", () => {
    render(<LockedFeatureOverlay {...defaultProps} locked={true} />);

    const blurredContent = document.querySelector(".pointer-events-none");
    expect(blurredContent).toBeInTheDocument();
  });

  it("hides children from accessibility tree when locked", () => {
    render(<LockedFeatureOverlay {...defaultProps} locked={true} />);

    const hiddenContent = document.querySelector("[aria-hidden='true']");
    expect(hiddenContent).toBeInTheDocument();
  });

  it("passes onUpgradeClick to overlay", () => {
    const onUpgradeClick = jest.fn();
    render(
      <LockedFeatureOverlay {...defaultProps} onUpgradeClick={onUpgradeClick} />
    );

    fireEvent.click(screen.getByRole("button"));

    expect(onUpgradeClick).toHaveBeenCalled();
  });
});
