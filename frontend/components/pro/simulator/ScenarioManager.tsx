/**
 * Scenario Manager Component
 *
 * Modal for saving, loading, and managing budget scenarios.
 */

import React, { useState } from "react";
import type { SavedScenario } from "@/types/budget-simulator";

interface ScenarioManagerProps {
  scenarios: SavedScenario[];
  canSave: boolean;
  onSave: (name: string, description?: string) => void;
  onLoad: (scenario: SavedScenario) => void;
  onClose: () => void;
  onRefresh: () => void;
}

export function ScenarioManager({
  scenarios,
  canSave,
  onSave,
  onLoad,
  onClose,
  onRefresh,
}: ScenarioManagerProps) {
  const [activeTab, setActiveTab] = useState<"save" | "load">("load");
  const [scenarioName, setScenarioName] = useState("");
  const [scenarioDescription, setScenarioDescription] = useState("");
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const handleSave = () => {
    if (!scenarioName.trim()) return;
    onSave(scenarioName.trim(), scenarioDescription.trim() || undefined);
    setScenarioName("");
    setScenarioDescription("");
  };

  const handleDelete = async (scenarioId: string) => {
    setIsDeleting(scenarioId);
    try {
      const res = await fetch(`/api/simulator/${scenarioId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        onRefresh();
      }
    } catch (err) {
      console.error("Delete error:", err);
    } finally {
      setIsDeleting(null);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
      <div className="max-h-[80vh] w-full max-w-lg overflow-hidden rounded-lg bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 p-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Saved Scenarios
          </h3>
          <button
            onClick={onClose}
            className="text-2xl leading-none text-gray-500 hover:text-gray-700"
          >
            ×
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab("load")}
            className={`flex-1 py-3 text-sm font-medium ${
              activeTab === "load"
                ? "border-b-2 border-blue-600 text-blue-600"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Load Scenario
          </button>
          <button
            onClick={() => setActiveTab("save")}
            className={`flex-1 py-3 text-sm font-medium ${
              activeTab === "save"
                ? "border-b-2 border-blue-600 text-blue-600"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Save Current
          </button>
        </div>

        {/* Content */}
        <div className="max-h-[50vh] overflow-y-auto p-4">
          {activeTab === "save" ? (
            <div className="space-y-4">
              {!canSave && (
                <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
                  Run a simulation first to save the current scenario.
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Scenario Name *
                </label>
                <input
                  type="text"
                  value={scenarioName}
                  onChange={e => setScenarioName(e.target.value)}
                  placeholder="e.g., Q1 Budget Shift to Google"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  disabled={!canSave}
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Description (optional)
                </label>
                <textarea
                  value={scenarioDescription}
                  onChange={e => setScenarioDescription(e.target.value)}
                  placeholder="Describe the rationale for this scenario..."
                  rows={3}
                  className="w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  disabled={!canSave}
                />
              </div>

              <button
                onClick={handleSave}
                disabled={!canSave || !scenarioName.trim()}
                className="w-full rounded-lg bg-blue-600 py-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save Scenario
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {scenarios.length === 0 ? (
                <div className="py-8 text-center text-gray-500">
                  <span className="mb-2 block text-3xl">📁</span>
                  <p>No saved scenarios yet</p>
                  <p className="mt-1 text-sm">
                    Create your first scenario by adjusting budgets and clicking
                    Save
                  </p>
                </div>
              ) : (
                scenarios.map(scenario => (
                  <div
                    key={scenario.id}
                    className="rounded-lg border border-gray-200 bg-gray-50 p-3 hover:border-gray-300"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h4 className="font-medium text-gray-900">
                          {scenario.name}
                        </h4>
                        {scenario.description && (
                          <p className="mt-0.5 text-sm text-gray-600">
                            {scenario.description}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-gray-500">
                          {formatDate(scenario.createdAt)} •{" "}
                          {scenario.simulationModel}
                        </p>
                      </div>
                      <div className="ml-3 flex items-center gap-2">
                        <button
                          onClick={() => onLoad(scenario)}
                          className="rounded bg-blue-600 px-3 py-1.5 text-sm text-white hover:bg-blue-700"
                        >
                          Load
                        </button>
                        <button
                          onClick={() => handleDelete(scenario.id)}
                          disabled={isDeleting === scenario.id}
                          className="rounded px-2 py-1.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {isDeleting === scenario.id ? "..." : "🗑️"}
                        </button>
                      </div>
                    </div>

                    {/* Quick stats */}
                    <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                      <span>
                        {scenario.proposedAllocation.length} platforms
                      </span>
                      <span>
                        $
                        {scenario.proposedAllocation
                          .reduce((sum, p) => sum + p.budget, 0)
                          .toLocaleString(undefined, {
                            maximumFractionDigits: 0,
                          })}{" "}
                        total
                      </span>
                      {scenario.isApplied && (
                        <span className="text-green-600">✓ Applied</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ScenarioManager;
