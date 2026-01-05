/**
 * Component Tracking Tests for ZeroLeadGuidance
 *
 * Tests that A/B experiment tracking events fire correctly:
 * - guidance_viewed: On mount
 * - guidance_dismissed: On unmount (with time visible)
 * - guidance_action_clicked: When action is clicked
 * - guidance_feedback_submitted: When feedback is given
 */

import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import ZeroLeadGuidance from "@/components/ZeroLeadGuidance";
import type { ZeroLeadGuidance as ZeroLeadGuidanceType } from "@/lib/report-dto";

// Mock the analytics module
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));

// Mock Date.now for predictable timing tests
const originalDateNow = Date.now;

describe("ZeroLeadGuidance Component Tracking", () => {
  const baseGuidance: ZeroLeadGuidanceType = {
    headline: "Gathering data — derived KPIs are temporarily hidden.",
    bullets: [
      "No verified leads captured in the current period.",
      "Conversion tracking has not recorded a successful event yet.",
    ],
    actions: [
      "Verify conversion tracking is set up correctly.",
      "Review campaign targeting settings.",
      "Check landing page experience.",
    ],
    readinessState: "gathering",
    variant: "gathering", // Backwards compat
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset Date.now mock
    Date.now = originalDateNow;
  });

  afterAll(() => {
    Date.now = originalDateNow;
  });

  describe("guidance_viewed Event", () => {
    it("should track guidance_viewed on mount", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      expect(mockTrack).toHaveBeenCalledWith("guidance_viewed", {
        readinessState: "gathering",
        experimentVariant: "control", // default
        bulletsCount: 2,
        actionsCount: 3,
      });
    });

    it("should track correct experiment variant", () => {
      render(
        <ZeroLeadGuidance
          guidance={baseGuidance}
          experimentVariant="actionable"
        />
      );

      expect(mockTrack).toHaveBeenCalledWith("guidance_viewed", {
        readinessState: "gathering",
        experimentVariant: "actionable",
        bulletsCount: 2,
        actionsCount: 3,
      });
    });

    it("should track educational variant", () => {
      render(
        <ZeroLeadGuidance
          guidance={baseGuidance}
          experimentVariant="educational"
        />
      );

      expect(mockTrack).toHaveBeenCalledWith("guidance_viewed", {
        readinessState: "gathering",
        experimentVariant: "educational",
        bulletsCount: 2,
        actionsCount: 3,
      });
    });

    it("should track limited readinessState guidance", () => {
      const limitedGuidance: ZeroLeadGuidanceType = {
        ...baseGuidance,
        headline: "Limited sample — keep traffic flowing.",
        readinessState: "limited",
        variant: "limited", // Backwards compat
        bullets: ["5 leads recorded — unlock stable CPL after 10 leads."],
        actions: ["Continue data collection."],
      };

      render(<ZeroLeadGuidance guidance={limitedGuidance} />);

      expect(mockTrack).toHaveBeenCalledWith("guidance_viewed", {
        readinessState: "limited",
        experimentVariant: "control",
        bulletsCount: 1,
        actionsCount: 1,
      });
    });

    it("should only track view once even on re-render", () => {
      const { rerender } = render(<ZeroLeadGuidance guidance={baseGuidance} />);

      // Re-render with same props
      rerender(<ZeroLeadGuidance guidance={baseGuidance} />);
      rerender(<ZeroLeadGuidance guidance={baseGuidance} />);

      // Should only have tracked once
      const viewedCalls = mockTrack.mock.calls.filter(
        ([event]) => event === "guidance_viewed"
      );
      expect(viewedCalls).toHaveLength(1);
    });

    it("should track zero bullets and actions correctly", () => {
      const emptyGuidance: ZeroLeadGuidanceType = {
        headline: "Minimal guidance",
        bullets: [],
        actions: [],
        readinessState: "gathering",
        variant: "gathering", // Backwards compat
      };

      render(<ZeroLeadGuidance guidance={emptyGuidance} />);

      expect(mockTrack).toHaveBeenCalledWith("guidance_viewed", {
        readinessState: "gathering",
        experimentVariant: "control",
        bulletsCount: 0,
        actionsCount: 0,
      });
    });
  });

  describe("guidance_dismissed Event", () => {
    it("should track guidance_dismissed on unmount", () => {
      const { unmount } = render(<ZeroLeadGuidance guidance={baseGuidance} />);

      mockTrack.mockClear(); // Clear the view event

      unmount();

      expect(mockTrack).toHaveBeenCalledWith(
        "guidance_dismissed",
        expect.objectContaining({
          readinessState: "gathering",
          experimentVariant: "control",
          timeVisibleMs: expect.any(Number),
        })
      );
    });

    it("should track time visible in milliseconds", () => {
      let currentTime = 1000;
      Date.now = jest.fn(() => currentTime);

      const { unmount } = render(<ZeroLeadGuidance guidance={baseGuidance} />);

      // Simulate 5 seconds passing
      currentTime = 6000;

      unmount();

      const dismissedCall = mockTrack.mock.calls.find(
        ([event]) => event === "guidance_dismissed"
      );

      expect(dismissedCall).toBeDefined();
      expect(dismissedCall![1].timeVisibleMs).toBe(5000);
    });

    it("should include experiment variant in dismiss event", () => {
      const { unmount } = render(
        <ZeroLeadGuidance
          guidance={baseGuidance}
          experimentVariant="educational"
        />
      );

      unmount();

      expect(mockTrack).toHaveBeenCalledWith(
        "guidance_dismissed",
        expect.objectContaining({
          experimentVariant: "educational",
        })
      );
    });

    it("should track limited readinessState on dismiss", () => {
      const limitedGuidance: ZeroLeadGuidanceType = {
        ...baseGuidance,
        readinessState: "limited",
        variant: "limited", // Backwards compat
      };

      const { unmount } = render(
        <ZeroLeadGuidance guidance={limitedGuidance} />
      );

      unmount();

      expect(mockTrack).toHaveBeenCalledWith(
        "guidance_dismissed",
        expect.objectContaining({
          readinessState: "limited",
        })
      );
    });
  });

  describe("guidance_action_clicked Event", () => {
    it("should track action click with correct properties", async () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      mockTrack.mockClear();

      // Click the first action
      const actionButtons = screen.getAllByRole("button", {
        name: /Action \d+:/,
      });
      fireEvent.click(actionButtons[0]);

      expect(mockTrack).toHaveBeenCalledWith("guidance_action_clicked", {
        readinessState: "gathering",
        experimentVariant: "control",
        actionText: "Verify conversion tracking is set up correctly.",
        actionIndex: 0,
      });
    });

    it("should track different action indices", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      mockTrack.mockClear();

      const actionButtons = screen.getAllByRole("button", {
        name: /Action \d+:/,
      });

      // Click second action
      fireEvent.click(actionButtons[1]);

      expect(mockTrack).toHaveBeenCalledWith("guidance_action_clicked", {
        readinessState: "gathering",
        experimentVariant: "control",
        actionText: "Review campaign targeting settings.",
        actionIndex: 1,
      });

      mockTrack.mockClear();

      // Click third action
      fireEvent.click(actionButtons[2]);

      expect(mockTrack).toHaveBeenCalledWith("guidance_action_clicked", {
        readinessState: "gathering",
        experimentVariant: "control",
        actionText: "Check landing page experience.",
        actionIndex: 2,
      });
    });

    it("should include experiment variant in action click", () => {
      render(
        <ZeroLeadGuidance
          guidance={baseGuidance}
          experimentVariant="actionable"
        />
      );

      mockTrack.mockClear();

      const actionButtons = screen.getAllByRole("button", {
        name: /Action \d+:/,
      });
      fireEvent.click(actionButtons[0]);

      expect(mockTrack).toHaveBeenCalledWith(
        "guidance_action_clicked",
        expect.objectContaining({
          experimentVariant: "actionable",
        })
      );
    });

    it("should track multiple clicks on same action", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      mockTrack.mockClear();

      const actionButtons = screen.getAllByRole("button", {
        name: /Action \d+:/,
      });

      fireEvent.click(actionButtons[0]);
      fireEvent.click(actionButtons[0]);
      fireEvent.click(actionButtons[0]);

      const actionClicks = mockTrack.mock.calls.filter(
        ([event]) => event === "guidance_action_clicked"
      );
      expect(actionClicks).toHaveLength(3);
    });
  });

  describe("guidance_feedback_submitted Event", () => {
    it("should track positive feedback", () => {
      const onFeedbackSubmit = jest.fn();

      render(
        <ZeroLeadGuidance
          guidance={baseGuidance}
          showFeedback={true}
          onFeedbackSubmit={onFeedbackSubmit}
        />
      );

      mockTrack.mockClear();

      const yesButton = screen.getByRole("button", {
        name: /Yes, this was helpful/,
      });
      fireEvent.click(yesButton);

      expect(mockTrack).toHaveBeenCalledWith("guidance_feedback_submitted", {
        readinessState: "gathering",
        experimentVariant: "control",
        helpful: true,
      });

      expect(onFeedbackSubmit).toHaveBeenCalledWith(true);
    });

    it("should track negative feedback", () => {
      const onFeedbackSubmit = jest.fn();

      render(
        <ZeroLeadGuidance
          guidance={baseGuidance}
          showFeedback={true}
          onFeedbackSubmit={onFeedbackSubmit}
        />
      );

      mockTrack.mockClear();

      const noButton = screen.getByRole("button", {
        name: /No, this was not helpful/,
      });
      fireEvent.click(noButton);

      expect(mockTrack).toHaveBeenCalledWith("guidance_feedback_submitted", {
        readinessState: "gathering",
        experimentVariant: "control",
        helpful: false,
      });

      expect(onFeedbackSubmit).toHaveBeenCalledWith(false);
    });

    it("should include experiment variant in feedback", () => {
      render(
        <ZeroLeadGuidance
          guidance={baseGuidance}
          experimentVariant="educational"
          showFeedback={true}
        />
      );

      mockTrack.mockClear();

      const yesButton = screen.getByRole("button", {
        name: /Yes, this was helpful/,
      });
      fireEvent.click(yesButton);

      expect(mockTrack).toHaveBeenCalledWith(
        "guidance_feedback_submitted",
        expect.objectContaining({
          experimentVariant: "educational",
        })
      );
    });

    it("should not show feedback section by default", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      expect(
        screen.queryByText("Was this guidance helpful?")
      ).not.toBeInTheDocument();
    });

    it("should work without onFeedbackSubmit callback", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} showFeedback={true} />);

      mockTrack.mockClear();

      const yesButton = screen.getByRole("button", {
        name: /Yes, this was helpful/,
      });

      // Should not throw
      expect(() => fireEvent.click(yesButton)).not.toThrow();

      expect(mockTrack).toHaveBeenCalledWith(
        "guidance_feedback_submitted",
        expect.objectContaining({
          helpful: true,
        })
      );
    });
  });

  describe("Event Sequencing", () => {
    it("should track view before dismiss", () => {
      const { unmount } = render(<ZeroLeadGuidance guidance={baseGuidance} />);

      unmount();

      const events = mockTrack.mock.calls.map(([event]) => event);
      const viewIndex = events.indexOf("guidance_viewed");
      const dismissIndex = events.indexOf("guidance_dismissed");

      expect(viewIndex).toBeLessThan(dismissIndex);
    });

    it("should track view, action, dismiss in order", () => {
      const { unmount } = render(<ZeroLeadGuidance guidance={baseGuidance} />);

      const actionButtons = screen.getAllByRole("button", {
        name: /Action \d+:/,
      });
      fireEvent.click(actionButtons[0]);

      unmount();

      const events = mockTrack.mock.calls.map(([event]) => event);

      expect(events).toEqual([
        "guidance_viewed",
        "guidance_action_clicked",
        "guidance_dismissed",
      ]);
    });

    it("should track view, feedback, dismiss in order", () => {
      const { unmount } = render(
        <ZeroLeadGuidance guidance={baseGuidance} showFeedback={true} />
      );

      const yesButton = screen.getByRole("button", {
        name: /Yes, this was helpful/,
      });
      fireEvent.click(yesButton);

      unmount();

      const events = mockTrack.mock.calls.map(([event]) => event);

      expect(events).toEqual([
        "guidance_viewed",
        "guidance_feedback_submitted",
        "guidance_dismissed",
      ]);
    });
  });

  describe("Rendering Verification", () => {
    it("should render headline correctly", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      expect(
        screen.getByText(
          "Gathering data — derived KPIs are temporarily hidden."
        )
      ).toBeInTheDocument();
    });

    it("should render all bullets", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      expect(
        screen.getByText("No verified leads captured in the current period.")
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Conversion tracking has not recorded a successful event yet."
        )
      ).toBeInTheDocument();
    });

    it("should render all actions as buttons", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      const actionButtons = screen.getAllByRole("button", {
        name: /Action \d+:/,
      });
      expect(actionButtons).toHaveLength(3);
    });

    it("should render gathering status badge", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      expect(screen.getByText("Gathering data")).toBeInTheDocument();
    });

    it("should render limited status badge", () => {
      const limitedGuidance: ZeroLeadGuidanceType = {
        ...baseGuidance,
        readinessState: "limited",
        variant: "limited", // Backwards compat
      };

      render(<ZeroLeadGuidance guidance={limitedGuidance} />);

      expect(screen.getByText("Limited data")).toBeInTheDocument();
    });

    it("should apply custom className", () => {
      const { container } = render(
        <ZeroLeadGuidance guidance={baseGuidance} className="custom-class" />
      );

      const section = container.querySelector("section");
      expect(section).toHaveClass("custom-class");
    });

    it("should have proper accessibility attributes", () => {
      render(<ZeroLeadGuidance guidance={baseGuidance} />);

      const section = screen.getByRole("region");
      expect(section).toHaveAttribute(
        "aria-label",
        "Zero-lead guidance callout"
      );
      expect(section).toHaveAttribute("aria-live", "polite");
    });
  });
});
