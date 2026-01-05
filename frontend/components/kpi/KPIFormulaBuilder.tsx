import React, { useState, useEffect, useCallback } from "react";

interface KPITemplate {
  name: string;
  displayName: string;
  description: string;
  formula: string;
  formatType: string;
  decimalPlaces: number;
  prefix?: string;
  suffix?: string;
  category: string;
}

interface CustomKPI {
  id: string;
  name: string;
  displayName: string;
  description?: string;
  formula: string;
  formatType: string;
  decimalPlaces: number;
  prefix?: string;
  suffix?: string;
  aggregationMethod: string;
  isValid: boolean;
  validationError?: string;
  isActive: boolean;
  category?: string;
  tags: string[];
}

interface ValidationResult {
  isValid: boolean;
  error?: string;
  variables: string[];
  testResult?: number | null;
  testError?: string;
}

const AVAILABLE_METRICS = [
  { name: "revenue", displayName: "Revenue", category: "financial" },
  { name: "cost", displayName: "Cost/Spend", category: "financial" },
  { name: "clicks", displayName: "Clicks", category: "engagement" },
  { name: "impressions", displayName: "Impressions", category: "engagement" },
  { name: "conversions", displayName: "Conversions", category: "performance" },
  { name: "orders", displayName: "Orders", category: "ecommerce" },
  { name: "sessions", displayName: "Sessions", category: "analytics" },
  { name: "users", displayName: "Users", category: "analytics" },
  { name: "leads", displayName: "Leads", category: "crm" },
  { name: "pipeline", displayName: "Pipeline Value", category: "crm" },
];

