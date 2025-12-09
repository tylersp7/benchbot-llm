import React from "react";
import type { WidgetType } from "./WidgetTypeSelector";
import type { WidgetConfig } from "./WidgetConfigurator";

interface WidgetPreviewProps {
  widgetType: WidgetType | null;
  config: WidgetConfig;
}

export const WidgetPreview: React.FC<WidgetPreviewProps> = ({ widgetType, config }) => {
  const renderPreview = () => {
    switch (widgetType) {
      case "line_chart":
        return (
          <div className="p-4">
            <h4 className="font-semibold text-lg">{config.title || "Line Chart"}</h4>
            <p className="text-sm text-gray-500">Metric: {config.metric || "Not selected"}</p>
            <div className="mt-4 h-48 w-full bg-gray-200 rounded-md flex items-center justify-center">
              <span className="text-gray-400">Line Chart Preview</span>
            </div>
          </div>
        );
      case "kpi_card":
        return (
          <div className="p-4 text-center">
            <h4 className="font-semibold text-lg">{config.title || "KPI Card"}</h4>
            <p className="text-sm text-gray-500">{config.metric || "Not selected"}</p>
            <div className="mt-4 text-4xl font-bold text-gray-800">1,234.56</div>
          </div>
        );
      case "bar_chart":
        return (
          <div className="p-4">
            <h4 className="font-semibold text-lg">{config.title || "Bar Chart"}</h4>
            <p className="text-sm text-gray-500">Metric: {config.metric || "Not selected"}</p>
            <div className="mt-4 h-48 w-full bg-gray-200 rounded-md flex items-center justify-center">
              <span className="text-gray-400">Bar Chart Preview</span>
            </div>
          </div>
        );
      case "data_table":
        return (
          <div className="p-4">
            <h4 className="font-semibold text-lg">{config.title || "Data Table"}</h4>
            <div className="mt-4 h-48 w-full bg-gray-200 rounded-md flex items-center justify-center">
              <span className="text-gray-400">Data Table Preview</span>
            </div>
          </div>
        );
      default:
        return (
          <div className="h-full flex items-center justify-center text-gray-500">
            Select a widget type to see a preview.
          </div>
        );
    }
  };

  return (
    <div>
      <h3 className="text-lg font-medium text-gray-900">Live Preview</h3>
      <div className="mt-4 border rounded-lg bg-white shadow-sm min-h-[200px]">
        {renderPreview()}
      </div>
    </div>
  );
};
