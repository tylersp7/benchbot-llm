import React from "react";

export type WidgetType =
  | "line_chart"
  | "bar_chart"
  | "kpi_card"
  | "data_table"
  | "geo_map"
  | "platform_comparison"
  | "performance_overview"
  | "forecast_glance"
  | "recommendations_card"
  | "map_widget";

interface WidgetTypeOption {
  type: WidgetType;
  label: string;
  description: string;
}

const WIDGET_TYPES: WidgetTypeOption[] = [
  {
    type: "line_chart",
    label: "Line Chart",
    description: "Visualize trends over time.",
  },
  {
    type: "bar_chart",
    label: "Bar Chart",
    description: "Compare values across categories.",
  },
  {
    type: "kpi_card",
    label: "KPI Card",
    description: "Display a single key metric.",
  },
  {
    type: "data_table",
    label: "Data Table",
    description: "Show raw data in a tabular format.",
  },
];

interface WidgetTypeSelectorProps {
  selectedType: WidgetType | null;
  onSelectType: (type: WidgetType) => void;
}

export const WidgetTypeSelector: React.FC<WidgetTypeSelectorProps> = ({
  selectedType,
  onSelectType,
}) => {
  return (
    <div>
      <h3 className="text-lg font-medium text-gray-900">
        Choose a Widget Type
      </h3>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {WIDGET_TYPES.map(widget => (
          <div
            key={widget.type}
            onClick={() => onSelectType(widget.type)}
            className={`relative flex cursor-pointer items-center space-x-3 rounded-lg border bg-white px-6 py-5 shadow-sm focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-offset-2 hover:border-gray-400 ${selectedType === widget.type ? "border-blue-500 ring-2 ring-blue-500" : "border-gray-300"}`}
          >
            <div className="min-w-0 flex-1">
              <a href="#" className="focus:outline-none">
                <span className="absolute inset-0" aria-hidden="true" />
                <p className="text-sm font-medium text-gray-900">
                  {widget.label}
                </p>
                <p className="truncate text-sm text-gray-500">
                  {widget.description}
                </p>
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
