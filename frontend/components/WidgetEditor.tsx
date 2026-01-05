import React, { useState, useCallback, useEffect } from "react";
import { WidgetTypeSelector, type WidgetType } from "./WidgetTypeSelector";
import { WidgetConfigurator, type WidgetConfig } from "./WidgetConfigurator";
import { WidgetPreview } from "./WidgetPreview";

interface DashboardWidget {
  id: number;
  org_id: string;
  widget_name: string;
  widget_type: WidgetType;
  config: WidgetConfig;
}

interface WidgetEditorProps {
  orgId: string;
  onWidgetSaved: () => void;
  onCancel: () => void;
  editingWidget?: DashboardWidget | null;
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
  editingWidget,
}) => {
  const [selectedType, setSelectedType] = useState<WidgetType | null>(null);
  const [config, setConfig] = useState<WidgetConfig>({ title: "", metric: "" });
  const [widgetName, setWidgetName] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (editingWidget) {
      setWidgetName(editingWidget.widget_name || "");
      setSelectedType(editingWidget.widget_type as WidgetType);
      setConfig({
        ...editingWidget.config,
        title: editingWidget.config?.title || "",
        metric: editingWidget.config?.metric || "",
      });
    } else {
      setWidgetName("");
      setSelectedType(null);
      setConfig({ title: "", metric: "" });
    }
  }, [editingWidget]);

  const handleSelectType = useCallback((type: WidgetType) => {
    setSelectedType(type);
    // Reset config when type changes
    setConfig({ title: "", metric: "" });
  }, []);

  const handleConfigChange = useCallback((newConfig: WidgetConfig) => {
    setConfig(newConfig);
  }, []);

  // Validation helper
  const validateWidget = useCallback((): {
    valid: boolean;
    errors: string[];
  } => {
    const errors: string[] = [];

    if (!widgetName.trim()) {
      errors.push("Widget name is required");
    } else if (widgetName.trim().length < 3) {
      errors.push("Widget name must be at least 3 characters");
    }

    if (!selectedType) {
      errors.push("Please select a widget type");
    }

    // Validate metric selection for widget types that require it
    const metricRequiredTypes = ["line_chart", "kpi_card", "bar_chart"];
    if (
      selectedType &&
      metricRequiredTypes.includes(selectedType) &&
      !config.metric
    ) {
      errors.push("Please select a metric for this widget type");
    }

    // Validate title for better UX
    if (selectedType && !config.title?.trim()) {
      errors.push("Please add a display title for the widget");
    }

    return { valid: errors.length === 0, errors };
  }, [widgetName, selectedType, config]);

  const handleSaveWidget = useCallback(async () => {
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    const validation = validateWidget();
    if (!validation.valid) {
      setError(validation.errors.join(". "));
      setIsLoading(false);
      return;
    }

    try {
      const targetUrl = editingWidget
        ? `/api/widgets/${editingWidget.id}`
        : "/api/widgets";
      const method = editingWidget ? "PUT" : "POST";

      const response = await fetch(targetUrl, {
        method,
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

      const successText = editingWidget
        ? "Widget updated successfully!"
        : "Widget saved successfully!";
      setSuccessMessage(successText);
      // allow the success message to render before closing
      setTimeout(() => onWidgetSaved(), 50);
      // Reset state for next widget
      setSelectedType(null);
      setConfig({ title: "", metric: "" });
      setWidgetName("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
      console.error("Error saving widget:", err);
    } finally {
      setIsLoading(false);
    }
  }, [orgId, widgetName, selectedType, config, onWidgetSaved, validateWidget]);

  // Live validation status for UI feedback
  const validationStatus = validateWidget();
  const isSaveDisabled = isLoading || !validationStatus.valid;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Pro Widget Editor
          </h2>
          <p className="text-sm text-gray-600">
            {editingWidget
              ? "Editing an existing widget"
              : "Create a new widget for your org"}
          </p>
        </div>
        <span className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-700">
          {editingWidget ? "Edit mode" : "New widget"}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="space-y-6">
          <WidgetTypeSelector
            selectedType={selectedType}
            onSelectType={handleSelectType}
          />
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
          <label
            htmlFor="widget-name"
            className="block text-sm font-medium text-gray-700"
          >
            Widget Name
          </label>
          <input
            type="text"
            id="widget-name"
            className="mt-1 block w-full max-w-md rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
            placeholder="e.g., Q1 Spend Analysis"
            value={widgetName}
            onChange={e => setWidgetName(e.target.value)}
            disabled={isLoading}
          />

          {/* Validation Checklist */}
          {!validationStatus.valid && validationStatus.errors.length > 0 && (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3">
              <p className="mb-2 text-sm font-medium text-amber-800">
                Complete these items to save:
              </p>
              <ul className="space-y-1 text-sm text-amber-700">
                {validationStatus.errors.map((err, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <span className="text-amber-500">○</span>
                    {err}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {validationStatus.valid && (
            <div className="mt-4 rounded-md border border-green-200 bg-green-50 p-3">
              <p className="flex items-center gap-2 text-sm text-green-700">
                <span className="text-green-500">✓</span>
                Ready to save! All required fields are complete.
              </p>
            </div>
          )}

          <div className="mt-6 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex justify-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveWidget}
              className="inline-flex justify-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isSaveDisabled}
              title={
                isSaveDisabled
                  ? "Complete all required fields to save"
                  : "Save widget"
              }
            >
              <span className="flex items-center gap-2">
                {isLoading && (
                  <span aria-hidden className="animate-spin">
                    ⏳
                  </span>
                )}
                {isLoading ? "Saving..." : "Save Widget"}
              </span>
            </button>
          </div>

          {error && (
            <div
              className="mt-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              <span aria-hidden>⚠️</span>
              {error}
            </div>
          )}
          {successMessage && (
            <div
              className="mt-4 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700"
              role="status"
            >
              <span aria-hidden>✅</span>
              {successMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
