import React, { useState, useCallback } from "react";
import { WidgetTypeSelector, type WidgetType } from "./WidgetTypeSelector";
import { WidgetConfigurator, type WidgetConfig } from "./WidgetConfigurator";
import { WidgetPreview } from "./WidgetPreview";

interface WidgetEditorProps {
  orgId: string;
  onWidgetSaved: () => void;
  onCancel: () => void;
}

const AVAILABLE_METRICS = [
  "Spend",
  "Impressions",
  "Clicks",
  "Conversions",
  "Leads",
  "Revenue",
  "CTR",
  "CVR",
  "CPA",
  "CPL",
  "CPC",
  "CPM",
  "ROAS",
];

export const WidgetEditor: React.FC<WidgetEditorProps> = ({
  orgId,
  onWidgetSaved,
  onCancel,
}) => {
  const [selectedType, setSelectedType] = useState<WidgetType | null>(null);
  const [config, setConfig] = useState<WidgetConfig>({ title: "", metric: "" });
  const [widgetName, setWidgetName] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSelectType = useCallback((type: WidgetType) => {
    setSelectedType(type);
    // Reset config when type changes
    setConfig({ title: "", metric: "" });
  }, []);

  const handleConfigChange = useCallback((newConfig: WidgetConfig) => {
    setConfig(newConfig);
  }, []);

  const handleSaveWidget = useCallback(async () => {
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    if (!widgetName.trim()) {
      setError("Widget name cannot be empty.");
      setIsLoading(false);
      return;
    }
    if (!selectedType) {
      setError("Please select a widget type.");
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/widgets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          org_id: orgId,
          widget_name: widgetName,
          widget_type: selectedType,
          config,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save widget");
      }

      setSuccessMessage("Widget saved successfully!");
      onWidgetSaved();
      // Reset state for next widget
      setSelectedType(null);
      setConfig({ title: "", metric: "" });
      setWidgetName("");
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
      console.error("Error saving widget:", err);
    } finally {
      setIsLoading(false);
    }
  }, [orgId, widgetName, selectedType, config, onWidgetSaved]);

  const isSaveDisabled = isLoading || !selectedType || !widgetName.trim();

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold text-gray-900">Pro Widget Editor</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-6">
          <WidgetTypeSelector selectedType={selectedType} onSelectType={handleSelectType} />
          {selectedType && (
            <WidgetConfigurator
              widgetType={selectedType}
              config={config}
              onConfigChange={handleConfigChange}
              availableMetrics={AVAILABLE_METRICS}
            />
          )}
        </div>
        <div className="lg:mt-10">
          <WidgetPreview widgetType={selectedType} config={config} />
        </div>
      </div>

      {selectedType && (
        <div className="mt-8 border-t pt-6">
          <label htmlFor="widget-name" className="block text-sm font-medium text-gray-700">
            Widget Name
          </label>
          <input
            type="text"
            id="widget-name"
            className="mt-1 block w-full max-w-md border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            placeholder="e.g., Q1 Spend Analysis"
            value={widgetName}
            onChange={(e) => setWidgetName(e.target.value)}
            disabled={isLoading}
          />

          <div className="mt-6 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex justify-center py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveWidget}
              className="inline-flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              disabled={isSaveDisabled}
            >
              {isLoading ? "Saving..." : "Save Widget"}
            </button>
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-md bg-red-50 text-red-700 text-sm" role="alert">
              {error}
            </div>
          )}
          {successMessage && (
            <div
              className="mt-4 p-3 rounded-md bg-green-50 text-green-700 text-sm"
              role="status"
            >
              {successMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
