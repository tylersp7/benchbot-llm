"use client";

import React, { useState } from "react";
import type { SimplifiedDashboardData } from "../types/simplified-dashboard";
import { PerformanceSummary } from "../components/simplified/PerformanceSummary";
import { ForecastBlock } from "../components/simplified/ForecastBlock";
import { Recommendations } from "../components/simplified/Recommendations";
import AccuracySparkline from "../components/analytics/AccuracySparkline";

const SimplifiedReportPage = () => {
  const [reportData, setReportData] = useState<SimplifiedDashboardData | null>(
    null
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFile(event.target.files[0]);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) {
      setError("Please select a file to upload.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setReportData(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_name", "Simplified Report Client");
    formData.append("mode", "simplified");
    formData.append("enable_forecasting", "true");

    try {
      const response = await fetch("/api/generate-report", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || "Failed to generate report");
      }

      const result = await response.json();
      if (result.success && result.simplified_report) {
        setReportData(result.simplified_report);
      } else {
        throw new Error(
          "Failed to get simplified report data from the response."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 md:p-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
            Generate a Simplified Report
          </h1>
          <p className="mt-1 text-sm text-gray-600 sm:text-base">
            Upload a CSV with your marketing data to get an instant,
            easy-to-understand report.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mb-8 rounded-lg bg-white p-6 shadow"
        >
          <div className="flex items-center space-x-4">
            <input
              type="file"
              onChange={handleFileChange}
              accept=".csv"
              className="block w-full text-sm text-gray-500 file:mr-4 file:rounded-full file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
            />
            <button
              type="submit"
              disabled={isLoading || !file}
              className="inline-flex items-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {isLoading ? "Generating..." : "Generate Report"}
            </button>
          </div>
        </form>

        {error && (
          <div
            className="relative mb-6 rounded border border-red-400 bg-red-100 px-4 py-3 text-red-700"
            role="alert"
          >
            <strong className="font-bold">Error: </strong>
            <span className="block sm:inline">{error}</span>
          </div>
        )}

        {reportData && (
          <div className="space-y-6">
            {/* Report Header with Accuracy Indicator */}
            <div className="flex items-center justify-between rounded-lg bg-white p-4 shadow">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Your Report
                </h2>
                <p className="text-sm text-gray-500">
                  Generated from your uploaded data
                </p>
              </div>
              <div
                className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5"
                title="Historical forecast accuracy"
              >
                <span className="text-xs text-gray-500">
                  Forecast Accuracy:
                </span>
                <AccuracySparkline
                  metric="leads"
                  window={8}
                  showBadge={true}
                  showMetrics={false}
                />
              </div>
            </div>
            <PerformanceSummary data={reportData.performanceSummary} />
            <ForecastBlock data={reportData.forecastBlock} />
            <Recommendations data={reportData.recommendations} />
          </div>
        )}
      </div>
    </div>
  );
};

export default SimplifiedReportPage;
