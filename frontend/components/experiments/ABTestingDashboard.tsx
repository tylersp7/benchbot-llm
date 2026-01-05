import React, { useState, useEffect, useCallback } from "react";
import { formatDistanceToNow } from "date-fns";

interface ABExperiment {
  id: string;
  name: string;
  description?: string;
  hypothesis?: string;
  primaryMetric: string;
  controlName: string;
  variantName: string;
  status: "draft" | "running" | "paused" | "completed" | "archived";
  winner?: "control" | "variant" | "inconclusive" | null;
  isSignificant?: boolean;
  pValue?: number;
  liftPercentage?: number;
  platform?: string;
  startDate?: string;
  createdAt: string;
}

interface ExperimentResults {
  control: {
    visitors: number;
    conversions: number;
    revenue: number;
    conversionRate: number;
  };
  variant: {
    visitors: number;
    conversions: number;
    revenue: number;
    conversionRate: number;
  };
  statistics: {
    lift: number;
    liftPercentage: number;
    pValue: number;
    isSignificant: boolean;
    confidenceInterval: [number, number];
    recommendedAction: string;
    sampleSizeReached: boolean;
    daysRunning: number;
  };
}

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  running: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  paused:
    "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
  completed: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  archived: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-500",
};

export function ABTestingDashboard() {
  const [experiments, setExperiments] = useState<ABExperiment[]>([]);
  const [selectedExperiment, setSelectedExperiment] =
    useState<ABExperiment | null>(null);
  const [results, setResults] = useState<ExperimentResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Form state
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    hypothesis: "",
    primaryMetric: "conversion_rate",
    controlName: "Control",
    variantName: "Variant",
    controlAllocation: 50,
    variantAllocation: 50,
    confidenceLevel: 0.95,
    platform: "",
  });

  // Fetch experiments
  const fetchExperiments = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await fetch(`/api/experiments?${params}`);
      const data = await res.json();
      if (data.ok) {
        setExperiments(data.experiments);
      }
    } catch (error) {
      console.error("Failed to fetch experiments:", error);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchExperiments();
  }, [fetchExperiments]);

  // Fetch experiment details
  const fetchExperimentDetails = useCallback(async (experimentId: string) => {
    try {
      const res = await fetch(`/api/experiments/${experimentId}`);
      const data = await res.json();
      if (data.ok) {
        setSelectedExperiment(data.experiment);
        setResults(data.results);
      }
    } catch (error) {
      console.error("Failed to fetch experiment details:", error);
    }
  }, []);

  // Create experiment
  const handleCreate = async () => {
    try {
      const res = await fetch("/api/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (data.ok) {
        setShowCreateForm(false);
        setFormData({
          name: "",
          description: "",
          hypothesis: "",
          primaryMetric: "conversion_rate",
          controlName: "Control",
          variantName: "Variant",
          controlAllocation: 50,
          variantAllocation: 50,
          confidenceLevel: 0.95,
          platform: "",
        });
        fetchExperiments();
      }
    } catch (error) {
      console.error("Failed to create experiment:", error);
    }
  };

  // Perform action on experiment
  const performAction = async (
    experimentId: string,
    action: string,
    winner?: string
  ) => {
    try {
      const res = await fetch(`/api/experiments/${experimentId}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, winner }),
      });

      if (res.ok) {
        fetchExperiments();
        if (selectedExperiment?.id === experimentId) {
          fetchExperimentDetails(experimentId);
        }
      }
    } catch (error) {
      console.error(`Failed to ${action} experiment:`, error);
    }
  };

  const filteredExperiments = experiments.filter(
    exp => statusFilter === "all" || exp.status === statusFilter
  );

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            A/B Testing
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Track and analyze experiments with statistical significance
          </p>
        </div>
        <button
          onClick={() => setShowCreateForm(true)}
          className="rounded-lg bg-blue-500 px-4 py-2 text-white hover:bg-blue-600"
        >
          New Experiment
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        {["all", "draft", "running", "paused", "completed"].map(status => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`rounded-lg px-3 py-1 text-sm ${
              statusFilter === status
                ? "bg-blue-500 text-white"
                : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
            }`}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {/* Create Form */}
      {showCreateForm && (
        <div className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">
            Create New Experiment
          </h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Experiment Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={e =>
                  setFormData(p => ({ ...p, name: e.target.value }))
                }
                placeholder="e.g., Landing Page CTA Test"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Primary Metric *
              </label>
              <select
                value={formData.primaryMetric}
                onChange={e =>
                  setFormData(p => ({ ...p, primaryMetric: e.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              >
                <option value="conversion_rate">Conversion Rate</option>
                <option value="revenue">Revenue</option>
                <option value="ctr">Click-Through Rate</option>
                <option value="engagement">Engagement</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Hypothesis
            </label>
            <textarea
              value={formData.hypothesis}
              onChange={e =>
                setFormData(p => ({ ...p, hypothesis: e.target.value }))
              }
              placeholder="We believe that [change] will result in [outcome] because [reason]"
              rows={2}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Control Name
              </label>
              <input
                type="text"
                value={formData.controlName}
                onChange={e =>
                  setFormData(p => ({ ...p, controlName: e.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Variant Name
              </label>
              <input
                type="text"
                value={formData.variantName}
                onChange={e =>
                  setFormData(p => ({ ...p, variantName: e.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Confidence Level
              </label>
              <select
                value={formData.confidenceLevel}
                onChange={e =>
                  setFormData(p => ({
                    ...p,
                    confidenceLevel: parseFloat(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              >
                <option value={0.9}>90%</option>
                <option value={0.95}>95%</option>
                <option value={0.99}>99%</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Platform
              </label>
              <select
                value={formData.platform}
                onChange={e =>
                  setFormData(p => ({ ...p, platform: e.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              >
                <option value="">Select...</option>
                <option value="google_ads">Google Ads</option>
                <option value="facebook">Facebook</option>
                <option value="landing_page">Landing Page</option>
                <option value="email">Email</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg px-4 py-2 text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={!formData.name}
              className="rounded-lg bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 disabled:opacity-50"
            >
              Create Experiment
            </button>
          </div>
        </div>
      )}

      {/* Experiments Grid */}
      <div className="grid gap-4">
        {filteredExperiments.map(exp => (
          <div
            key={exp.id}
            className={`cursor-pointer rounded-lg border bg-white p-4 transition-colors dark:bg-gray-900 ${
              selectedExperiment?.id === exp.id
                ? "border-blue-500"
                : "border-gray-200 hover:border-gray-300 dark:border-gray-700"
            }`}
            onClick={() => fetchExperimentDetails(exp.id)}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-medium text-gray-900 dark:text-white">
                    {exp.name}
                  </h4>
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${STATUS_COLORS[exp.status]}`}
                  >
                    {exp.status}
                  </span>
                  {exp.isSignificant && (
                    <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">
                      Significant
                    </span>
                  )}
                </div>
                {exp.hypothesis && (
                  <p className="mt-1 line-clamp-1 text-sm text-gray-500 dark:text-gray-400">
                    {exp.hypothesis}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-4 text-xs text-gray-400">
                  <span>Metric: {exp.primaryMetric}</span>
                  {exp.platform && <span>Platform: {exp.platform}</span>}
                  <span>
                    Created{" "}
                    {formatDistanceToNow(new Date(exp.createdAt), {
                      addSuffix: true,
                    })}
                  </span>
                </div>
              </div>

              {exp.liftPercentage !== undefined && (
                <div className="text-right">
                  <div
                    className={`text-lg font-semibold ${
                      exp.liftPercentage > 0
                        ? "text-green-600"
                        : exp.liftPercentage < 0
                          ? "text-red-600"
                          : "text-gray-600"
                    }`}
                  >
                    {exp.liftPercentage > 0 ? "+" : ""}
                    {exp.liftPercentage.toFixed(1)}%
                  </div>
                  <div className="text-xs text-gray-400">lift</div>
                </div>
              )}
            </div>
          </div>
        ))}

        {filteredExperiments.length === 0 && (
          <div className="py-12 text-center text-gray-500 dark:text-gray-400">
            No experiments found. Create one to get started.
          </div>
        )}
      </div>

      {/* Selected Experiment Detail */}
      {selectedExperiment && results && (
        <div className="space-y-6 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {selectedExperiment.name}
              </h3>
              {selectedExperiment.hypothesis && (
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {selectedExperiment.hypothesis}
                </p>
              )}
            </div>

            <div className="flex gap-2">
              {selectedExperiment.status === "draft" && (
                <button
                  onClick={() => performAction(selectedExperiment.id, "start")}
                  className="rounded bg-green-500 px-3 py-1 text-sm text-white hover:bg-green-600"
                >
                  Start
                </button>
              )}
              {selectedExperiment.status === "running" && (
                <>
                  <button
                    onClick={() =>
                      performAction(selectedExperiment.id, "pause")
                    }
                    className="rounded bg-yellow-500 px-3 py-1 text-sm text-white hover:bg-yellow-600"
                  >
                    Pause
                  </button>
                  <button
                    onClick={() => {
                      const winner =
                        results.statistics.liftPercentage > 0
                          ? "variant"
                          : "control";
                      performAction(selectedExperiment.id, "complete", winner);
                    }}
                    className="rounded bg-blue-500 px-3 py-1 text-sm text-white hover:bg-blue-600"
                  >
                    Complete
                  </button>
                </>
              )}
              {selectedExperiment.status === "paused" && (
                <button
                  onClick={() => performAction(selectedExperiment.id, "resume")}
                  className="rounded bg-green-500 px-3 py-1 text-sm text-white hover:bg-green-600"
                >
                  Resume
                </button>
              )}
            </div>
          </div>

          {/* Results Grid */}
          <div className="grid grid-cols-2 gap-6">
            {/* Control */}
            <div className="rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
              <h4 className="mb-3 font-medium text-gray-700 dark:text-gray-300">
                {selectedExperiment.controlName}
              </h4>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-500">Visitors</span>
                  <span className="font-medium">
                    {results.control.visitors.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Conversions</span>
                  <span className="font-medium">
                    {results.control.conversions.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Conversion Rate</span>
                  <span className="font-medium">
                    {(results.control.conversionRate * 100).toFixed(2)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Variant */}
            <div className="rounded-lg bg-blue-50 p-4 dark:bg-blue-900/20">
              <h4 className="mb-3 font-medium text-blue-700 dark:text-blue-300">
                {selectedExperiment.variantName}
              </h4>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-500">Visitors</span>
                  <span className="font-medium">
                    {results.variant.visitors.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Conversions</span>
                  <span className="font-medium">
                    {results.variant.conversions.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Conversion Rate</span>
                  <span className="font-medium">
                    {(results.variant.conversionRate * 100).toFixed(2)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Statistics */}
          <div className="rounded-lg border border-gray-200 p-4 dark:border-gray-700">
            <h4 className="mb-3 font-medium text-gray-900 dark:text-white">
              Statistics
            </h4>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div>
                <div className="text-sm text-gray-500">Lift</div>
                <div
                  className={`text-xl font-semibold ${
                    results.statistics.liftPercentage > 0
                      ? "text-green-600"
                      : "text-red-600"
                  }`}
                >
                  {results.statistics.liftPercentage > 0 ? "+" : ""}
                  {results.statistics.liftPercentage.toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-sm text-gray-500">P-Value</div>
                <div className="text-xl font-semibold">
                  {results.statistics.pValue.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-sm text-gray-500">Confidence Interval</div>
                <div className="text-xl font-semibold">
                  [{(results.statistics.confidenceInterval[0] * 100).toFixed(2)}
                  %,{" "}
                  {(results.statistics.confidenceInterval[1] * 100).toFixed(2)}
                  %]
                </div>
              </div>
              <div>
                <div className="text-sm text-gray-500">Days Running</div>
                <div className="text-xl font-semibold">
                  {results.statistics.daysRunning}
                </div>
              </div>
            </div>

            {/* Recommendation */}
            <div
              className={`mt-4 rounded-lg p-3 ${
                results.statistics.isSignificant
                  ? "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-300"
                  : "bg-yellow-50 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-300"
              }`}
            >
              <div className="flex items-center gap-2">
                {results.statistics.isSignificant ? "✓" : "⏳"}
                <span className="font-medium">
                  {results.statistics.recommendedAction}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
