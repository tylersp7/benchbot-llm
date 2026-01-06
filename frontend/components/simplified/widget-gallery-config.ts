import type { AvailableWidget } from "./WidgetGallery";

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
    id: "audience-insights",
    name: "Audience Insights",
    description: "Find out who responds best to your ads",
    icon: "🧲",
    category: "trends",
  },
  {
    id: "recommendation-boost",
    name: "AI Recommendations",
    description: "Top actions to improve your results",
    icon: "⚡",
    category: "recommendations",
  },
];
