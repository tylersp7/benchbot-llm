import React, { useState } from "react";

export type AvailableWidget = {
  id: string;
  name: string;
  description: string;
  icon: string;
  category:
    | "performance"
    | "forecast"
    | "trends"
    | "recommendations"
    | "custom";
  basicOnly?: boolean; // Only available in basic/essentials mode
};

interface WidgetGalleryProps {
  /**
   * List of available widgets to choose from
   */
  availableWidgets: AvailableWidget[];

  /**
   * Currently added widgets
   */
  addedWidgets: string[]; // widget IDs

  /**
   * Callback when widget is added
   */
  onAddWidget: (widgetId: string) => void;

  /**
   * Optional reorder handler for moving a widget up/down in the stack
   */
  onReorder?: (widgetId: string, direction: "up" | "down") => void;
  layoutOrder?: string[];

  /**
   * Max widgets allowed (default: 6 per spec)
   */
  maxWidgets?: number;

  /**
   * Show as modal or inline
   */
  variant?: "modal" | "inline";
}

/**
 * Widget Gallery Component
 *
 * Allows users to add more insights/widgets to their dashboard.
 * Implements spec requirement: "Widgets Library (Add More Insights)"
 *
 * Features:
 * - Browse available widgets
 * - Add/remove widgets
 * - Max 6 widgets per Essentials tier
 * - Categorized widgets
 */
