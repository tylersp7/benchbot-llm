import React, { useState, useCallback } from "react";
import { CSVUploader } from "./CSVUploader";
import { ColumnMappingRow } from "./ColumnMappingRow";

interface ColumnMappingInterfaceProps {
  orgId: string;
  onMappingSaved: () => void;
  onCancel: () => void;
}

// Define the standard metrics that FunnelLIFT AI understands
const FUNNELLIFT_METRICS = [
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

export const ColumnMappingInterface: React.FC<ColumnMappingInterfaceProps> = ({
  orgId,
  onMappingSaved,
  onCancel,
}) => {
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [sampleData, setSampleData] = useState<Record<string, string>[]>([]);
  const [currentMapping, setCurrentMapping] = useState<Record<string, string>>(
    {}
  );
  const [mappingName, setMappingName] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleFileProcessed = useCallback(
    (headers: string[], data: Record<string, string>[]) => {
      setCsvHeaders(headers);
      setSampleData(data);
      setError(null);
      // Initialize current mapping with empty selections
      const initialMapping: Record<string, string> = {};
      headers.forEach(header => {
        const normalizedHeader = header.toLowerCase().replace(/\W/g, "");
        const matchedMetric = FUNNELLIFT_METRICS.find(
          metric => metric.toLowerCase() === normalizedHeader
        );
        initialMapping[header] = matchedMetric || "";
      });
      setCurrentMapping(initialMapping);
      setMappingName(""); // Clear mapping name for new upload
    },
    []
  );

  const handleMetricChange = useCallback(
    (csvHeader: string, selectedMetric: string) => {
      setCurrentMapping(prev => ({
        ...prev,
        [csvHeader]: selectedMetric,
      }));
    },
    []
  );

  const handleSaveMapping = useCallback(async () => {
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    if (!mappingName.trim()) {
      setError("Mapping name cannot be empty.");
      setIsLoading(false);
      return;
    }

    // Filter out unmapped columns before saving
    const filteredMapping = Object.entries(currentMapping).reduce(
      (acc, [csvHeader, metric]) => {
        if (metric) {
          acc[csvHeader] = metric;
        }
        return acc;
      },
      {} as Record<string, string>
    );

    if (Object.keys(filteredMapping).length === 0) {
      setError("Please map at least one column.");
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/mappings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          org_id: orgId,
          mapping_name: mappingName,
          column_mapping: filteredMapping,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save mapping");
      }

      setSuccessMessage("Mapping saved successfully!");
      onMappingSaved(); // Notify parent component
      // Optionally clear state after saving or navigate away
      setCsvHeaders([]);
      setSampleData([]);
      setCurrentMapping({});
      setMappingName("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred."
      );
      console.error("Error saving mapping:", err);
    } finally {
      setIsLoading(false);
    }
  }, [orgId, mappingName, currentMapping, onMappingSaved]);

  const isSaveDisabled =
    isLoading || csvHeaders.length === 0 || !mappingName.trim();

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-900">CSV Column Mapper</h2>
      <p className="text-gray-600">
        Upload your CSV file and map its columns to FunnelLIFT AI's standard
        metrics.
      </p>

      <CSVUploader
        onFileProcessed={handleFileProcessed}
        isLoading={isLoading}
        error={error}
      />

      {csvHeaders.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
          <h3 className="mb-4 text-lg font-semibold text-gray-800">
            Map Your Columns
          </h3>
          <div className="mb-2 grid grid-cols-3 gap-4 border-b pb-2 font-bold text-gray-700">
            <div>Your CSV Header</div>
            <div>Sample Value</div>
            <div>FunnelLIFT AI Metric</div>
          </div>
          <div className="space-y-2">
            {csvHeaders.map(header => (
              <ColumnMappingRow
                key={header}
                csvHeader={header}
                sampleValue={sampleData[0]?.[header] || ""}
                availableMetrics={FUNNELLIFT_METRICS}
                selectedMetric={currentMapping[header] || ""}
                onMetricChange={handleMetricChange}
              />
            ))}
          </div>

          <div className="mt-6 border-t pt-4">
            <label
              htmlFor="mapping-name"
              className="block text-sm font-medium text-gray-700"
            >
              Mapping Name
            </label>
            <input
              type="text"
              id="mapping-name"
              className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
              placeholder="e.g., Google Ads Export Q1 2024"
              value={mappingName}
              onChange={e => setMappingName(e.target.value)}
              disabled={isLoading}
            />
          </div>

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
              onClick={handleSaveMapping}
              className="inline-flex justify-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              disabled={isSaveDisabled}
            >
              {isLoading ? "Saving..." : "Save Mapping"}
            </button>
          </div>

          {successMessage && (
            <div
              className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-700"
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
