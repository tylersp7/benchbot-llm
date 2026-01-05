/**
 * Modeling Sandbox Component
 *
 * Scenario planning tool for Pro/Enterprise users.
 * Allows adjusting parameters and seeing dynamic forecast recalculations.
 *
 * Per FunnelLift_Pro_UI_Spec_FLA.md:
 * - Adjust knobs: CPC change, budget change, traffic scenarios
 * - Dynamic forecast recalculation
 * - Export sandbox scenario as "shareable insight"
 */

import React, { useState, useMemo } from "react";
import { track } from "@/lib/analytics";

interface ScenarioParameters {
  budgetChange: number; // -50 to +100 (percentage)
  cpcChange: number; // -50 to +50 (percentage)
  trafficChange: number; // -50 to +100 (percentage)
  conversionRateChange: number; // -30 to +30 (percentage)
}

interface ProjectedMetrics {
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  cpc: number;
  cpa: number;
  roas: number;
  revenue: number;
}

interface ModelingSandboxProps {
  /** Base metrics from current period */
  baseMetrics?: {
    spend: number;
    impressions: number;
    clicks: number;
    conversions: number;
    revenue: number;
    cpc: number;
    cpa: number;
    roas: number;
  };
  /** Callback when scenario is saved */
  onScenarioSave?: (scenario: SavedScenario) => void;
}

interface SavedScenario {
  id: string;
  name: string;
  parameters: ScenarioParameters;
  projectedMetrics: ProjectedMetrics;
  createdAt: string;
}

const DEFAULT_BASE_METRICS = {
  spend: 10000,
  impressions: 500000,
  clicks: 15000,
  conversions: 300,
  revenue: 45000,
  cpc: 0.67,
  cpa: 33.33,
  roas: 4.5,
};

