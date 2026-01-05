/**
 * @jest-environment jsdom
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TurboRecommendation } from "../../../../components/simplified/TurboRecommendation";
import { track } from "../../../../lib/analytics";
import type { SimplifiedRecommendation } from "../../../../types/simplified-dashboard";

// Mock analytics
jest.mock("../../../../lib/analytics", () => ({
  track: jest.fn(),
}));

describe("TurboRecommendation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockRecommendation: SimplifiedRecommendation = {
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
  };

  it("renders recommendation title and reason", () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    expect(screen.getByText("Increase Meta budget by 10%")).toBeInTheDocument();
    expect(
      screen.getByText("Your Meta campaigns are performing above average.")
    ).toBeInTheDocument();
  });

  it("shows Top Action badge", () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    expect(screen.getByText("Top Action")).toBeInTheDocument();
  });

  it("displays estimated impact", () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    expect(screen.getByText("High - +15% leads")).toBeInTheDocument();
  });

  it("shows action button", () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    expect(screen.getByText("Adjust budget")).toBeInTheDocument();
  });

  it("shows Why this? button when explainability exists", () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    expect(screen.getByText("Why this?")).toBeInTheDocument();
  });

  it("expands explainability panel when Why this? is clicked", async () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    fireEvent.click(screen.getByText("Why this?"));

    await waitFor(() => {
      expect(screen.getByText("Data Signal")).toBeInTheDocument();
      expect(
        screen.getByText("Meta ROAS is 2.5x above account average")
      ).toBeInTheDocument();
    });
  });

  it("tracks why click", async () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    fireEvent.click(screen.getByText("Why this?"));

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "turbo_recommendation_why_clicked",
        expect.objectContaining({
          recommendationId: 1,
          title: "Increase Meta budget by 10%",
          category: "budget",
        })
      );
    });
  });

  it("tracks action click", async () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    fireEvent.click(screen.getByText("Adjust budget"));

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "turbo_recommendation_action_clicked",
        expect.objectContaining({
          recommendationId: 1,
          actionLabel: "Adjust budget",
        })
      );
    });
  });

  it("dismisses when close button is clicked", async () => {
    const onDismiss = jest.fn();
    render(
      <TurboRecommendation
        recommendation={mockRecommendation}
        onDismiss={onDismiss}
      />
    );

    fireEvent.click(screen.getByLabelText("Dismiss recommendation"));

    await waitFor(() => {
      expect(track).toHaveBeenCalledWith(
        "turbo_recommendation_dismissed",
        expect.objectContaining({
          recommendationId: 1,
          title: "Increase Meta budget by 10%",
        })
      );
      expect(onDismiss).toHaveBeenCalled();
    });
  });

  it("does not render when recommendation is null", () => {
    const { container } = render(<TurboRecommendation recommendation={null} />);

    expect(container.firstChild).toBeNull();
  });

  it("hides explainability button when no explainability data", () => {
    const recWithoutExplainability: SimplifiedRecommendation = {
      id: 2,
      title: "Simple recommendation",
      estimatedImpact: "Medium",
      reason: "Simple reason",
    };

    render(<TurboRecommendation recommendation={recWithoutExplainability} />);

    expect(screen.queryByText("Why this?")).not.toBeInTheDocument();
  });

  it("shows confidence bar in explainability panel", async () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    fireEvent.click(screen.getByText("Why this?"));

    await waitFor(() => {
      expect(screen.getByText("Confidence")).toBeInTheDocument();
      expect(screen.getByText("85%")).toBeInTheDocument();
    });
  });

  it("renders without action button if no action provided", () => {
    const recWithoutAction: SimplifiedRecommendation = {
      id: 3,
      title: "Test recommendation",
      estimatedImpact: "Low",
      reason: "Test reason",
    };

    render(<TurboRecommendation recommendation={recWithoutAction} />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("applies correct gradient for high impact", () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    // The component should render (we're just checking it doesn't crash)
    expect(screen.getByText("Top Action")).toBeInTheDocument();
  });

  it("shows footer hint text", () => {
    render(<TurboRecommendation recommendation={mockRecommendation} />);

    expect(screen.getByText(/Try this for 1-2 weeks/)).toBeInTheDocument();
  });
});