export const WidgetGallery: React.FC<WidgetGalleryProps> = ({
  availableWidgets,
  addedWidgets,
  onAddWidget,
  onReorder,
  layoutOrder,
  maxWidgets = 6,
  variant = "inline",
}) => {
  const [selectedCategory, setSelectedCategory] = useState<
    AvailableWidget["category"] | "all"
  >("all");
  const [isOpen, setIsOpen] = useState(variant === "inline");

  const canAddMore = addedWidgets.length < maxWidgets;

  // Filter widgets by category
  const filteredWidgets =
    selectedCategory === "all"
      ? availableWidgets
      : availableWidgets.filter(w => w.category === selectedCategory);

  // Get unique categories
  const categories = Array.from(
    new Set(availableWidgets.map(w => w.category))
  ) as AvailableWidget["category"][];

  const categoryLabels: Record<AvailableWidget["category"], string> = {
    performance: "📊 Performance",
    forecast: "📈 Forecasts",
    trends: "📉 Trends",
    recommendations: "💡 Recommendations",
    custom: "⚙️ Custom",
  };

  const galleryContent = (
    <div className="space-y-4">
      {/* Category Filter */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setSelectedCategory("all")}
          className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium transition-colors ${
            selectedCategory === "all"
              ? "bg-blue-600 text-white"
              : "bg-gray-100 text-gray-700 hover:bg-gray-200"
          }`}
        >
          All
        </button>
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium transition-colors ${
              selectedCategory === cat
                ? "bg-blue-600 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            {categoryLabels[cat]}
          </button>
        ))}
      </div>

      {/* Widget Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {filteredWidgets.map(widget => {
          const isAdded = addedWidgets.includes(widget.id);
          const canAdd = canAddMore || isAdded;
          const index =
            layoutOrder?.indexOf(widget.id) ?? addedWidgets.indexOf(widget.id);

          return (
            <div
              key={widget.id}
              className={`rounded-lg border-2 p-3 transition-all ${
                isAdded
                  ? "border-blue-300 bg-blue-50"
                  : "border-gray-200 hover:border-blue-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-grow">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-lg">{widget.icon}</span>
                    <h4 className="text-sm font-semibold text-gray-900">
                      {widget.name}
                    </h4>
                  </div>
                  <p className="text-xs text-gray-600">{widget.description}</p>
                </div>

                {/* Add/Remove Button */}
                <button
                  onClick={() => onAddWidget(widget.id)}
                  disabled={!canAdd && !isAdded}
                  className={`flex-shrink-0 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    isAdded
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : canAdd
                        ? "bg-gray-200 text-gray-900 hover:bg-blue-600 hover:text-white"
                        : "cursor-not-allowed bg-gray-100 text-gray-400"
                  }`}
                >
                  {isAdded ? "✓ Added" : "+ Add"}
                </button>
              </div>
              {isAdded && onReorder && (
                <div className="mt-2 flex items-center gap-2 text-[11px] text-gray-600">
                  <button
                    onClick={() => onReorder(widget.id, "up")}
                    className="rounded border border-gray-200 px-2 py-1 transition-colors hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
                    disabled={index <= 0}
                  >
                    ↑ Move up
                  </button>
                  <button
                    onClick={() => onReorder(widget.id, "down")}
                    className="rounded border border-gray-200 px-2 py-1 transition-colors hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
                    disabled={
                      index === -1 ||
                      index >= (layoutOrder?.length ?? addedWidgets.length) - 1
                    }
                  >
                    ↓ Move down
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Info Text */}
      {!canAddMore && (
        <div className="rounded border border-yellow-200 bg-yellow-50 p-3">
          <p className="text-xs text-yellow-900">
            <span className="font-semibold">Max widgets reached!</span> Remove a
            widget to add more. (Max: {maxWidgets})
          </p>
        </div>
      )}
    </div>
  );

  if (variant === "modal") {
    return (
      <div>
        {/* Trigger Button */}
        <button
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition-colors hover:bg-blue-700"
        >
          <span className="text-lg">+</span>
          Add Widget
        </button>

        {/* Modal */}
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
            <div className="max-h-96 w-full max-w-2xl overflow-y-auto rounded-lg bg-white shadow-lg">
              <div className="sticky top-0 flex items-center justify-between border-b border-gray-200 bg-white p-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Add More Insights
                </h3>
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-2xl leading-none text-gray-500 hover:text-gray-700"
                >
                  ×
                </button>
              </div>
              <div className="p-4">{galleryContent}</div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Inline variant
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">
        📚 More Insights
      </h2>
      <p className="mb-4 text-sm text-gray-600">
        Customize your dashboard with additional widgets
      </p>
      {galleryContent}
    </div>
  );
};

/**
 * Default widget list for Essentials dashboard
 */
export const DEFAULT_ESSENTIALS_WIDGETS: AvailableWidget[] = [
  {
    id: "spend-breakdown",
    name: "Spend Breakdown",
    description: "See where your budget goes by platform",
    icon: "💰",
    category: "performance",
  },
  {
    id: "platform-comparison",
    name: "Platform Comparison",
    description: "Compare performance across platforms",
    icon: "📊",
    category: "performance",
  },
  {
    id: "trends-over-time",
    name: "Trends Over Time",
    description: "View how metrics have changed recently",
    icon: "📉",
    category: "trends",
  },
  {
    id: "creative-performance",
    name: "Creative Performance",
    description: "Which ads are getting the best results",
    icon: "🎨",
    category: "performance",
  },
  {
    id: "conversion-funnel",
    name: "Conversion Funnel",
    description: "Track your path to conversions",
    icon: "⏭️",
    category: "performance",
  },
  {
    id: "forecast-advanced",
    name: "Extended Forecast",
    description: "60 and 90 day projections",
    icon: "🔮",
    category: "forecast",
  },
  {
    id: "weekly-summary",
    name: "Weekly Summary",
    description: "Auto-generated weekly email summary",
    icon: "📧",
    category: "custom",
  },
  {
    id: "goal-tracker",
    name: "Goal Tracker",
    description: "Progress toward your business goals",
    icon: "🎯",
    category: "trends",
  },
  {
    id: "geo-insights",
    name: "Geo + Economic Insights",
    description: "Regional performance with BLS, Census, FRED economic context",
    icon: "🌍",
    category: "trends",
  },
  {
    id: "predictive-insights",
    name: "Predictive Insights",
    description:
      "Forward-looking guidance using Trends, FRED, and seasonal patterns",
    icon: "🔮",
    category: "forecast",
  },
];
