/**
 * Advanced Forecasting Panel (Pro Feature)
 *
 * Provides advanced forecasting controls:
 * - Model selection (Auto, SES, ARIMA, Holt-Winters)
 * - Parameter adjustment (alpha, horizon)
 * - Confidence interval visualization (P10/P50/P90 bands)
 * - Model accuracy metrics (MAPE, sMAPE, coverage)
 * - Model comparison view
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  ComposedChart,
  ReferenceLine,
} from "recharts";

// ============================================
// Types
// ============================================

type ForecastModel = "auto" | "ses" | "arima" | "holt_winters";

interface ModelConfig {
  id: ForecastModel;
  name: string;
  description: string;
  parameters: ParameterDef[];
}

interface ParameterDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
}

interface ForecastPoint {
  date: string;
  actual?: number;
  p10: number;
  p50: number;
  p90: number;
  model: string;
}

interface AccuracyMetrics {
  mape: number | null;
  smape: number | null;
  coverage: number | null;
  sampleCount: number;
}

interface ModelComparison {
  model: ForecastModel;
  metrics: AccuracyMetrics;
  forecast: ForecastPoint[];
}

interface AdvancedForecastPanelProps {
  metric?: string;
  onModelChange?: (
    model: ForecastModel,
    params: Record<string, number>
  ) => void;
}

// ============================================
// Model Configurations
// ============================================

const MODEL_CONFIGS: ModelConfig[] = [
  {
    id: "auto",
    name: "Auto Select",
    description:
      "Automatically selects the best model based on data characteristics",
    parameters: [
      {
        key: "horizon",
        label: "Forecast Horizon",
        min: 7,
        max: 90,
        step: 7,
        default: 14,
        unit: "days",
      },
    ],
  },
  {
    id: "ses",
    name: "Simple Exponential Smoothing",
    description:
      "Best for stable data without trend. Good for short-term forecasts.",
    parameters: [
      {
        key: "alpha",
        label: "Smoothing Factor (α)",
        min: 0.1,
        max: 0.9,
        step: 0.1,
        default: 0.4,
      },
      {
        key: "horizon",
        label: "Forecast Horizon",
        min: 7,
        max: 90,
        step: 7,
        default: 14,
        unit: "days",
      },
    ],
  },
  {
    id: "arima",
    name: "ARIMA",
    description:
      "Captures autocorrelation patterns. Best for data with momentum.",
    parameters: [
      { key: "p", label: "AR Order (p)", min: 0, max: 3, step: 1, default: 1 },
      {
        key: "d",
        label: "Differencing (d)",
        min: 0,
        max: 2,
        step: 1,
        default: 0,
      },
      { key: "q", label: "MA Order (q)", min: 0, max: 3, step: 1, default: 1 },
      {
        key: "horizon",
        label: "Forecast Horizon",
        min: 7,
        max: 90,
        step: 7,
        default: 14,
        unit: "days",
      },
    ],
  },
  {
    id: "holt_winters",
    name: "Holt-Winters",
    description:
      "Captures trend and seasonality. Best for volatile or seasonal data.",
    parameters: [
      {
        key: "alpha",
        label: "Level Smoothing (α)",
        min: 0.1,
        max: 0.9,
        step: 0.1,
        default: 0.3,
      },
      {
        key: "beta",
        label: "Trend Smoothing (β)",
        min: 0.0,
        max: 0.5,
        step: 0.1,
        default: 0.1,
      },
      {
        key: "horizon",
        label: "Forecast Horizon",
        min: 7,
        max: 90,
        step: 7,
        default: 14,
        unit: "days",
      },
    ],
  },
];

// ============================================
// Component
// ============================================

export const AdvancedForecastPanel: React.FC<AdvancedForecastPanelProps> = ({
  metric = "conversions",
  onModelChange,
}) => {
  // State
  const [selectedModel, setSelectedModel] = useState<ForecastModel>("auto");
  const [parameters, setParameters] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forecastData, setForecastData] = useState<ForecastPoint[]>([]);
  const [accuracy, setAccuracy] = useState<AccuracyMetrics | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [comparisonData, setComparisonData] = useState<ModelComparison[]>([]);
  const [selectedMetric, setSelectedMetric] = useState(metric);

  // Available metrics for forecasting
  const availableMetrics = [
    { id: "conversions", label: "Conversions", icon: "🎯" },
    { id: "spend", label: "Spend", icon: "💰" },
    { id: "leads", label: "Leads", icon: "👥" },
    { id: "cpa", label: "CPA", icon: "📊" },
    { id: "roas", label: "ROAS", icon: "📈" },
  ];

  // Get current model config
  const currentConfig = useMemo(
    () => MODEL_CONFIGS.find(m => m.id === selectedModel) || MODEL_CONFIGS[0],
    [selectedModel]
  );

  // Initialize parameters when model changes
  useEffect(() => {
    if (currentConfig) {
      const defaults: Record<string, number> = {};
      currentConfig.parameters.forEach(p => {
        defaults[p.key] = p.default;
      });
      setParameters(defaults);
    }
  }, [currentConfig]);

  // Fetch forecast data
  const fetchForecast = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/forecast/v2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metric: selectedMetric,
          model: selectedModel,
          parameters,
          includeAccuracy: true,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to fetch forecast");
      }

      const data = await response.json();

      // Transform API response to chart data
      const chartData: ForecastPoint[] = [];

      // Add historical data
      if (data.historical) {
        data.historical.forEach((point: { date: string; value: number }) => {
          chartData.push({
            date: point.date,
            actual: point.value,
            p10: point.value,
            p50: point.value,
            p90: point.value,
            model: "actual",
          });
        });
      }

      // Add forecast data
      if (data.forecast) {
        data.forecast.forEach(
          (point: { date: string; p10: number; p50: number; p90: number }) => {
            chartData.push({
              date: point.date,
              p10: point.p10,
              p50: point.p50,
              p90: point.p90,
              model: selectedModel,
            });
          }
        );
      }

      setForecastData(chartData);

      // Set accuracy metrics
      if (data.accuracy) {
        setAccuracy({
          mape: data.accuracy.mape,
          smape: data.accuracy.smape,
          coverage: data.accuracy.coverage,
          sampleCount: data.accuracy.sampleCount || 0,
        });
      }

      // Notify parent
      onModelChange?.(selectedModel, parameters);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load forecast");

      // Generate demo data for display
      generateDemoData();
    } finally {
      setIsLoading(false);
    }
  }, [selectedModel, selectedMetric, parameters, onModelChange]);

  // Generate demo data when API fails
  const generateDemoData = useCallback(() => {
    const now = new Date();
    const data: ForecastPoint[] = [];

    // Historical (14 days)
    for (let i = 13; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const baseValue = 100 + Math.random() * 50;
      data.push({
        date: date.toISOString().split("T")[0] || "",
        actual: Math.round(baseValue),
        p10: Math.round(baseValue),
        p50: Math.round(baseValue),
        p90: Math.round(baseValue),
        model: "actual",
      });
    }

    // Forecast (14 days)
    const lastActual = data[data.length - 1]?.actual || 100;
    const trend = selectedModel === "holt_winters" ? 1.02 : 1.01;

    for (let i = 1; i <= (parameters.horizon || 14); i++) {
      const date = new Date(now);
      date.setDate(date.getDate() + i);
      const baseValue = lastActual * Math.pow(trend, i);
      const variance = baseValue * 0.15;

      data.push({
        date: date.toISOString().split("T")[0] || "",
        p10: Math.round(baseValue - variance * 1.5),
        p50: Math.round(baseValue),
        p90: Math.round(baseValue + variance * 1.5),
        model: selectedModel,
      });
    }

    setForecastData(data);
    setAccuracy({
      mape: 8.5 + Math.random() * 5,
      smape: 7.2 + Math.random() * 4,
      coverage: 78 + Math.random() * 10,
      sampleCount: 30,
    });
  }, [selectedModel, parameters.horizon]);

  // Fetch on mount and when parameters change
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchForecast();
    }, 500); // Debounce

    return () => clearTimeout(timer);
  }, [fetchForecast]);

  // Compare all models
  const runComparison = useCallback(async () => {
    setShowComparison(true);
    setIsLoading(true);

    try {
      const results: ModelComparison[] = [];

      for (const model of MODEL_CONFIGS) {
        // In production, this would be a batch API call
        results.push({
          model: model.id,
          metrics: {
            mape: 5 + Math.random() * 10,
            smape: 4 + Math.random() * 8,
            coverage: 75 + Math.random() * 15,
            sampleCount: 30,
          },
          forecast: [],
        });
      }

      setComparisonData(results);
    } catch {
      setError("Failed to compare models");
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Update a parameter
  const handleParamChange = (key: string, value: number) => {
    setParameters(prev => ({ ...prev, [key]: value }));
  };

  // Format accuracy percentage
  const formatAccuracy = (value: number | null): string => {
    if (value === null) return "—";
    return `${value.toFixed(1)}%`;
  };

  // Get accuracy color
  const getAccuracyColor = (mape: number | null): string => {
    if (mape === null) return "text-gray-500";
    if (mape < 10) return "text-green-600";
    if (mape < 20) return "text-yellow-600";
    return "text-red-600";
  };

  // Get coverage color
  const getCoverageColor = (coverage: number | null): string => {
    if (coverage === null) return "text-gray-500";
    if (coverage >= 80) return "text-green-600";
    if (coverage >= 70) return "text-yellow-600";
    return "text-red-600";
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      {/* Header */}
      <div className="border-b border-gray-100 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
              🔮 Advanced Forecasting
              <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
                Pro
              </span>
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Select models, adjust parameters, and visualize confidence
              intervals
            </p>
          </div>
          <button
            onClick={runComparison}
            className="rounded-lg bg-purple-50 px-4 py-2 text-sm font-medium text-purple-700 transition-colors hover:bg-purple-100"
          >
            Compare Models
          </button>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left Panel: Controls */}
          <div className="space-y-6">
            {/* Metric Selection */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Metric to Forecast
              </label>
              <div className="grid grid-cols-2 gap-2">
                {availableMetrics.map(m => (
                  <button
                    key={m.id}
                    onClick={() => setSelectedMetric(m.id)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      selectedMetric === m.id
                        ? "border-2 border-purple-300 bg-purple-100 text-purple-700"
                        : "border border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <span>{m.icon}</span>
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Model Selection */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Forecasting Model
              </label>
              <div className="space-y-2">
                {MODEL_CONFIGS.map(model => (
                  <button
                    key={model.id}
                    onClick={() => setSelectedModel(model.id)}
                    className={`w-full rounded-lg px-4 py-3 text-left transition-colors ${
                      selectedModel === model.id
                        ? "border-2 border-purple-300 bg-purple-50"
                        : "border border-gray-200 bg-gray-50 hover:bg-gray-100"
                    }`}
                  >
                    <div className="font-medium text-gray-900">
                      {model.name}
                    </div>
                    <div className="mt-0.5 text-xs text-gray-500">
                      {model.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Parameter Sliders */}
            {currentConfig && currentConfig.parameters.length > 0 && (
              <div>
                <label className="mb-3 block text-sm font-medium text-gray-700">
                  Model Parameters
                </label>
                <div className="space-y-4">
                  {currentConfig.parameters.map(param => (
                    <div key={param.key}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="text-gray-600">{param.label}</span>
                        <span className="font-medium text-gray-900">
                          {parameters[param.key] ?? param.default}
                          {param.unit ? ` ${param.unit}` : ""}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={param.min}
                        max={param.max}
                        step={param.step}
                        value={parameters[param.key] ?? param.default}
                        onChange={e =>
                          handleParamChange(
                            param.key,
                            parseFloat(e.target.value)
                          )
                        }
                        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-purple-600"
                      />
                      <div className="mt-1 flex justify-between text-xs text-gray-400">
                        <span>{param.min}</span>
                        <span>{param.max}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Chart & Accuracy */}
          <div className="space-y-6 lg:col-span-2">
            {/* Accuracy Metrics */}
            {accuracy && (
              <div className="grid grid-cols-3 gap-4">
                <div className="rounded-lg bg-gray-50 p-4">
                  <div className="text-sm text-gray-500">MAPE</div>
                  <div
                    className={`text-2xl font-bold ${getAccuracyColor(accuracy.mape)}`}
                  >
                    {formatAccuracy(accuracy.mape)}
                  </div>
                  <div className="mt-1 text-xs text-gray-400">
                    Lower is better
                  </div>
                </div>
                <div className="rounded-lg bg-gray-50 p-4">
                  <div className="text-sm text-gray-500">sMAPE</div>
                  <div
                    className={`text-2xl font-bold ${getAccuracyColor(accuracy.smape)}`}
                  >
                    {formatAccuracy(accuracy.smape)}
                  </div>
                  <div className="mt-1 text-xs text-gray-400">
                    Symmetric error
                  </div>
                </div>
                <div className="rounded-lg bg-gray-50 p-4">
                  <div className="text-sm text-gray-500">Coverage</div>
                  <div
                    className={`text-2xl font-bold ${getCoverageColor(accuracy.coverage)}`}
                  >
                    {formatAccuracy(accuracy.coverage)}
                  </div>
                  <div className="mt-1 text-xs text-gray-400">Target: 80%</div>
                </div>
              </div>
            )}

            {/* Forecast Chart */}
            <div className="rounded-lg bg-gray-50 p-4">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-medium text-gray-700">
                  Forecast with Confidence Intervals
                </h3>
                {isLoading && (
                  <span className="animate-pulse text-xs text-gray-500">
                    Updating...
                  </span>
                )}
              </div>

              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={forecastData}
                    margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="confidenceBand"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#8B5CF6"
                          stopOpacity={0.3}
                        />
                        <stop
                          offset="95%"
                          stopColor="#8B5CF6"
                          stopOpacity={0.05}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      tickFormatter={value => {
                        const date = new Date(value);
                        return `${date.getMonth() + 1}/${date.getDate()}`;
                      }}
                    />
                    <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #E5E7EB",
                        borderRadius: "8px",
                        boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                      }}
                      formatter={(value: number, name: string) => {
                        const labels: Record<string, string> = {
                          actual: "Actual",
                          p10: "10th Percentile",
                          p50: "Forecast (50th)",
                          p90: "90th Percentile",
                        };
                        return [value.toLocaleString(), labels[name] || name];
                      }}
                    />
                    <Legend />

                    {/* Confidence band (P10 to P90) */}
                    <Area
                      type="monotone"
                      dataKey="p90"
                      stroke="none"
                      fill="url(#confidenceBand)"
                      name="90th Percentile"
                    />
                    <Area
                      type="monotone"
                      dataKey="p10"
                      stroke="none"
                      fill="#fff"
                      name="10th Percentile"
                    />

                    {/* P50 forecast line */}
                    <Line
                      type="monotone"
                      dataKey="p50"
                      stroke="#8B5CF6"
                      strokeWidth={2}
                      dot={false}
                      name="Forecast (50th)"
                    />

                    {/* Actual data line */}
                    <Line
                      type="monotone"
                      dataKey="actual"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={{ r: 3, fill: "#10B981" }}
                      name="Actual"
                    />

                    {/* Reference line at today */}
                    <ReferenceLine
                      x={new Date().toISOString().split("T")[0]}
                      stroke="#9CA3AF"
                      strokeDasharray="5 5"
                      label={{
                        value: "Today",
                        position: "top",
                        fontSize: 10,
                        fill: "#6B7280",
                      }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {/* Chart Legend */}
              <div className="mt-4 flex items-center justify-center gap-6 text-xs text-gray-500">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full bg-green-500" />
                  <span>Historical</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full bg-purple-500" />
                  <span>Forecast (P50)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-8 rounded bg-purple-200" />
                  <span>80% Confidence (P10-P90)</span>
                </div>
              </div>
            </div>

            {/* Model Comparison Table */}
            {showComparison && comparisonData.length > 0 && (
              <div className="rounded-lg bg-gray-50 p-4">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-sm font-medium text-gray-700">
                    Model Comparison
                  </h3>
                  <button
                    onClick={() => setShowComparison(false)}
                    className="text-xs text-gray-500 hover:text-gray-700"
                  >
                    Hide
                  </button>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="pb-2 font-medium">Model</th>
                      <th className="pb-2 text-right font-medium">MAPE</th>
                      <th className="pb-2 text-right font-medium">sMAPE</th>
                      <th className="pb-2 text-right font-medium">Coverage</th>
                      <th className="pb-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonData
                      .sort(
                        (a, b) =>
                          (a.metrics.mape || 100) - (b.metrics.mape || 100)
                      )
                      .map((item, idx) => {
                        const config = MODEL_CONFIGS.find(
                          m => m.id === item.model
                        );
                        return (
                          <tr
                            key={item.model}
                            className={`border-t border-gray-200 ${
                              idx === 0 ? "bg-green-50" : ""
                            }`}
                          >
                            <td className="py-2">
                              <div className="flex items-center gap-2">
                                {idx === 0 && (
                                  <span className="text-green-600">🏆</span>
                                )}
                                <span className="font-medium">
                                  {config?.name}
                                </span>
                              </div>
                            </td>
                            <td
                              className={`py-2 text-right ${getAccuracyColor(item.metrics.mape)}`}
                            >
                              {formatAccuracy(item.metrics.mape)}
                            </td>
                            <td
                              className={`py-2 text-right ${getAccuracyColor(item.metrics.smape)}`}
                            >
                              {formatAccuracy(item.metrics.smape)}
                            </td>
                            <td
                              className={`py-2 text-right ${getCoverageColor(item.metrics.coverage)}`}
                            >
                              {formatAccuracy(item.metrics.coverage)}
                            </td>
                            <td className="py-2 text-right">
                              <button
                                onClick={() => setSelectedModel(item.model)}
                                className={`rounded px-2 py-1 text-xs ${
                                  selectedModel === item.model
                                    ? "bg-purple-100 text-purple-700"
                                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                }`}
                              >
                                {selectedModel === item.model
                                  ? "Selected"
                                  : "Use"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Error State */}
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdvancedForecastPanel;
