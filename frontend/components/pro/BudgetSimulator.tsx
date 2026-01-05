/**
 * Budget Simulator Component
 *
 * What-if budget reallocation tool for Pro dashboard.
 * Users can adjust budget allocation across platforms and see projected outcomes.
 *
 * Features:
 * - Per-platform budget sliders
 * - Zero-sum mode (reallocate without changing total)
 * - Real-time projection calculations
 * - Save/load scenarios
 * - Export results
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { AllocationSlider } from "./simulator/AllocationSlider";
import { OutcomeCard } from "./simulator/OutcomeCard";
import { ComparisonSummary } from "./simulator/ComparisonSummary";
import { ScenarioManager } from "./simulator/ScenarioManager";
import { UpgradeCTA } from "@/components/UpgradeCTA";
import { useTierAccess } from "@/hooks/useTierAccess";
import type {
  PlatformBudget,
  ProjectedOutcome,
  SimulationResult,
  SimulationModel,
  SavedScenario,
} from "@/types/budget-simulator";

interface BudgetSimulatorProps {
  className?: string;
}

const MODEL_OPTIONS: {
  id: SimulationModel;
  label: string;
  description: string;
}[] = [
  { id: "linear", label: "Linear", description: "Simple scaling" },
  {
    id: "efficiency_curve",
    label: "Efficiency Curve",
    description: "Diminishing returns",
  },
  {
    id: "forecast_integrated",
    label: "ML Forecast",
    description: "Machine learning",
  },
];

export function BudgetSimulator({ className = "" }: BudgetSimulatorProps) {
  // Tier access check
  const {
    canAccessSimulator,
    getUpgradeCTA,
    loading: tierLoading,
  } = useTierAccess();

  // State
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentAllocation, setCurrentAllocation] = useState<PlatformBudget[]>(
    []
  );
  const [proposedAllocation, setProposedAllocation] = useState<
    PlatformBudget[]
  >([]);
  const [simulationResult, setSimulationResult] =
    useState<SimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [selectedModel, setSelectedModel] =
    useState<SimulationModel>("efficiency_curve");
  const [isZeroSum, setIsZeroSum] = useState(true);
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({
    start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
    end: new Date().toISOString().slice(0, 10),
  });
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>([]);
  const [showScenarioManager, setShowScenarioManager] = useState(false);

  // Computed values
  const totalCurrentBudget = useMemo(
    () => currentAllocation.reduce((sum, p) => sum + p.budget, 0),
    [currentAllocation]
  );

  const totalProposedBudget = useMemo(
    () => proposedAllocation.reduce((sum, p) => sum + p.budget, 0),
    [proposedAllocation]
  );

  const hasChanges = useMemo(() => {
    if (currentAllocation.length !== proposedAllocation.length) return true;
    return proposedAllocation.some(proposed => {
      const current = currentAllocation.find(
        c => c.platform === proposed.platform
      );
      return current && Math.abs(current.budget - proposed.budget) > 0.01;
    });
  }, [currentAllocation, proposedAllocation]);

  // Fetch current allocation
  const fetchAllocation = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/simulator?start=${dateRange.start}&end=${dateRange.end}`
      );
      const data = await res.json();

      if (!data.ok) {
        throw new Error(data.error || "Failed to fetch allocation");
      }

      setCurrentAllocation(data.allocation || []);
      setProposedAllocation(data.allocation || []);
      setSimulationResult(null);
    } catch (err) {
      console.error("[BudgetSimulator] Fetch error:", err);
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setIsLoading(false);
    }
  }, [dateRange]);

  // Fetch saved scenarios
  const fetchScenarios = useCallback(async () => {
    try {
      const res = await fetch("/api/simulator/scenarios?limit=10");
      const data = await res.json();
      if (data.ok) {
        setSavedScenarios(data.scenarios || []);
      }
    } catch (err) {
      console.error("[BudgetSimulator] Failed to fetch scenarios:", err);
    }
  }, []);

  useEffect(() => {
    fetchAllocation();
    fetchScenarios();
  }, [fetchAllocation, fetchScenarios]);

  // Run simulation
  const runSimulation = useCallback(async () => {
    if (!hasChanges) return;

    setIsSimulating(true);
    setError(null);

    try {
      const res = await fetch("/api/simulator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentAllocation,
          proposedAllocation,
          model: selectedModel,
          dateRange,
        }),
      });

      const data = await res.json();

      if (!data.ok) {
        throw new Error(data.error || "Simulation failed");
      }

      setSimulationResult(data.result);
    } catch (err) {
      console.error("[BudgetSimulator] Simulation error:", err);
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setIsSimulating(false);
    }
  }, [
    currentAllocation,
    proposedAllocation,
    selectedModel,
    dateRange,
    hasChanges,
  ]);

  // Auto-simulate on changes (debounced)
  useEffect(() => {
    if (!hasChanges) return;

    const timer = setTimeout(() => {
      runSimulation();
    }, 500);

    return () => clearTimeout(timer);
  }, [proposedAllocation, selectedModel, hasChanges, runSimulation]);

  // Handle budget change for a platform
  const handleBudgetChange = useCallback(
    (platform: string, newBudget: number) => {
      setProposedAllocation(prev => {
        const updated = prev.map(p => {
          if (p.platform === platform) {
            return { ...p, budget: newBudget };
          }
          return p;
        });

        // Zero-sum mode: adjust other platforms proportionally
        if (isZeroSum && totalCurrentBudget > 0) {
          const platformIndex = updated.findIndex(p => p.platform === platform);
          const currentPlatform = currentAllocation.find(
            p => p.platform === platform
          );
          if (platformIndex === -1 || !currentPlatform) return updated;

          const budgetDelta = newBudget - currentPlatform.budget;
          const otherPlatforms = updated.filter(p => p.platform !== platform);
          const otherTotal = otherPlatforms.reduce(
            (sum, p) => sum + p.budget,
            0
          );

          if (otherTotal > 0 && budgetDelta !== 0) {
            // Distribute the delta proportionally among other platforms
            return updated.map(p => {
              if (p.platform === platform) return p;

              const share = p.budget / otherTotal;
              const adjustment = budgetDelta * share;
              return {
                ...p,
                budget: Math.max(0, p.budget - adjustment),
              };
            });
          }
        }

        return updated;
      });
    },
    [isZeroSum, totalCurrentBudget, currentAllocation]
  );

  // Reset to current allocation
  const handleReset = useCallback(() => {
    setProposedAllocation([...currentAllocation]);
    setSimulationResult(null);
  }, [currentAllocation]);

  // Save scenario
  const handleSaveScenario = useCallback(
    async (name: string, description?: string) => {
      if (!simulationResult) return;

      try {
        const res = await fetch("/api/simulator/scenarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description,
            currentAllocation,
            proposedAllocation,
            projectedOutcomes: simulationResult.outcomes,
            simulationResult,
            simulationModel: selectedModel,
            dateRange,
          }),
        });

        const data = await res.json();
        if (data.ok) {
          fetchScenarios();
          setShowScenarioManager(false);
        }
      } catch (err) {
        console.error("[BudgetSimulator] Save error:", err);
      }
    },
    [
      currentAllocation,
      proposedAllocation,
      simulationResult,
      selectedModel,
      dateRange,
      fetchScenarios,
    ]
  );

  // Load scenario
  const handleLoadScenario = useCallback((scenario: SavedScenario) => {
    setCurrentAllocation(scenario.currentAllocation);
    setProposedAllocation(scenario.proposedAllocation);
    setDateRange(scenario.dateRange);
    setShowScenarioManager(false);
  }, []);

  // Export to CSV
  const handleExport = useCallback(() => {
    if (!simulationResult) return;

    const headers = [
      "Platform",
      "Current Budget",
      "Proposed Budget",
      "Change %",
      "Projected Conversions",
      "Projected CPA",
      "Projected ROAS",
      "Confidence",
    ];
    const rows = simulationResult.outcomes.map(o => {
      const current = currentAllocation.find(c => c.platform === o.platform);
      const proposed = proposedAllocation.find(p => p.platform === o.platform);
      const changePercent =
        current && current.budget > 0
          ? (
              (((proposed?.budget || 0) - current.budget) / current.budget) *
              100
            ).toFixed(1)
          : "0";

      return [
        o.platform,
        current?.budget.toFixed(2) || "0",
        proposed?.budget.toFixed(2) || "0",
        `${changePercent}%`,
        o.projectedConversions.toFixed(0),
        `$${o.projectedCPA.toFixed(2)}`,
        o.projectedROAS.toFixed(2),
        `${(o.confidence * 100).toFixed(0)}%`,
      ];
    });

    const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `budget-simulation-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [simulationResult, currentAllocation, proposedAllocation]);

  // Loading state (both tier and data)
  if (tierLoading || isLoading) {
    return (
      <div className={`rounded-lg bg-white p-6 shadow ${className}`}>
        <div className="animate-pulse">
          <div className="mb-6 h-8 w-48 rounded bg-gray-200" />
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 rounded bg-gray-100" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Tier gate: Show upgrade CTA if user doesn't have simulator access
  if (!canAccessSimulator) {
    const cta = getUpgradeCTA("simulator");
    return (
      <div className={`rounded-lg bg-white p-6 shadow ${className}`}>
        <div className="py-8 text-center">
          <span className="mb-4 block text-4xl">📊</span>
          <h2 className="mb-2 text-xl font-bold text-gray-900">
            Budget Simulator
          </h2>
          <p className="mx-auto mb-6 max-w-md text-gray-600">
            Run what-if scenarios to optimize your marketing budget allocation
            across platforms and forecast the impact on conversions and ROI.
          </p>
          {cta && (
            <UpgradeCTA
              feature="simulator"
              title={cta.title}
              description={cta.description}
              targetTier={cta.targetTier}
              variant="card"
            />
          )}
        </div>
      </div>
    );
  }

  // Error state
  if (error && currentAllocation.length === 0) {
    return (
      <div className={`rounded-lg bg-white p-6 shadow ${className}`}>
        <div className="py-8 text-center">
          <p className="mb-4 text-red-600">{error}</p>
          <button
            onClick={fetchAllocation}
            className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Empty state
  if (currentAllocation.length === 0) {
    return (
      <div className={`rounded-lg bg-white p-6 shadow ${className}`}>
        <div className="py-12 text-center">
          <span className="mb-4 block text-4xl">💰</span>
          <h3 className="mb-2 text-lg font-semibold text-gray-900">
            No Budget Data
          </h3>
          <p className="mx-auto max-w-md text-gray-600">
            Connect marketing platforms or upload data to start simulating
            budget reallocation scenarios.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="rounded-lg bg-white p-6 shadow">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Budget Simulator
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Adjust budgets to see projected impact on conversions and
              efficiency
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowScenarioManager(true)}
              className="rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-700 hover:bg-gray-200"
            >
              📁 Scenarios ({savedScenarios.length})
            </button>
            <button
              onClick={handleExport}
              disabled={!simulationResult}
              className="rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-700 hover:bg-gray-200 disabled:opacity-50"
            >
              📥 Export
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-4 border-b border-gray-200 pb-4">
          {/* Model selector */}
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Model:</label>
            <select
              value={selectedModel}
              onChange={e =>
                setSelectedModel(e.target.value as SimulationModel)
              }
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            >
              {MODEL_OPTIONS.map(m => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Zero-sum toggle */}
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={isZeroSum}
              onChange={e => setIsZeroSum(e.target.checked)}
              className="rounded text-blue-600"
            />
            <span className="text-sm text-gray-700">Lock total budget</span>
          </label>

          {/* Reset button */}
          <button
            onClick={handleReset}
            disabled={!hasChanges}
            className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 disabled:opacity-50"
          >
            ↺ Reset
          </button>

          {/* Status indicator */}
          {isSimulating && (
            <span className="flex items-center gap-1 text-sm text-blue-600">
              <span className="animate-spin">⏳</span> Calculating...
            </span>
          )}
        </div>

        {/* Budget totals */}
        <div className="mt-4 flex items-center gap-6 text-sm">
          <div>
            <span className="text-gray-500">Current Total:</span>{" "}
            <span className="font-semibold">
              ${totalCurrentBudget.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="text-gray-500">Proposed Total:</span>{" "}
            <span
              className={`font-semibold ${totalProposedBudget !== totalCurrentBudget ? "text-blue-600" : ""}`}
            >
              ${totalProposedBudget.toLocaleString()}
            </span>
          </div>
          {totalProposedBudget !== totalCurrentBudget && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                totalProposedBudget > totalCurrentBudget
                  ? "bg-green-100 text-green-700"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {totalProposedBudget > totalCurrentBudget ? "+" : ""}
              {(
                ((totalProposedBudget - totalCurrentBudget) /
                  totalCurrentBudget) *
                100
              ).toFixed(1)}
              %
            </span>
          )}
        </div>
      </div>

      {/* Allocation Sliders */}
      <div className="rounded-lg bg-white p-6 shadow">
        <h3 className="mb-4 text-lg font-semibold text-gray-900">
          Budget Allocation
        </h3>
        <div className="space-y-4">
          {proposedAllocation.map(platform => {
            const current = currentAllocation.find(
              c => c.platform === platform.platform
            );
            return (
              <AllocationSlider
                key={platform.platform}
                platform={platform.platform}
                currentBudget={current?.budget || 0}
                proposedBudget={platform.budget}
                totalBudget={totalCurrentBudget}
                onChange={value => handleBudgetChange(platform.platform, value)}
              />
            );
          })}
        </div>
      </div>

      {/* Simulation Results */}
      {simulationResult && (
        <>
          {/* Comparison Summary */}
          <ComparisonSummary result={simulationResult} />

          {/* Per-platform outcomes */}
          <div className="rounded-lg bg-white p-6 shadow">
            <h3 className="mb-4 text-lg font-semibold text-gray-900">
              Platform Projections
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {simulationResult.outcomes.map(outcome => (
                <OutcomeCard key={outcome.platform} outcome={outcome} />
              ))}
            </div>
          </div>

          {/* Warnings */}
          {simulationResult.warnings.length > 0 && (
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
              <h4 className="mb-2 text-sm font-semibold text-yellow-800">
                ⚠️ Warnings
              </h4>
              <ul className="space-y-1 text-sm text-yellow-700">
                {simulationResult.warnings.map((warning, idx) => (
                  <li key={idx}>• {warning}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {/* Scenario Manager Modal */}
      {showScenarioManager && (
        <ScenarioManager
          scenarios={savedScenarios}
          canSave={!!simulationResult}
          onSave={handleSaveScenario}
          onLoad={handleLoadScenario}
          onClose={() => setShowScenarioManager(false)}
          onRefresh={fetchScenarios}
        />
      )}
    </div>
  );
}

export default BudgetSimulator;