export function KPIFormulaBuilder() {
  const [kpis, setKpis] = useState<CustomKPI[]>([]);
  const [templates, setTemplates] = useState<KPITemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingKpi, setEditingKpi] = useState<CustomKPI | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    displayName: "",
    description: "",
    formula: "",
    formatType: "number" as const,
    decimalPlaces: 2,
    prefix: "",
    suffix: "",
    aggregationMethod: "sum",
    category: "",
    tags: [] as string[],
  });

  // Validation state
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [testValues, setTestValues] = useState<Record<string, number>>({});
  const [validating, setValidating] = useState(false);

  // Fetch KPIs and templates
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [kpisRes, templatesRes] = await Promise.all([
          fetch("/api/kpis?activeOnly=false"),
          fetch("/api/kpis/templates"),
        ]);

        const kpisData = await kpisRes.json();
        const templatesData = await templatesRes.json();

        if (kpisData.ok) setKpis(kpisData.kpis);
        if (templatesData.ok) setTemplates(templatesData.templates);
      } catch (error) {
        console.error("Failed to fetch KPIs:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Validate formula
  const validateFormula = useCallback(async () => {
    if (!formData.formula.trim()) {
      setValidation(null);
      return;
    }

    setValidating(true);
    try {
      const res = await fetch("/api/kpis/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          formula: formData.formula,
          testValues:
            Object.keys(testValues).length > 0 ? testValues : undefined,
        }),
      });

      const data = await res.json();
      setValidation(data);

      // Initialize test values for detected variables
      if (data.variables && data.variables.length > 0) {
        const newTestValues: Record<string, number> = {};
        for (const v of data.variables) {
          newTestValues[v] = testValues[v] ?? 100;
        }
        setTestValues(newTestValues);
      }
    } catch (error) {
      console.error("Validation failed:", error);
    } finally {
      setValidating(false);
    }
  }, [formData.formula, testValues]);

  // Debounce formula validation
  useEffect(() => {
    const timer = setTimeout(validateFormula, 500);
    return () => clearTimeout(timer);
  }, [formData.formula]);

  // Apply template to form
  const applyTemplate = (template: KPITemplate) => {
    setFormData({
      name: template.name,
      displayName: template.displayName,
      description: template.description,
      formula: template.formula,
      formatType: template.formatType as typeof formData.formatType,
      decimalPlaces: template.decimalPlaces,
      prefix: template.prefix || "",
      suffix: template.suffix || "",
      aggregationMethod: "sum",
      category: template.category,
      tags: [],
    });
    setShowForm(true);
  };

  // Insert metric into formula
  const insertMetric = (metricName: string) => {
    setFormData(prev => ({
      ...prev,
      formula: prev.formula + (prev.formula ? " " : "") + metricName,
    }));
  };

  // Handle save
  const handleSave = async () => {
    if (!formData.name || !formData.displayName || !formData.formula) {
      return;
    }

    setSaving(true);
    try {
      const url = editingKpi ? `/api/kpis/${editingKpi.id}` : "/api/kpis";
      const method = editingKpi ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (data.ok) {
        // Refresh list
        const kpisRes = await fetch("/api/kpis?activeOnly=false");
        const kpisData = await kpisRes.json();
        if (kpisData.ok) setKpis(kpisData.kpis);

        // Reset form
        setShowForm(false);
        setEditingKpi(null);
        setFormData({
          name: "",
          displayName: "",
          description: "",
          formula: "",
          formatType: "number",
          decimalPlaces: 2,
          prefix: "",
          suffix: "",
          aggregationMethod: "sum",
          category: "",
          tags: [],
        });
        setValidation(null);
        setTestValues({});
      }
    } catch (error) {
      console.error("Save failed:", error);
    } finally {
      setSaving(false);
    }
  };

  // Handle delete
  const handleDelete = async (kpiId: string) => {
    if (!confirm("Are you sure you want to delete this KPI?")) return;

    try {
      await fetch(`/api/kpis/${kpiId}`, { method: "DELETE" });
      setKpis(prev => prev.filter(k => k.id !== kpiId));
    } catch (error) {
      console.error("Delete failed:", error);
    }
  };

  // Handle edit
  const handleEdit = (kpi: CustomKPI) => {
    setEditingKpi(kpi);
    setFormData({
      name: kpi.name,
      displayName: kpi.displayName,
      description: kpi.description || "",
      formula: kpi.formula,
      formatType: kpi.formatType as typeof formData.formatType,
      decimalPlaces: kpi.decimalPlaces,
      prefix: kpi.prefix || "",
      suffix: kpi.suffix || "",
      aggregationMethod: kpi.aggregationMethod,
      category: kpi.category || "",
      tags: kpi.tags,
    });
    setShowForm(true);
  };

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
            Custom KPI Definitions
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Create and manage custom KPIs with formulas
          </p>
        </div>
        <button
          onClick={() => {
            setShowForm(true);
            setEditingKpi(null);
          }}
          className="rounded-lg bg-blue-500 px-4 py-2 text-white hover:bg-blue-600"
        >
          Create KPI
        </button>
      </div>

      {/* Templates */}
      {!showForm && (
        <div className="rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
          <h3 className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-300">
            Quick Start Templates
          </h3>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6">
            {templates.map(template => (
              <button
                key={template.name}
                onClick={() => applyTemplate(template)}
                className="rounded-lg border border-gray-200 bg-white p-3 text-left transition-colors hover:border-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:hover:border-blue-400"
              >
                <div className="text-sm font-medium text-gray-900 dark:text-white">
                  {template.displayName}
                </div>
                <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {template.description}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Form */}
      {showForm && (
        <div className="space-y-6 rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">
              {editingKpi ? "Edit KPI" : "Create New KPI"}
            </h3>
            <button
              onClick={() => {
                setShowForm(false);
                setEditingKpi(null);
              }}
              className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Internal Name
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    name: e.target.value.toLowerCase().replace(/\s+/g, "_"),
                  }))
                }
                placeholder="e.g., custom_roas"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Display Name
              </label>
              <input
                type="text"
                value={formData.displayName}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    displayName: e.target.value,
                  }))
                }
                placeholder="e.g., Custom ROAS"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Description
            </label>
            <input
              type="text"
              value={formData.description}
              onChange={e =>
                setFormData(prev => ({ ...prev, description: e.target.value }))
              }
              placeholder="Brief description of what this KPI measures"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
            />
          </div>

          {/* Formula Builder */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Formula
            </label>
            <div className="space-y-2">
              <textarea
                value={formData.formula}
                onChange={e =>
                  setFormData(prev => ({ ...prev, formula: e.target.value }))
                }
                placeholder="e.g., revenue / cost or (revenue - cost) / revenue * 100"
                rows={2}
                className={`w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-gray-900 dark:bg-gray-800 dark:text-white ${
                  validation?.isValid === false
                    ? "border-red-500"
                    : validation?.isValid
                      ? "border-green-500"
                      : "border-gray-300 dark:border-gray-600"
                }`}
              />

              {/* Available Metrics */}
              <div className="flex flex-wrap gap-1">
                {AVAILABLE_METRICS.map(metric => (
                  <button
                    key={metric.name}
                    onClick={() => insertMetric(metric.name)}
                    className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                  >
                    {metric.displayName}
                  </button>
                ))}
                <span className="px-2 py-1 text-xs text-gray-400">+</span>
                <span className="px-2 py-1 text-xs text-gray-400">-</span>
                <span className="px-2 py-1 text-xs text-gray-400">*</span>
                <span className="px-2 py-1 text-xs text-gray-400">/</span>
                <span className="px-2 py-1 text-xs text-gray-400">(</span>
                <span className="px-2 py-1 text-xs text-gray-400">)</span>
              </div>

              {/* Validation Status */}
              {validation && (
                <div
                  className={`rounded-lg p-3 text-sm ${
                    validation.isValid
                      ? "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400"
                      : "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400"
                  }`}
                >
                  {validation.isValid ? (
                    <>
                      <span className="font-medium">Valid formula</span>
                      {validation.variables.length > 0 && (
                        <span className="ml-2">
                          Variables: {validation.variables.join(", ")}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="font-medium">Invalid: </span>
                      {validation.error}
                    </>
                  )}
                </div>
              )}

              {/* Test Calculator */}
              {validation?.isValid && validation.variables.length > 0 && (
                <div className="space-y-2 rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
                  <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Test Calculator
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {validation.variables.map(variable => (
                      <div key={variable} className="flex items-center gap-1">
                        <label className="text-xs text-gray-500">
                          {variable}:
                        </label>
                        <input
                          type="number"
                          value={testValues[variable] ?? 100}
                          onChange={e =>
                            setTestValues(prev => ({
                              ...prev,
                              [variable]: parseFloat(e.target.value) || 0,
                            }))
                          }
                          className="w-20 rounded border border-gray-300 bg-white px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-700"
                        />
                      </div>
                    ))}
                    <button
                      onClick={validateFormula}
                      disabled={validating}
                      className="rounded bg-blue-500 px-3 py-1 text-sm text-white hover:bg-blue-600 disabled:opacity-50"
                    >
                      Calculate
                    </button>
                    {validation.testResult !== undefined && (
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        ={" "}
                        {validation.testResult?.toFixed(
                          formData.decimalPlaces
                        ) ?? "N/A"}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Format Settings */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Format
              </label>
              <select
                value={formData.formatType}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    formatType: e.target.value as typeof formData.formatType,
                  }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              >
                <option value="number">Number</option>
                <option value="currency">Currency</option>
                <option value="percentage">Percentage</option>
                <option value="ratio">Ratio</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Decimals
              </label>
              <input
                type="number"
                value={formData.decimalPlaces}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    decimalPlaces: parseInt(e.target.value) || 0,
                  }))
                }
                min={0}
                max={6}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Prefix
              </label>
              <input
                type="text"
                value={formData.prefix}
                onChange={e =>
                  setFormData(prev => ({ ...prev, prefix: e.target.value }))
                }
                placeholder="$"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Suffix
              </label>
              <input
                type="text"
                value={formData.suffix}
                onChange={e =>
                  setFormData(prev => ({ ...prev, suffix: e.target.value }))
                }
                placeholder="% or x"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                Category
              </label>
              <select
                value={formData.category}
                onChange={e =>
                  setFormData(prev => ({ ...prev, category: e.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800"
              >
                <option value="">Select...</option>
                <option value="performance">Performance</option>
                <option value="financial">Financial</option>
                <option value="engagement">Engagement</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>

          {/* Save Button */}
          <div className="flex justify-end gap-3">
            <button
              onClick={() => {
                setShowForm(false);
                setEditingKpi(null);
              }}
              className="rounded-lg px-4 py-2 text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !validation?.isValid}
              className="rounded-lg bg-blue-500 px-6 py-2 text-white hover:bg-blue-600 disabled:opacity-50"
            >
              {saving ? "Saving..." : editingKpi ? "Update KPI" : "Create KPI"}
            </button>
          </div>
        </div>
      )}

      {/* KPI List */}
      {!showForm && (
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white">
            Your Custom KPIs ({kpis.length})
          </h3>

          {kpis.length === 0 ? (
            <div className="py-12 text-center text-gray-500 dark:text-gray-400">
              No custom KPIs yet. Create one or use a template above.
            </div>
          ) : (
            <div className="grid gap-4">
              {kpis.map(kpi => (
                <div
                  key={kpi.id}
                  className={`rounded-lg border p-4 ${
                    kpi.isValid
                      ? "border-gray-200 dark:border-gray-700"
                      : "border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-900/10"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-gray-900 dark:text-white">
                          {kpi.displayName}
                        </h4>
                        {!kpi.isActive && (
                          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs dark:bg-gray-700">
                            Inactive
                          </span>
                        )}
                        {!kpi.isValid && (
                          <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-900 dark:text-red-400">
                            Invalid
                          </span>
                        )}
                        {kpi.category && (
                          <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-900 dark:text-blue-400">
                            {kpi.category}
                          </span>
                        )}
                      </div>
                      <code className="mt-1 block text-sm text-gray-600 dark:text-gray-400">
                        {kpi.formula}
                      </code>
                      {kpi.description && (
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          {kpi.description}
                        </p>
                      )}
                      {!kpi.isValid && kpi.validationError && (
                        <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                          Error: {kpi.validationError}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(kpi)}
                        className="rounded px-3 py-1 text-sm text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(kpi.id)}
                        className="rounded px-3 py-1 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
