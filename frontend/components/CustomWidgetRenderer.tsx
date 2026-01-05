"use client";

import React from "react";
import type { WidgetType } from "./WidgetTypeSelector";
import type { WidgetConfig } from "./WidgetConfigurator";

interface DashboardWidget {
  id: number;
  org_id: string;
  widget_name: string;
  widget_type: WidgetType;
  config: WidgetConfig;
  created_at: string;
  updated_at: string;
}

interface CustomWidgetRendererProps {
  widget: DashboardWidget;
}

export const CustomWidgetRenderer: React.FC<CustomWidgetRendererProps> = ({
  widget,
}) => {
  const renderWidgetContent = () => {
    switch (widget.widget_type) {
      case "line_chart":
        return (
          <div className="p-4">
            <h4 className="text-lg font-semibold">
              {widget.config.title || widget.widget_name}
            </h4>
            <div className="mt-4 flex h-64 w-full items-center justify-center rounded-md bg-gray-100">
              <span className="text-gray-400">
                Line Chart for {widget.config.metric}
              </span>
            </div>
          </div>
        );
      case "kpi_card":
        return (
          <div className="p-4 text-center">
            <h4 className="text-lg font-semibold">
              {widget.config.title || widget.widget_name}
            </h4>
            <p className="text-sm text-gray-500">{widget.config.metric}</p>
            <div className="mt-4 text-5xl font-bold text-gray-800">
              {/* This would be fetched data */}
              4,567.89
            </div>
          </div>
        );
      case "bar_chart":
        return (
          <div className="p-4">
            <h4 className="text-lg font-semibold">
              {widget.config.title || widget.widget_name}
            </h4>
            <div className="mt-4 flex h-64 w-full items-center justify-center rounded-md bg-gray-100">
              <span className="text-gray-400">
                Bar Chart for {widget.config.metric}
              </span>
            </div>
          </div>
        );
      case "data_table":
        return (
          <div className="p-4">
            <h4 className="text-lg font-semibold">
              {widget.config.title || widget.widget_name}
            </h4>
            <div className="mt-4 flex h-64 w-full items-center justify-center rounded-md bg-gray-100">
              <span className="text-gray-400">Data Table</span>
            </div>
          </div>
        );
      default:
        return (
          <div className="p-4">
            <h4 className="text-lg font-semibold text-red-500">
              Unknown Widget Type: {widget.widget_type}
            </h4>
          </div>
        );
    }
  };

  return (
    <div className="h-full rounded-lg border bg-white shadow-sm">
      {renderWidgetContent()}
    </div>
  );
};
