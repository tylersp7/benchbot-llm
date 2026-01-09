import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Recommendations } from "../../../../components/simplified/Recommendations";
import type { SimplifiedRecommendation } from "../../../../types/simplified-dashboard";

// Mock analytics
jest.mock("../../../../lib/analytics", () => ({
  track: jest.fn(),
}));

import { track } from "../../../../lib/analytics";

describe("Recommendations Component", () => {
  const createMockRecommendation = (
    overrides?: Partial<SimplifiedRecommendation>
  ): SimplifiedRecommendation => ({
    id: 1,
    title: "Increase Meta budget by 10%",
    estimatedImpact: "High",
    reason: "Meta campaigns are performing 20% above benchmark",
    priority: 1,
    category: "budget",
    ...overrides,
  });

  const createMockRecommendationWithExplainability =
    (): SimplifiedRecommendation => ({
      id: 2,
      title: "Optimize ad timing",
      estimatedImpact: "Medium",
      reason: "Peak engagement hours identified",
      priority: 2,
      category: "timing",
      explainability: {
        dataSignal: "Higher CTR between 9 AM and 11 AM",
        methodology: "Analyzed 30 days of click patterns",
        confidence: 85,
        supportingMetrics: [
          { name: "CTR", value: "4.2%", trend: "up" },
          { name: "Conversions", value: "128", trend: "up" },
        ],
        learnMoreUrl: "https://example.com/learn-more",
      },
    });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Empty State", () => {
    it("renders empty state when no recommendations", () => {
      render(<Recommendations data={[]} />);

      expect(
        screen.getByText(/No recommendations yet/)
      ).toBeInTheDocument();
    });
  });

  describe("Card Layout (default)", () => {
    it("renders recommendations in card layout by default", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.getByText("Recommendations")).toBeInTheDocument();
      expect(
        screen.getByText("Actions that could improve your results")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Increase Meta budget by 10%")
      ).toBeInTheDocument();
    });

    it("displays recommendation details correctly", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(
        screen.getByText("Meta campaigns are performing 20% above benchmark")
      ).toBeInTheDocument();
      expect(screen.getByText(/High/)).toBeInTheDocument();
    });

    it("shows priority badge for high priority items", () => {
      const data = [createMockRecommendation({ priority: 1 })];
      render(<Recommendations data={data} />);

      expect(screen.getByText("#1 Priority")).toBeInTheDocument();
    });

    it("does not show priority badge for low priority items", () => {
      const data = [createMockRecommendation({ priority: 5 })];
      render(<Recommendations data={data} />);

      expect(screen.queryByText("#1 Priority")).not.toBeInTheDocument();
    });

    it("renders next step message", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/Next step:/)).toBeInTheDocument();
    });
  });

  describe("List Layout", () => {
    it("renders recommendations in list layout", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} layout="list" />);

      expect(screen.getByText("Your Action Plan")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Suggested improvements based on your current performance"
        )
      ).toBeInTheDocument();
    });
  });

  describe("Category Icons", () => {
    it.each([
      ["budget", "💰"],
      ["targeting", "🎯"],
      ["creative", "🎨"],
      ["bidding", "📊"],
      ["timing", "⏱️"],
    ])("displays correct icon for %s category", (category, expectedIcon) => {
      const data = [
        createMockRecommendation({
          category: category as SimplifiedRecommendation["category"],
        }),
      ];
      render(<Recommendations data={data} />);

      expect(screen.getByText(expectedIcon)).toBeInTheDocument();
    });
  });

  describe("Impact Styling", () => {
    it("applies high impact styling", () => {
      const data = [
        createMockRecommendation({ estimatedImpact: "High impact expected" }),
      ];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/High impact expected/)).toBeInTheDocument();
    });

    it("applies medium impact styling for unspecified impact", () => {
      const data = [
        createMockRecommendation({ estimatedImpact: "Moderate improvement" }),
      ];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/Moderate improvement/)).toBeInTheDocument();
    });

    it("applies low impact styling", () => {
      const data = [
        createMockRecommendation({ estimatedImpact: "Low but helpful" }),
      ];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/Low but helpful/)).toBeInTheDocument();
    });
  });

  describe("Explainability Panel", () => {
    it('shows "Why?" button when explainability data exists', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      expect(screen.getByText("Why?")).toBeInTheDocument();
    });

    it('does not show "Why?" button when no explainability data', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.queryByText("Why?")).not.toBeInTheDocument();
    });

    it("expands explainability panel on click", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));

      expect(screen.getByText("Why this recommendation?")).toBeInTheDocument();
      expect(
        screen.getByText("Higher CTR between 9 AM and 11 AM")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Analyzed 30 days of click patterns")
      ).toBeInTheDocument();
    });

    it("shows confidence bar in explainability panel", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));

      expect(screen.getByText("85%")).toBeInTheDocument();
    });

    it("shows supporting metrics in explainability panel", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));

      // Component renders metric.name and metric.value separately
      expect(screen.getByText("CTR:")).toBeInTheDocument();
      expect(screen.getByText("4.2%")).toBeInTheDocument();
      expect(screen.getByText("Conversions:")).toBeInTheDocument();
      expect(screen.getByText("128")).toBeInTheDocument();
    });

    it("shows learn more link when available", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));

      const link = screen.getByRole("link", { name: /Learn more/i });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute("href", "https://example.com/learn-more");
    });

    it("collapses explainability panel on close button click", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));
      expect(screen.getByText("Why this recommendation?")).toBeInTheDocument();

      fireEvent.click(screen.getByLabelText("Close explanation"));
      expect(
        screen.queryByText("Why this recommendation?")
      ).not.toBeInTheDocument();
    });

    it("toggles button text when expanded", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      expect(screen.getByText("Why?")).toBeInTheDocument();

      fireEvent.click(screen.getByText("Why?"));
      expect(screen.getByText("Hide")).toBeInTheDocument();
    });
  });

  describe("Industry Filtering", () => {
    it("filters recommendations by industry", () => {
      const data = [
        createMockRecommendation({
          id: 1,
          title: "E-commerce tip",
          industries: ["ecommerce"],
        }),
        createMockRecommendation({
          id: 2,
          title: "General tip",
          industries: [],
        }),
        createMockRecommendation({
          id: 3,
          title: "Healthcare tip",
          industries: ["healthcare"],
        }),
      ];
      render(<Recommendations data={data} industry="ecommerce" />);

      expect(screen.getByText("E-commerce tip")).toBeInTheDocument();
      expect(screen.getByText("General tip")).toBeInTheDocument();
      expect(screen.queryByText("Healthcare tip")).not.toBeInTheDocument();
    });
  });

  describe("Priority Sorting", () => {
    it("sorts recommendations by priority", () => {
      const data = [
        createMockRecommendation({ id: 1, title: "Third", priority: 3 }),
        createMockRecommendation({ id: 2, title: "First", priority: 1 }),
        createMockRecommendation({ id: 3, title: "Second", priority: 2 }),
      ];
      render(<Recommendations data={data} />);

      const titles = screen.getAllByRole("heading", { level: 3 });
      expect(titles[0]).toHaveTextContent("First");
      expect(titles[1]).toHaveTextContent("Second");
      expect(titles[2]).toHaveTextContent("Third");
    });
  });

  describe("Action Links", () => {
    it("renders action link when provided", () => {
      const data = [
        createMockRecommendation({
          action: {
            label: "Go to Meta Ads",
            type: "link",
            url: "https://facebook.com/ads",
          },
        }),
      ];
      render(<Recommendations data={data} />);

      const link = screen.getByText(/Go to Meta Ads/);
      expect(link).toBeInTheDocument();
      expect(link.closest("a")).toHaveAttribute(
        "href",
        "https://facebook.com/ads"
      );
    });
  });

  describe("Analytics Tracking", () => {
    it("tracks recommendation view on mount", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(track).toHaveBeenCalledWith(
        "recommendation_viewed",
        expect.objectContaining({
          count: 1,
          layout: "cards",
        })
      );
    });

    it("tracks explainability panel expansion", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));

      expect(track).toHaveBeenCalledWith(
        "recommendation_explainability_viewed",
        expect.objectContaining({
          recommendationId: 2,
          title: "Optimize ad timing",
          category: "timing",
        })
      );
    });

    it("tracks action link clicks", () => {
      const data = [
        createMockRecommendation({
          action: {
            label: "Go to Meta",
            type: "link",
            url: "https://meta.com",
          },
        }),
      ];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText(/Go to Meta/));

      expect(track).toHaveBeenCalledWith(
        "recommendation_clicked",
        expect.objectContaining({
          recommendationId: 1,
          actionLabel: "Go to Meta",
        })
      );
    });
  });

  describe("Accessibility", () => {
    it("has proper heading structure", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
    });

    it("has accessible close button in explainability panel", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));

      expect(screen.getByLabelText("Close explanation")).toBeInTheDocument();
    });

    it("has proper link accessibility for learn more", () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText("Why?"));

      const link = screen.getByRole("link", { name: /Learn more/i });
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(link).toHaveAttribute("target", "_blank");
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // V2 Tests: Enhanced Recommendations with Filter/Sort/Lock
  // ─────────────────────────────────────────────────────────────────────────────

  const createV2Recommendation = (
    overrides?: Partial<SimplifiedRecommendation>
  ): SimplifiedRecommendation => ({
    id: 100,
    title: "V2 Test Recommendation",
    estimatedImpact: "High impact",
    reason: "This is a V2 test recommendation",
    priority: 1,
    category: "budget",
    impactScore: 4,
    confidenceScore: 3,
    urgency: "medium",
    riskLevel: "low",
    locked: false,
    evidence: ["CPA decreased 15%", "Spend up 20%"],
    expectedOutcome: {
      metric: "CPA",
      direction: "improve",
      rangePct: [10, 20],
    },
    ...overrides,
  });

  describe("V2 Filter Controls", () => {
    it("does not show filter controls by default", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);
      expect(screen.queryByLabelText("Sort:")).not.toBeInTheDocument();
    });

    it("shows filter controls when showFilters is true", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} showFilters />);
      expect(screen.getByLabelText("Sort")).toBeInTheDocument();
      expect(screen.getByLabelText("Category")).toBeInTheDocument();
      expect(screen.getByLabelText("Urgency")).toBeInTheDocument();
    });

    it("sorts by impact when selected", () => {
      const data = [
        createV2Recommendation({
          id: 1,
          title: "Low Impact",
          impactScore: 2,
          priority: 1,
        }),
        createV2Recommendation({
          id: 2,
          title: "High Impact",
          impactScore: 5,
          priority: 2,
        }),
      ];
      render(<Recommendations data={data} showFilters />);

      const sortSelect = screen.getByLabelText("Sort");
      fireEvent.change(sortSelect, { target: { value: "impact" } });

      const titles = screen.getAllByRole("heading", { level: 3 });
      expect(titles[0]).toHaveTextContent("High Impact");
    });

    it("sorts by confidence when selected", () => {
      const data = [
        createV2Recommendation({
          id: 1,
          title: "Low Confidence",
          confidenceScore: 1,
          priority: 1,
        }),
        createV2Recommendation({
          id: 2,
          title: "High Confidence",
          confidenceScore: 5,
          priority: 2,
        }),
      ];
      render(<Recommendations data={data} showFilters />);

      const sortSelect = screen.getByLabelText("Sort");
      fireEvent.change(sortSelect, { target: { value: "confidence" } });

      const titles = screen.getAllByRole("heading", { level: 3 });
      expect(titles[0]).toHaveTextContent("High Confidence");
    });

    it("sorts by urgency when selected", () => {
      const data = [
        createV2Recommendation({
          id: 1,
          title: "Low Urgency",
          urgency: "low",
          priority: 1,
        }),
        createV2Recommendation({
          id: 2,
          title: "High Urgency",
          urgency: "high",
          priority: 2,
        }),
      ];
      render(<Recommendations data={data} showFilters />);

      const sortSelect = screen.getByLabelText("Sort");
      fireEvent.change(sortSelect, { target: { value: "urgency" } });

      const titles = screen.getAllByRole("heading", { level: 3 });
      expect(titles[0]).toHaveTextContent("High Urgency");
    });

    it("filters by category", () => {
      const data = [
        createMockRecommendation({
          id: 1,
          title: "Budget Rec",
          category: "budget",
        }),
        createMockRecommendation({
          id: 2,
          title: "Targeting Rec",
          category: "targeting",
        }),
      ];
      render(<Recommendations data={data} showFilters />);

      const categorySelect = screen.getByLabelText("Category");
      fireEvent.change(categorySelect, { target: { value: "budget" } });

      expect(screen.getByText("Budget Rec")).toBeInTheDocument();
      expect(screen.queryByText("Targeting Rec")).not.toBeInTheDocument();
    });

    it("filters by urgency", () => {
      const data = [
        createV2Recommendation({
          id: 1,
          title: "High Urgency",
          urgency: "high",
        }),
        createV2Recommendation({ id: 2, title: "Low Urgency", urgency: "low" }),
      ];
      render(<Recommendations data={data} showFilters />);

      const urgencySelect = screen.getByLabelText("Urgency");
      fireEvent.change(urgencySelect, { target: { value: "high" } });

      expect(screen.getByText("High Urgency")).toBeInTheDocument();
      expect(screen.queryByText("Low Urgency")).not.toBeInTheDocument();
    });
  });

  describe("V2 Urgency Badges", () => {
    it("shows fire emoji for high urgency recommendations", () => {
      const data = [createV2Recommendation({ urgency: "high" })];
      render(<Recommendations data={data} />);
      expect(screen.getByText("🔥")).toBeInTheDocument();
    });

    it("shows clock emoji for medium urgency recommendations", () => {
      const data = [createV2Recommendation({ urgency: "medium" })];
      render(<Recommendations data={data} />);
      expect(screen.getByText("⏰")).toBeInTheDocument();
    });

    it("does not show urgency badge for low urgency", () => {
      const data = [createV2Recommendation({ urgency: "low" })];
      render(<Recommendations data={data} />);
      expect(screen.queryByText("🔥")).not.toBeInTheDocument();
      expect(screen.queryByText("⏰")).not.toBeInTheDocument();
    });
  });

  describe("V2 Expected Outcome", () => {
    it("shows expected outcome for unlocked recommendations", () => {
      const data = [
        createV2Recommendation({
          locked: false,
          expectedOutcome: {
            metric: "CPA",
            direction: "improve",
            rangePct: [10, 20],
          },
          evidence: [], // Clear evidence to avoid CPA collision
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.getByText(/Expected/)).toBeInTheDocument();
      expect(screen.getByText(/↑ Improve/)).toBeInTheDocument();
      expect(screen.getByText(/CPA by 10-20%/)).toBeInTheDocument();
    });

    it("hides expected outcome for locked recommendations", () => {
      const data = [
        createV2Recommendation({
          locked: true,
          expectedOutcome: {
            metric: "CPA",
            direction: "improve",
            rangePct: [10, 20],
          },
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.queryByText(/Expected/)).not.toBeInTheDocument();
    });

    it("shows correct direction icon for increase", () => {
      const data = [
        createV2Recommendation({
          expectedOutcome: {
            metric: "Conversions",
            direction: "increase",
            rangePct: [15, 25],
          },
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.getByText(/↑ Increase/)).toBeInTheDocument();
    });

    it("shows correct direction icon for decrease", () => {
      const data = [
        createV2Recommendation({
          expectedOutcome: {
            metric: "Spend",
            direction: "decrease",
            rangePct: [5, 10],
          },
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.getByText(/↓ Decrease/)).toBeInTheDocument();
    });

    it("shows correct direction for reduce_waste", () => {
      const data = [
        createV2Recommendation({
          expectedOutcome: {
            metric: "Spend",
            direction: "reduce_waste",
            rangePct: [5, 15],
          },
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.getByText(/↓ Reduce/)).toBeInTheDocument();
    });
  });

  describe("V2 Evidence Chips", () => {
    it("shows evidence chips for unlocked recommendations", () => {
      const data = [
        createV2Recommendation({
          locked: false,
          evidence: ["CPA decreased 15%", "Spend up 20%", "CTR improved"],
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.getByText("CPA decreased 15%")).toBeInTheDocument();
      expect(screen.getByText("Spend up 20%")).toBeInTheDocument();
      expect(screen.getByText("CTR improved")).toBeInTheDocument();
    });

    it("hides evidence chips for locked recommendations", () => {
      const data = [
        createV2Recommendation({
          locked: true,
          evidence: ["CPA decreased 15%"],
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.queryByText("CPA decreased 15%")).not.toBeInTheDocument();
    });

    it("limits evidence chips to 3", () => {
      const data = [
        createV2Recommendation({
          evidence: [
            "Evidence 1",
            "Evidence 2",
            "Evidence 3",
            "Evidence 4",
            "Evidence 5",
          ],
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.getByText("Evidence 1")).toBeInTheDocument();
      expect(screen.getByText("Evidence 2")).toBeInTheDocument();
      expect(screen.getByText("Evidence 3")).toBeInTheDocument();
      expect(screen.queryByText("Evidence 4")).not.toBeInTheDocument();
    });
  });

  describe("V2 Lock Overlay", () => {
    it("shows lock overlay for locked recommendations", () => {
      const data = [createV2Recommendation({ locked: true })];
      render(<Recommendations data={data} />);
      expect(screen.getByText("🔒")).toBeInTheDocument();
      expect(
        screen.getByText(/Unlock full recommendation details/)
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Upgrade to Pro/i })
      ).toBeInTheDocument();
    });

    it("does not show lock overlay for unlocked recommendations", () => {
      const data = [createV2Recommendation({ locked: false })];
      render(<Recommendations data={data} />);
      expect(
        screen.queryByText(/Unlock full recommendation details/)
      ).not.toBeInTheDocument();
    });

    it("calls onUpgradeClick when upgrade button is clicked", () => {
      const onUpgradeClick = jest.fn();
      const data = [createV2Recommendation({ locked: true })];
      render(<Recommendations data={data} onUpgradeClick={onUpgradeClick} />);

      fireEvent.click(screen.getByRole("button", { name: /Upgrade to Pro/i }));
      expect(onUpgradeClick).toHaveBeenCalled();
    });

    it("tracks upgrade click event", () => {
      const data = [
        createV2Recommendation({ id: 42, title: "Locked Rec", locked: true }),
      ];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByRole("button", { name: /Upgrade to Pro/i }));
      expect(track).toHaveBeenCalledWith("recommendation_upgrade_clicked", {
        recommendationId: 42,
        title: "Locked Rec",
      });
    });

    it("hides explainability button for locked recommendations", () => {
      const data = [
        createV2Recommendation({
          locked: true,
          explainability: {
            dataSignal: "Test signal",
            methodology: "Test method",
            confidence: 85,
          },
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.queryByText("Why?")).not.toBeInTheDocument();
    });

    it("hides action button for locked recommendations", () => {
      const data = [
        createV2Recommendation({
          locked: true,
          action: { label: "Take Action", type: "link", url: "/action" },
        }),
      ];
      render(<Recommendations data={data} />);
      expect(screen.queryByText("Take Action")).not.toBeInTheDocument();
    });
  });

  describe("V2 Lock Overlay (List Layout)", () => {
    it("shows lock overlay in list layout", () => {
      const data = [createV2Recommendation({ locked: true })];
      render(<Recommendations data={data} layout="list" />);
      expect(screen.getByText("🔒")).toBeInTheDocument();
      expect(screen.getByText(/Upgrade to unlock/)).toBeInTheDocument();
    });

    it("shows urgency badge in list layout", () => {
      const data = [createV2Recommendation({ urgency: "high" })];
      render(<Recommendations data={data} layout="list" />);
      expect(screen.getByText("🔥")).toBeInTheDocument();
    });

    it("shows expected outcome in list layout", () => {
      const data = [
        createV2Recommendation({
          expectedOutcome: {
            metric: "ROAS",
            direction: "increase",
            rangePct: [20, 30],
          },
        }),
      ];
      render(<Recommendations data={data} layout="list" />);
      expect(screen.getByText(/Expected/)).toBeInTheDocument();
      expect(screen.getByText(/ROAS/)).toBeInTheDocument();
    });

    it("shows filter controls in list layout when enabled", () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} layout="list" showFilters />);
      expect(screen.getByLabelText("Sort")).toBeInTheDocument();
    });
  });
});