export function ModelingSandbox({
  baseMetrics = DEFAULT_BASE_METRICS,
  onScenarioSave,
}: ModelingSandboxProps) {
  const [parameters, setParameters] = useState<ScenarioParameters>({
    budgetChange: 0,
    cpcChange: 0,
    trafficChange: 0,
    conversionRateChange: 0,
  });

  const [scenarioName, setScenarioName] = useState("");
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>([]);
  const [showExportModal, setShowExportModal] = useState(false);

  // Calculate projected metrics based on parameter changes
  const projectedMetrics = useMemo((): ProjectedMetrics => {
    const budgetMultiplier = 1 + parameters.budgetChange / 100;
    const cpcMultiplier = 1 + parameters.cpcChange / 100;
    const trafficMultiplier = 1 + parameters.trafficChange / 100;
    const cvrMultiplier = 1 + parameters.conversionRateChange / 100;

    // Calculate new spend
    const newSpend = baseMetrics.spend * budgetMultiplier;

    // CPC affects how many clicks we get for our spend
    const newCpc = baseMetrics.cpc * cpcMultiplier;

    // Traffic change affects impressions independently
    const newImpressions =
      baseMetrics.impressions * trafficMultiplier * budgetMultiplier;

    // Clicks = Spend / CPC (budget up, CPC down = more clicks)
    const newClicks = newSpend / newCpc;

    // Conversion rate affects conversions
    const baseCvr = baseMetrics.conversions / baseMetrics.clicks;
    const newCvr = baseCvr * cvrMultiplier;
    const newConversions = newClicks * newCvr;

    // Revenue scales with conversions
    const revenuePerConversion = baseMetrics.revenue / baseMetrics.conversions;
    const newRevenue = newConversions * revenuePerConversion;

    // Calculate CPA and ROAS
    const newCpa = newConversions > 0 ? newSpend / newConversions : 0;
    const newRoas = newSpend > 0 ? newRevenue / newSpend : 0;

    return {
      spend: newSpend,
      impressions: Math.round(newImpressions),
      clicks: Math.round(newClicks),
      conversions: Math.round(newConversions),
      cpc: newCpc,
      cpa: newCpa,
      roas: newRoas,
      revenue: newRevenue,
    };
  }, [baseMetrics, parameters]);

  // Calculate percentage changes from base
  const getChange = (
    current: number,
    base: number
  ): { value: number; isPositive: boolean } => {
    if (base === 0) return { value: 0, isPositive: true };
    const change = ((current - base) / base) * 100;
    return {
      value: change,
      isPositive: change >= 0,
    };
  };

  const handleParameterChange = (
    param: keyof ScenarioParameters,
    value: number
  ) => {
    setParameters(prev => ({ ...prev, [param]: value }));
    track("sandbox_parameter_changed", { parameter: param, value });
  };

  const handleReset = () => {
    setParameters({
      budgetChange: 0,
      cpcChange: 0,
      trafficChange: 0,
      conversionRateChange: 0,
    });
    track("sandbox_reset");
  };

  const handleSaveScenario = () => {
    if (!scenarioName.trim()) return;

    const scenario: SavedScenario = {
      id: `scenario-${Date.now()}`,
      name: scenarioName,
      parameters: { ...parameters },
      projectedMetrics: { ...projectedMetrics },
      createdAt: new Date().toISOString(),
    };

    setSavedScenarios(prev => [...prev, scenario]);
    onScenarioSave?.(scenario);
    setScenarioName("");
    track("sandbox_scenario_saved", {
      scenarioId: scenario.id,
      name: scenario.name,
    });
  };

  const handleExport = (format: "json" | "csv") => {
    const exportData = {
      name: scenarioName || "Unnamed Scenario",
      createdAt: new Date().toISOString(),
      baseMetrics,
      adjustments: parameters,
      projectedMetrics,
    };

    if (format === "json") {
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `scenario-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      // CSV export
      const rows = [
        ["Metric", "Base Value", "Projected Value", "Change (%)"],
        [
          "Spend",
          baseMetrics.spend,
          projectedMetrics.spend,
          getChange(projectedMetrics.spend, baseMetrics.spend).value.toFixed(1),
        ],
        [
          "Impressions",
          baseMetrics.impressions,
          projectedMetrics.impressions,
          getChange(
            projectedMetrics.impressions,
            baseMetrics.impressions
          ).value.toFixed(1),
        ],
        [
          "Clicks",
          baseMetrics.clicks,
          projectedMetrics.clicks,
          getChange(projectedMetrics.clicks, baseMetrics.clicks).value.toFixed(
            1
          ),
        ],
        [
          "Conversions",
          baseMetrics.conversions,
          projectedMetrics.conversions,
          getChange(
            projectedMetrics.conversions,
            baseMetrics.conversions
          ).value.toFixed(1),
        ],
        [
          "CPC",
          baseMetrics.cpc,
          projectedMetrics.cpc.toFixed(2),
          getChange(projectedMetrics.cpc, baseMetrics.cpc).value.toFixed(1),
        ],
        [
          "CPA",
          baseMetrics.cpa,
          projectedMetrics.cpa.toFixed(2),
          getChange(projectedMetrics.cpa, baseMetrics.cpa).value.toFixed(1),
        ],
        [
          "ROAS",
          baseMetrics.roas,
          projectedMetrics.roas.toFixed(2),
          getChange(projectedMetrics.roas, baseMetrics.roas).value.toFixed(1),
        ],
        [
          "Revenue",
          baseMetrics.revenue,
          projectedMetrics.revenue.toFixed(2),
          getChange(
            projectedMetrics.revenue,
            baseMetrics.revenue
          ).value.toFixed(1),
        ],
      ];
      const csv = rows.map(row => row.join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `scenario-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }

    track("sandbox_scenario_exported", { format });
    setShowExportModal(false);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat("en-US").format(Math.round(value));
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Modeling Sandbox</h2>
            <p className="text-sm text-indigo-100">
              Adjust parameters to see projected outcomes
            </p>
          </div>
          <div className="flex space-x-2">
            <button
              onClick={handleReset}
              className="rounded-lg bg-white/20 px-3 py-1.5 text-sm text-white transition-colors hover:bg-white/30"
            >
              Reset
            </button>
            <button
              onClick={() => setShowExportModal(true)}
              className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50"
            >
              Export
            </button>
          </div>
        </div>
      </div>

      <div className="p-6">
        {/* Parameter Sliders */}
        <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Budget Change */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700">
                Budget Change
              </label>
              <span
                className={`text-sm font-bold ${parameters.budgetChange >= 0 ? "text-green-600" : "text-red-600"}`}
              >
                {parameters.budgetChange >= 0 ? "+" : ""}
                {parameters.budgetChange}%
              </span>
            </div>
            <input
              type="range"
              min="-50"
              max="100"
              value={parameters.budgetChange}
              onChange={e =>
                handleParameterChange("budgetChange", parseInt(e.target.value))
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-indigo-600"
            />
            <div className="flex justify-between text-xs text-gray-400">
              <span>-50%</span>
              <span>0%</span>
              <span>+100%</span>
            </div>
          </div>

          {/* CPC Change */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700">
                CPC Change
              </label>
              <span
                className={`text-sm font-bold ${parameters.cpcChange <= 0 ? "text-green-600" : "text-red-600"}`}
              >
                {parameters.cpcChange >= 0 ? "+" : ""}
                {parameters.cpcChange}%
              </span>
            </div>
            <input
              type="range"
              min="-50"
              max="50"
              value={parameters.cpcChange}
              onChange={e =>
                handleParameterChange("cpcChange", parseInt(e.target.value))
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-indigo-600"
            />
            <div className="flex justify-between text-xs text-gray-400">
              <span>-50%</span>
              <span>0%</span>
              <span>+50%</span>
            </div>
          </div>

          {/* Traffic Change */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700">
                Traffic/Impressions
              </label>
              <span
                className={`text-sm font-bold ${parameters.trafficChange >= 0 ? "text-green-600" : "text-red-600"}`}
              >
                {parameters.trafficChange >= 0 ? "+" : ""}
                {parameters.trafficChange}%
              </span>
            </div>
            <input
              type="range"
              min="-50"
              max="100"
              value={parameters.trafficChange}
              onChange={e =>
                handleParameterChange("trafficChange", parseInt(e.target.value))
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-indigo-600"
            />
            <div className="flex justify-between text-xs text-gray-400">
              <span>-50%</span>
              <span>0%</span>
              <span>+100%</span>
            </div>
          </div>

          {/* Conversion Rate Change */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700">
                Conversion Rate
              </label>
              <span
                className={`text-sm font-bold ${parameters.conversionRateChange >= 0 ? "text-green-600" : "text-red-600"}`}
              >
                {parameters.conversionRateChange >= 0 ? "+" : ""}
                {parameters.conversionRateChange}%
              </span>
            </div>
            <input
              type="range"
              min="-30"
              max="30"
              value={parameters.conversionRateChange}
              onChange={e =>
                handleParameterChange(
                  "conversionRateChange",
                  parseInt(e.target.value)
                )
              }
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-indigo-600"
            />
            <div className="flex justify-between text-xs text-gray-400">
              <span>-30%</span>
              <span>0%</span>
              <span>+30%</span>
            </div>
          </div>
        </div>

        {/* Projected Results */}
        <div className="border-t border-gray-200 pt-6">
          <h3 className="mb-4 text-lg font-semibold text-gray-900">
            Projected Results
          </h3>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              {
                label: "Spend",
                base: baseMetrics.spend,
                projected: projectedMetrics.spend,
                format: formatCurrency,
                inverse: true,
              },
              {
                label: "Clicks",
                base: baseMetrics.clicks,
                projected: projectedMetrics.clicks,
                format: formatNumber,
              },
              {
                label: "Conversions",
                base: baseMetrics.conversions,
                projected: projectedMetrics.conversions,
                format: formatNumber,
              },
              {
                label: "Revenue",
                base: baseMetrics.revenue,
                projected: projectedMetrics.revenue,
                format: formatCurrency,
              },
              {
                label: "CPC",
                base: baseMetrics.cpc,
                projected: projectedMetrics.cpc,
                format: (v: number) => `$${v.toFixed(2)}`,
                inverse: true,
              },
              {
                label: "CPA",
                base: baseMetrics.cpa,
                projected: projectedMetrics.cpa,
                format: (v: number) => `$${v.toFixed(2)}`,
                inverse: true,
              },
              {
                label: "ROAS",
                base: baseMetrics.roas,
                projected: projectedMetrics.roas,
                format: (v: number) => `${v.toFixed(2)}x`,
              },
              {
                label: "Impressions",
                base: baseMetrics.impressions,
                projected: projectedMetrics.impressions,
                format: formatNumber,
              },
            ].map(metric => {
              const change = getChange(metric.projected, metric.base);
              const isGood = metric.inverse
                ? !change.isPositive
                : change.isPositive;

              return (
                <div key={metric.label} className="rounded-lg bg-gray-50 p-4">
                  <p className="text-xs uppercase tracking-wider text-gray-500">
                    {metric.label}
                  </p>
                  <p className="mt-1 text-lg font-bold text-gray-900">
                    {metric.format(metric.projected)}
                  </p>
                  <div className="mt-1 flex items-center">
                    <span
                      className={`text-xs font-medium ${
                        Math.abs(change.value) < 0.5
                          ? "text-gray-500"
                          : isGood
                            ? "text-green-600"
                            : "text-red-600"
                      }`}
                    >
                      {change.value >= 0 ? "+" : ""}
                      {change.value.toFixed(1)}%
                    </span>
                    <span className="ml-2 text-xs text-gray-400">vs base</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Save Scenario */}
        <div className="mt-6 border-t border-gray-200 pt-6">
          <div className="flex items-center space-x-3">
            <input
              type="text"
              value={scenarioName}
              onChange={e => setScenarioName(e.target.value)}
              placeholder="Name this scenario..."
              className="flex-1 rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-indigo-500"
            />
            <button
              onClick={handleSaveScenario}
              disabled={!scenarioName.trim()}
              className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-300"
            >
              Save Scenario
            </button>
          </div>
        </div>

        {/* Saved Scenarios */}
        {savedScenarios.length > 0 && (
          <div className="mt-6 border-t border-gray-200 pt-6">
            <h3 className="mb-3 text-sm font-semibold text-gray-700">
              Saved Scenarios
            </h3>
            <div className="space-y-2">
              {savedScenarios.map(scenario => (
                <div
                  key={scenario.id}
                  className="flex items-center justify-between rounded-lg bg-gray-50 p-3"
                >
                  <div>
                    <p className="font-medium text-gray-900">{scenario.name}</p>
                    <p className="text-xs text-gray-500">
                      {new Date(scenario.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    onClick={() => setParameters(scenario.parameters)}
                    className="text-sm text-indigo-600 hover:text-indigo-700"
                  >
                    Load
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-bold text-gray-900">
              Export Scenario
            </h3>
            <p className="mb-4 text-sm text-gray-600">Choose export format:</p>
            <div className="space-y-2">
              <button
                onClick={() => handleExport("json")}
                className="w-full rounded-lg bg-gray-100 px-4 py-2 text-left text-gray-900 transition-colors hover:bg-gray-200"
              >
                <span className="font-medium">JSON</span>
                <span className="ml-2 text-xs text-gray-500">
                  Full data export
                </span>
              </button>
              <button
                onClick={() => handleExport("csv")}
                className="w-full rounded-lg bg-gray-100 px-4 py-2 text-left text-gray-900 transition-colors hover:bg-gray-200"
              >
                <span className="font-medium">CSV</span>
                <span className="ml-2 text-xs text-gray-500">
                  Spreadsheet compatible
                </span>
              </button>
            </div>
            <button
              onClick={() => setShowExportModal(false)}
              className="mt-4 w-full px-4 py-2 text-gray-600 transition-colors hover:text-gray-900"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ModelingSandbox;
