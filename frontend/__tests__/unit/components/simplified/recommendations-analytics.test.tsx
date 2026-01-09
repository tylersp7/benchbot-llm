/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Recommendations } from "../../../../components/simplified/Recommendations";
import { track } from "../../../../lib/analytics";
import type { SimplifiedRecommendation } from "../../../../types/simplified-dashboard";

// Mock analytics
jest.mock("../../../../lib/analytics", () => ({
  track: jest.fn(),
}));

describe("Recommendations Analytics", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockRecommendations: SimplifiedRecommendation[] = [
    {
      id: 1,
      title: "Increase Meta budget by 10%",
      estimatedImpact: "High - +15% leads",
      reason: "Your Meta campaigns are performing above average.",
      priority: 1,
      category: "budget",
      explainability: {
        dataSignal: "Meta ROAS is 2.5x above account average",
        methodology: "Compared last 30 days performance to historical baseline",
        confidence: 85,
        supportingMetrics: [
          { name: "ROAS", value: "3.2x", trend: "up" },
          { name: "CTR", value: "2.1%", trend: "up" },
        ],
      },
      action: {
        label: "Adjust budget",
        type: "link",
        url: "/settings/budget",
      },
    },
    {
      id: 2,
      title: "Expand to new ZIP codes",
      estimatedImpact: "Medium - +8% reach",
      reason: "Similar demographics in adjacent areas.",
      priority: 2,
      category: "targeting",
    },
  ];

  it("tracks recommendation_viewed on mount", async () => {
    render(<Recommendations data={mockRecommendations} />);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("recommendation_viewed", {
        count: 2,
        layout: "cards",
        industry: "all",
      });
    });
  });

  it("tracks recommendation_viewed with custom layout", async () => {
    render(<Recommendations data={mockRecommendations} layout="list" />);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("recommendation_viewed", {
        count: 2,
        layout: "list",
        industry: "all",
      });
    });
  });

  it("tracks recommendation_viewed with industry filter", async () => {
    render(<Recommendations data={mockRecommendations} industry="retail" />);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "recommendation_viewed",
        expect.objectContaining({
          industry: "retail",
        })
      );
    });
  });

  it("tracks explainability panel opening", async () => {
    render(<Recommendations data={mockRecommendations} />);

    // Find and click "Why?" button
    const whyButton = screen.getByRole("button", { name: /why/i });
    fireEvent.click(whyButton);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "recommendation_explainability_viewed",
        {
          recommendationId: 1,
          title: "Increase Meta budget by 10%",
          category: "budget",
        }
      );
    });
  });

  it("does not track when closing explainability panel", async () => {
    render(<Recommendations data={mockRecommendations} />);

    // Open the panel
    const whyButton = screen.getByRole("button", { name: /why/i });
    fireEvent.click(whyButton);

    jest.clearAllMocks();

    // Close the panel (click "Hide" button)
    const hideButton = screen.getByRole("button", { name: /hide/i });
    fireEvent.click(hideButton);

    // Should not track closing
    expect(track).not.toHaveBeenCalledWith(
      "recommendation_explainability_viewed",
      expect.anything()
    );
  });

  it("tracks action button clicks", async () => {
    render(<Recommendations data={mockRecommendations} />);

    // Find and click the action link
    const actionLink = screen.getByText(/Adjust budget/i);
    fireEvent.click(actionLink);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith("recommendation_clicked", {
        recommendationId: 1,
        title: "Increase Meta budget by 10%",
        category: "budget",
        actionLabel: "Adjust budget",
      });
    });
  });

  it("does not track for recommendations without actions", async () => {
    const dataWithoutActions: SimplifiedRecommendation[] = [
      {
        id: 3,
        title: "Test recommendation",
        estimatedImpact: "Low",
        reason: "Test reason",
      },
    ];

    render(<Recommendations data={dataWithoutActions} />);

    // No action link to click, so no recommendation_clicked event
    expect(track).not.toHaveBeenCalledWith(
      "recommendation_clicked",
      expect.anything()
    );
  });

  it("tracks correctly in list layout", async () => {
    render(<Recommendations data={mockRecommendations} layout="list" />);

    // Find "Why?" button in list layout
    const whyButton = screen.getAllByRole("button", { name: /why/i })[0];
    fireEvent.click(whyButton);

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "recommendation_explainability_viewed",
        expect.objectContaining({
          recommendationId: 1,
        })
      );
    });
  });

  it("handles recommendations with no explainability gracefully", () => {
    const dataWithoutExplainability: SimplifiedRecommendation[] = [
      {
        id: 4,
        title: "Simple recommendation",
        estimatedImpact: "Medium",
        reason: "Simple reason without explainability data",
      },
    ];

    render(<Recommendations data={dataWithoutExplainability} />);

    // Should render without "Why?" button
    expect(
      screen.queryByRole("button", { name: /why/i })
    ).not.toBeInTheDocument();
  });

  it("does not track when data is empty", () => {
    render(<Recommendations data={[]} />);

    // Should not track recommendation_viewed for empty data
    expect(track).not.toHaveBeenCalledWith(
      "recommendation_viewed",
      expect.anything()
    );
  });

  it("renders priority badge for high priority recommendations", () => {
    render(<Recommendations data={mockRecommendations} />);

    // Priority badge may appear multiple times, just check it exists
    expect(screen.getAllByText("#1 Priority").length).toBeGreaterThan(0);
  });

  it("shows category icons", () => {
    render(<Recommendations data={mockRecommendations} />);

    // Budget category icon is emoji
    expect(screen.getByText("💰")).toBeInTheDocument();
  });

  it("displays supporting metrics in explainability panel", async () => {
    render(<Recommendations data={mockRecommendations} />);

    fireEvent.click(screen.getByRole("button", { name: /why/i }));

    await waitFor(() => {
      // Component renders metric.name and metric.value separately
      expect(screen.getByText("ROAS:")).toBeInTheDocument();
      expect(screen.getByText("3.2x")).toBeInTheDocument();
    });
  });

  it("displays confidence score in explainability panel", async () => {
    render(<Recommendations data={mockRecommendations} />);

    fireEvent.click(screen.getByRole("button", { name: /why/i }));

    await waitFor(() => {
      expect(screen.getByText("85%")).toBeInTheDocument();
    });
  });
});
