import React from "react";
import type { WidgetType } from "./WidgetTypeSelector";

export interface WidgetConfig {
  title: string;
  metric: string;
  timeDimension?: string;
  // Add other common properties as needed
  [key: string]: any;
}

interface WidgetConfiguratorProps {
  widgetType: WidgetType;
  config: WidgetConfig;
  onConfigChange: (newConfig: WidgetConfig) => void;
  availableMetrics: string[]; // Example: ["Spend", "Impressions", "Clicks"]
}

const LineChartConfigurator: React.FC<
  Omit<WidgetConfiguratorProps, "widgetType">
> = ({ config, onConfigChange, availableMetrics }) => {
  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="widget-title"
          className="block text-sm font-medium text-gray-700"
        >
          Widget Title
        </label>
        <input
          type="text"
          id="widget-title"
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
          placeholder="e.g., Spend Over Time"
          value={config.title || ""}
          onChange={e => onConfigChange({ ...config, title: e.target.value })}
        />
      </div>
      <div>
        <label
          htmlFor="metric"
          className="block text-sm font-medium text-gray-700"
        >
          Metric (Y-Axis)
        </label>
        <select
          id="metric"
          className="mt-1 block w-full rounded-md border-gray-300 py-2 pl-3 pr-10 text-base focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
          value={config.metric || ""}
          onChange={e => onConfigChange({ ...config, metric: e.target.value })}
        >
          <option value="">-- Select Metric --</option>
          {availableMetrics.map(m => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor="time-dimension"
          className="block text-sm font-medium text-gray-700"
        >
          Time Dimension (X-Axis)
        </label>
        <select
          id="time-dimension"
          className="mt-1 block w-full rounded-md border-gray-300 py-2 pl-3 pr-10 text-base focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
          value={config.timeDimension || "date"}
          onChange={e =>
            onConfigChange({ ...config, timeDimension: e.target.value })
          }
        >
          <option value="date">Date</option>
          {/* Add other time dimensions like week, month, etc. */}
        </select>
      </div>
    </div>
  );
};

const KpiCardConfigurator: React.FC<
  Omit<WidgetConfiguratorProps, "widgetType">
> = ({ config, onConfigChange, availableMetrics }) => {
  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="widget-title"
          className="block text-sm font-medium text-gray-700"
        >
          Widget Title
        </label>
        <input
          type="text"
          id="widget-title"
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
          placeholder="e.g., Total Spend"
          value={config.title || ""}
          onChange={e => onConfigChange({ ...config, title: e.target.value })}
        />
      </div>
      <div>
        <label
          htmlFor="metric"
          className="block text-sm font-medium text-gray-700"
        >
          Metric
        </label>
        <select
          id="metric"
          className="mt-1 block w-full rounded-md border-gray-300 py-2 pl-3 pr-10 text-base focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
          value={config.metric || ""}
          onChange={e => onConfigChange({ ...config, metric: e.target.value })}
        >
          <option value="">-- Select Metric --</option>
          {availableMetrics.map(m => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

export const WidgetConfigurator: React.FC<WidgetConfiguratorProps> = props => {
  const renderConfigurator = () => {
    switch (props.widgetType) {
      case "line_chart":
        return <LineChartConfigurator {...props} />;
      case "kpi_card":
        return <KpiCardConfigurator {...props} />;
      // Add cases for bar_chart and data_table
      default:
        return (
          <div className="py-8 text-center text-gray-500">
            Select a widget type to begin configuration.
          </div>
        );
    }
  };

  return (
    <div>
      <h3 className="text-lg font-medium text-gray-900">Configure Widget</h3>
      <div className="mt-4 rounded-md border bg-gray-50 p-4">
        {renderConfigurator()}
      </div>
    </div>
  );
};
