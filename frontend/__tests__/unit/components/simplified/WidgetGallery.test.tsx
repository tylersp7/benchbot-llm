import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import {
  WidgetGallery,
  DEFAULT_ESSENTIALS_WIDGETS,
  AvailableWidget,
} from "../../../../components/simplified/WidgetGallery";

describe("WidgetGallery Component", () => {
  const createMockWidgets = (): AvailableWidget[] => [
    {
      id: "widget-1",
      name: "Performance Chart",
      description: "View your overall performance",
      icon: "📊",
      category: "performance",
    },
    {
      id: "widget-2",
      name: "Revenue Forecast",
      description: "Projected revenue for next 30 days",
      icon: "📈",
      category: "forecast",
    },
    {
      id: "widget-3",
      name: "Top Trends",
      description: "What is trending in your industry",
      icon: "📉",
      category: "trends",
    },
    {
      id: "widget-4",
      name: "Smart Tips",
      description: "Actionable recommendations",
      icon: "💡",
      category: "recommendations",
    },
  ];

  const mockOnAddWidget = jest.fn();
  const mockOnReorder = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("Inline Variant (default)", () => {
    it("renders header and description", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      expect(screen.getByText("📚 More Insights")).toBeInTheDocument();
      expect(
        screen.getByText("Customize your dashboard with additional widgets")
      ).toBeInTheDocument();
    });

    it("renders all available widgets", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      expect(screen.getByText("Performance Chart")).toBeInTheDocument();
      expect(screen.getByText("Revenue Forecast")).toBeInTheDocument();
      expect(screen.getByText("Top Trends")).toBeInTheDocument();
      expect(screen.getByText("Smart Tips")).toBeInTheDocument();
    });

    it("displays widget descriptions", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      expect(
        screen.getByText("View your overall performance")
      ).toBeInTheDocument();
    });

    it("displays widget icons", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      expect(screen.getByText("📊")).toBeInTheDocument();
      expect(screen.getByText("📈")).toBeInTheDocument();
    });
  });

  describe("Category Filtering", () => {
    it("renders category filter buttons", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      expect(screen.getByText("All")).toBeInTheDocument();
      expect(screen.getByText("📊 Performance")).toBeInTheDocument();
      expect(screen.getByText("📈 Forecasts")).toBeInTheDocument();
      expect(screen.getByText("📉 Trends")).toBeInTheDocument();
      expect(screen.getByText("💡 Recommendations")).toBeInTheDocument();
    });

    it("filters widgets by category when clicked", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      // Click on Forecasts category
      fireEvent.click(screen.getByText("📈 Forecasts"));

      // Only forecast widgets should be visible
      expect(screen.getByText("Revenue Forecast")).toBeInTheDocument();
      expect(screen.queryByText("Performance Chart")).not.toBeInTheDocument();
      expect(screen.queryByText("Top Trends")).not.toBeInTheDocument();
    });

    it("shows all widgets when All filter is clicked", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      // First filter by category
      fireEvent.click(screen.getByText("📈 Forecasts"));
      expect(screen.queryByText("Performance Chart")).not.toBeInTheDocument();

      // Then click All
      fireEvent.click(screen.getByText("All"));
      expect(screen.getByText("Performance Chart")).toBeInTheDocument();
      expect(screen.getByText("Revenue Forecast")).toBeInTheDocument();
    });

    it("applies active styling to selected category", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      const allButton = screen.getByText("All");
      expect(allButton).toHaveClass("bg-blue-600");
      expect(allButton).toHaveClass("text-white");
    });
  });

  describe("Adding Widgets", () => {
    it("calls onAddWidget when Add button is clicked", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      const addButtons = screen.getAllByText("+ Add");
      fireEvent.click(addButtons[0]);

      expect(mockOnAddWidget).toHaveBeenCalledWith("widget-1");
    });

    it("shows Added status for added widgets", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["widget-1"]}
          onAddWidget={mockOnAddWidget}
        />
      );

      expect(screen.getByText("✓ Added")).toBeInTheDocument();
    });

    it("applies different styling for added widgets", () => {
      const { container } = render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["widget-1"]}
          onAddWidget={mockOnAddWidget}
        />
      );

      const addedCard = container.querySelector(".bg-blue-50");
      expect(addedCard).toBeInTheDocument();
    });
  });

  describe("Max Widgets Limit", () => {
    it("shows warning when max widgets reached", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["w1", "w2", "w3", "w4", "w5", "w6"]}
          onAddWidget={mockOnAddWidget}
          maxWidgets={6}
        />
      );

      expect(screen.getByText(/Max widgets reached!/)).toBeInTheDocument();
      expect(screen.getByText(/Max: 6/)).toBeInTheDocument();
    });

    it("disables Add button when max widgets reached", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["w1", "w2", "w3", "w4", "w5", "w6"]}
          onAddWidget={mockOnAddWidget}
          maxWidgets={6}
        />
      );

      const addButtons = screen.getAllByText("+ Add");
      addButtons.forEach(button => {
        expect(button).toBeDisabled();
      });
    });

    it("respects custom maxWidgets prop", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["w1", "w2", "w3"]}
          onAddWidget={mockOnAddWidget}
          maxWidgets={3}
        />
      );

      expect(screen.getByText(/Max: 3/)).toBeInTheDocument();
    });
  });

  describe("Reorder Functionality", () => {
    it("shows reorder buttons when onReorder is provided and widget is added", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["widget-1", "widget-2"]}
          onAddWidget={mockOnAddWidget}
          onReorder={mockOnReorder}
          layoutOrder={["widget-1", "widget-2"]}
        />
      );

      expect(screen.getAllByText("↑ Move up").length).toBeGreaterThan(0);
      expect(screen.getAllByText("↓ Move down").length).toBeGreaterThan(0);
    });

    it("calls onReorder when move up is clicked", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["widget-1", "widget-2"]}
          onAddWidget={mockOnAddWidget}
          onReorder={mockOnReorder}
          layoutOrder={["widget-1", "widget-2"]}
        />
      );

      const moveUpButtons = screen.getAllByText("↑ Move up");
      // The second widget's move up button should be enabled
      fireEvent.click(moveUpButtons[1]);

      expect(mockOnReorder).toHaveBeenCalledWith("widget-2", "up");
    });

    it("disables move up for first widget", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["widget-1", "widget-2"]}
          onAddWidget={mockOnAddWidget}
          onReorder={mockOnReorder}
          layoutOrder={["widget-1", "widget-2"]}
        />
      );

      const moveUpButtons = screen.getAllByText("↑ Move up");
      expect(moveUpButtons[0]).toBeDisabled();
    });

    it("disables move down for last widget", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={["widget-1", "widget-2"]}
          onAddWidget={mockOnAddWidget}
          onReorder={mockOnReorder}
          layoutOrder={["widget-1", "widget-2"]}
        />
      );

      const moveDownButtons = screen.getAllByText("↓ Move down");
      expect(moveDownButtons[moveDownButtons.length - 1]).toBeDisabled();
    });
  });

  describe("Modal Variant", () => {
    it("shows trigger button in modal variant", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
          variant="modal"
        />
      );

      expect(screen.getByText("Add Widget")).toBeInTheDocument();
    });

    it("does not show gallery content initially in modal variant", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
          variant="modal"
        />
      );

      expect(screen.queryByText("Performance Chart")).not.toBeInTheDocument();
    });

    it("opens modal when trigger button is clicked", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
          variant="modal"
        />
      );

      fireEvent.click(screen.getByText("Add Widget"));

      expect(screen.getByText("Add More Insights")).toBeInTheDocument();
      expect(screen.getByText("Performance Chart")).toBeInTheDocument();
    });

    it("closes modal when close button is clicked", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
          variant="modal"
        />
      );

      // Open modal
      fireEvent.click(screen.getByText("Add Widget"));
      expect(screen.getByText("Performance Chart")).toBeInTheDocument();

      // Close modal
      fireEvent.click(screen.getByText("×"));
      expect(screen.queryByText("Performance Chart")).not.toBeInTheDocument();
    });
  });

  describe("Default Essentials Widgets", () => {
    it("exports default widget list", () => {
      expect(DEFAULT_ESSENTIALS_WIDGETS).toBeDefined();
      expect(Array.isArray(DEFAULT_ESSENTIALS_WIDGETS)).toBe(true);
      expect(DEFAULT_ESSENTIALS_WIDGETS.length).toBeGreaterThan(0);
    });

    it("default widgets have required properties", () => {
      DEFAULT_ESSENTIALS_WIDGETS.forEach(widget => {
        expect(widget.id).toBeDefined();
        expect(widget.name).toBeDefined();
        expect(widget.description).toBeDefined();
        expect(widget.icon).toBeDefined();
        expect(widget.category).toBeDefined();
      });
    });
  });

  describe("Accessibility", () => {
    it("has proper heading structure", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
        "More Insights"
      );
    });

    it("has accessible button for adding widgets", () => {
      render(
        <WidgetGallery
          availableWidgets={createMockWidgets()}
          addedWidgets={[]}
          onAddWidget={mockOnAddWidget}
        />
      );

      const addButtons = screen.getAllByRole("button", { name: /Add/i });
      expect(addButtons.length).toBeGreaterThan(0);
    });
  });
});
