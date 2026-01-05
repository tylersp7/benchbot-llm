/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  WeeklyTipsBanner,
  WeeklyTip,
} from "../../../../components/simplified/WeeklyTipsBanner";
import { track } from "../../../../lib/analytics";

// Mock analytics
jest.mock("../../../../lib/analytics", () => ({
  track: jest.fn(),
}));

describe("WeeklyTipsBanner", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockTips: WeeklyTip[] = [
    {
      id: "tip-1",
      text: "Swap image on Instagram Ad #2",
      category: "creative",
      actionUrl: "/ads/instagram/2",
      reason: "This ad has lower engagement than similar creatives",
    },
    {
      id: "tip-2",
      text: "Shift $20 budget from TikTok to Meta",
      category: "budget",
      reason: "Meta ROAS is 2x higher than TikTok this week",
    },
    {
      id: "tip-3",
      text: "Try posting at 6 PM instead of 9 AM",
      category: "timing",
      reason: "Your audience is most active in the evening",
    },
  ];

  it("renders banner with title", () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    expect(screen.getByText("This Week's Quick Wins")).toBeInTheDocument();
  });

  it("renders custom title", () => {
    render(<WeeklyTipsBanner tips={mockTips} title="Weekly Actions" />);

    expect(screen.getByText("Weekly Actions")).toBeInTheDocument();
  });

  it("displays all tips", () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    expect(
      screen.getByText("Swap image on Instagram Ad #2")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Shift $20 budget from TikTok to Meta")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Try posting at 6 PM instead of 9 AM")
    ).toBeInTheDocument();
  });

  it("tracks tips viewed on mount", async () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("weekly_tips_viewed", {
        tipCount: 3,
        tipIds: "tip-1,tip-2,tip-3",
      });
    });
  });

  it("shows why? button for tips with reasons", () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    const whyButtons = screen.getAllByText("why?");
    expect(whyButtons.length).toBe(3);
  });

  it("expands tip reason when why? is clicked", async () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    const whyButtons = screen.getAllByText("why?");
    fireEvent.click(whyButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText("This ad has lower engagement than similar creatives")
      ).toBeInTheDocument();
    });
  });

  it("tracks why click", async () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    const whyButtons = screen.getAllByText("why?");
    fireEvent.click(whyButtons[0]);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "weekly_tip_why_clicked",
        expect.objectContaining({
          tipId: "tip-1",
          text: "Swap image on Instagram Ad #2",
        })
      );
    });
  });

  it("renders tip as link when actionUrl is provided", () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    const link = screen.getByRole("link", {
      name: "Swap image on Instagram Ad #2",
    });
    expect(link).toHaveAttribute("href", "/ads/instagram/2");
  });

  it("renders tip as span when no actionUrl", () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    // Second tip has no actionUrl, should be a span
    expect(
      screen.getByText("Shift $20 budget from TikTok to Meta")
    ).not.toHaveAttribute("href");
  });

  it("tracks tip click", async () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    fireEvent.click(screen.getByText("Swap image on Instagram Ad #2"));

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "weekly_tip_clicked",
        expect.objectContaining({
          tipId: "tip-1",
          category: "creative",
        })
      );
    });
  });

  it("dismisses banner when close button is clicked", async () => {
    const onDismiss = jest.fn();
    render(<WeeklyTipsBanner tips={mockTips} onDismiss={onDismiss} />);

    fireEvent.click(screen.getByLabelText("Dismiss tips"));

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("weekly_tips_dismissed", {
        tipCount: 3,
      });
      expect(onDismiss).toHaveBeenCalled();
    });
  });

  it("does not render when tips array is empty", () => {
    const { container } = render(<WeeklyTipsBanner tips={[]} />);

    expect(container.firstChild).toBeNull();
  });

  it("limits display to 3 tips", () => {
    const manyTips: WeeklyTip[] = [
      { id: "1", text: "Tip 1", category: "budget" },
      { id: "2", text: "Tip 2", category: "creative" },
      { id: "3", text: "Tip 3", category: "timing" },
      { id: "4", text: "Tip 4", category: "targeting" },
      { id: "5", text: "Tip 5", category: "general" },
    ];

    render(<WeeklyTipsBanner tips={manyTips} />);

    expect(screen.getByText("Tip 1")).toBeInTheDocument();
    expect(screen.getByText("Tip 2")).toBeInTheDocument();
    expect(screen.getByText("Tip 3")).toBeInTheDocument();
    expect(screen.queryByText("Tip 4")).not.toBeInTheDocument();
    expect(screen.queryByText("Tip 5")).not.toBeInTheDocument();
  });

  it("shows category emoji for budget tips", () => {
    render(
      <WeeklyTipsBanner
        tips={[{ id: "1", text: "Budget tip", category: "budget" }]}
      />
    );

    // Money emoji for budget
    expect(screen.getByText("💰")).toBeInTheDocument();
  });

  it("shows category emoji for creative tips", () => {
    render(
      <WeeklyTipsBanner
        tips={[{ id: "1", text: "Creative tip", category: "creative" }]}
      />
    );

    // Art emoji for creative
    expect(screen.getByText("🎨")).toBeInTheDocument();
  });

  it("shows category emoji for targeting tips", () => {
    render(
      <WeeklyTipsBanner
        tips={[{ id: "1", text: "Targeting tip", category: "targeting" }]}
      />
    );

    // Target emoji for targeting
    expect(screen.getByText("🎯")).toBeInTheDocument();
  });

  it("shows category emoji for timing tips", () => {
    render(
      <WeeklyTipsBanner
        tips={[{ id: "1", text: "Timing tip", category: "timing" }]}
      />
    );

    // Clock emoji for timing
    expect(screen.getByText("⏰")).toBeInTheDocument();
  });

  it("shows category emoji for general tips", () => {
    render(
      <WeeklyTipsBanner
        tips={[{ id: "1", text: "General tip", category: "general" }]}
      />
    );

    // Lightbulb emoji for general
    expect(screen.getByText("💡")).toBeInTheDocument();
  });

  it("shows pro tip footer", () => {
    render(<WeeklyTipsBanner tips={mockTips} />);

    expect(screen.getByText(/Pro tip:/)).toBeInTheDocument();
    expect(
      screen.getByText(/Focus on one change at a time/)
    ).toBeInTheDocument();
  });

  it("hides why button when tip has no reason", () => {
    const tipWithoutReason: WeeklyTip[] = [
      { id: "1", text: "Tip without reason", category: "budget" },
    ];

    render(<WeeklyTipsBanner tips={tipWithoutReason} />);

    expect(screen.queryByText("why?")).not.toBeInTheDocument();
  });

  it("does not track when tips is null", () => {
    // @ts-expect-error - Testing null case
    render(<WeeklyTipsBanner tips={null} />);

    expect(track).not.toHaveBeenCalledWith(
      "weekly_tips_viewed",
      expect.anything()
    );
  });
});
