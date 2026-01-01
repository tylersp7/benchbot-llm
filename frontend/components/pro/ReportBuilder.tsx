/**
 * Custom Report Builder Component
 *
 * Drag-and-drop report building for Pro/Enterprise users.
 *
 * Per FunnelLift_Pro_UI_Spec_FLA.md:
 * - Drag-and-drop sections
 * - Add client logos
 * - Export PDF, Excel, JSON
 */

import React, { useState } from "react";
import { track } from "@/lib/analytics";
import { useTierAccess } from "@/hooks/useTierAccess";
import { UpgradeCTA } from "@/components/UpgradeCTA";

type SectionType =
  | "header"
  | "summary"
  | "chart_performance"
  | "chart_forecast"
  | "metrics_table"
  | "recommendations"
  | "geo_map"
  | "text_block"
  | "footer";

interface ReportSection {
  id: string;
  type: SectionType;
  title: string;
  enabled: boolean;
  config?: Record<string, unknown>;
}

interface ReportConfig {
  title: string;
  subtitle: string;
  logoUrl: string | null;
  accentColor: string;
  sections: ReportSection[];
  dateRange: string;
}

interface ReportBuilderProps {
  /** Organization name for default title */
  orgName?: string;
  /** Callback when report is exported */
  onExport?: (format: "pdf" | "xlsx" | "json", config: ReportConfig) => void;
}

const AVAILABLE_SECTIONS: Array<{ type: SectionType; label: string; description: string }> = [
  { type: "header", label: "Report Header", description: "Title, logo, and date range" },
  { type: "summary", label: "Executive Summary", description: "Key metrics overview" },
  { type: "chart_performance", label: "Performance Chart", description: "Spend, clicks, conversions over time" },
  { type: "chart_forecast", label: "Forecast Chart", description: "Projected metrics with confidence intervals" },
  { type: "metrics_table", label: "Metrics Table", description: "Detailed breakdown by platform/campaign" },
  { type: "recommendations", label: "AI Recommendations", description: "Generated insights and suggestions" },
  { type: "geo_map", label: "Geographic Map", description: "Performance by region" },
  { type: "text_block", label: "Custom Text", description: "Add custom notes or analysis" },
  { type: "footer", label: "Report Footer", description: "Branding and contact info" },
];

const DEFAULT_SECTIONS: ReportSection[] = [
  { id: "sec-1", type: "header", title: "Report Header", enabled: true },
  { id: "sec-2", type: "summary", title: "Executive Summary", enabled: true },
  { id: "sec-3", type: "chart_performance", title: "Performance Chart", enabled: true },
  { id: "sec-4", type: "metrics_table", title: "Metrics Table", enabled: true },
  { id: "sec-5", type: "recommendations", title: "AI Recommendations", enabled: true },
  { id: "sec-6", type: "footer", title: "Report Footer", enabled: true },
];

export function ReportBuilder({ orgName = "Client", onExport }: ReportBuilderProps) {
  const { canExportReports, getUpgradeCTA, loading: tierLoading } = useTierAccess();

  const [config, setConfig] = useState<ReportConfig>({
    title: `${orgName} Performance Report`,
    subtitle: "Weekly Marketing Analytics",
    logoUrl: null,
    accentColor: "#6366f1",
    sections: DEFAULT_SECTIONS,
    dateRange: "Last 7 days",
  });

  const [draggedSection, setDraggedSection] = useState<string | null>(null);
  const [showAddSection, setShowAddSection] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [exportFormat, setExportFormat] = useState<"pdf" | "xlsx" | "json" | null>(null);

  // Tier gate: show upgrade CTA if user cannot access report builder
  if (tierLoading) {
    return (
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
        <div className="animate-pulse flex flex-col items-center py-12">
          <div className="h-10 w-10 bg-gray-200 rounded-full mb-4" />
          <div className="h-4 w-40 bg-gray-200 rounded mb-2" />
          <div className="h-3 w-32 bg-gray-200 rounded" />
        </div>
      </div>
    );
  }

  if (!canExportReports) {
    const cta = getUpgradeCTA("reports");
    return (
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
        <div className="text-center py-12">
          <span className="text-5xl mb-4 block">📝</span>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Report Builder</h2>
          <p className="text-gray-500 mb-6 max-w-md mx-auto">
            Create custom, branded reports with drag-and-drop sections, client logos,
            and export to PDF, Excel, or JSON.
          </p>
          {cta && (
            <UpgradeCTA
              feature="reports"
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

  const handleDragStart = (sectionId: string) => {
    setDraggedSection(sectionId);
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedSection || draggedSection === targetId) return;

    const sections = [...config.sections];
    const draggedIdx = sections.findIndex((s) => s.id === draggedSection);
    const targetIdx = sections.findIndex((s) => s.id === targetId);

    if (draggedIdx !== -1 && targetIdx !== -1) {
      const [removed] = sections.splice(draggedIdx, 1);
      sections.splice(targetIdx, 0, removed);
      setConfig((prev) => ({ ...prev, sections }));
    }
  };

  const handleDragEnd = () => {
    setDraggedSection(null);
    track("report_builder_sections_reordered");
  };

  const handleToggleSection = (sectionId: string) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, enabled: !s.enabled } : s
      ),
    }));
  };

  const handleRemoveSection = (sectionId: string) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== sectionId),
    }));
    track("report_builder_section_removed", { sectionId });
  };

  const handleAddSection = (type: SectionType) => {
    const sectionInfo = AVAILABLE_SECTIONS.find((s) => s.type === type);
    if (!sectionInfo) return;

    const newSection: ReportSection = {
      id: `sec-${Date.now()}`,
      type,
      title: sectionInfo.label,
      enabled: true,
    };

    setConfig((prev) => ({
      ...prev,
      sections: [...prev.sections, newSection],
    }));
    setShowAddSection(false);
    track("report_builder_section_added", { type });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setConfig((prev) => ({ ...prev, logoUrl: reader.result as string }));
      track("report_builder_logo_uploaded");
    };
    reader.readAsDataURL(file);
  };

  const handleExport = (format: "pdf" | "xlsx" | "json") => {
    onExport?.(format, config);
    track("report_builder_exported", { format });
    setExportFormat(null);
  };

  const getSectionIcon = (type: SectionType) => {
    const icons: Record<SectionType, string> = {
      header: "M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5z",
      summary: "M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z",
      chart_performance: "M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z",
      chart_forecast: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6",
      metrics_table: "M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z",
      recommendations: "M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z",
      geo_map: "M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7",
      text_block: "M4 6h16M4 10h16M4 14h10",
      footer: "M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12",
    };

    return (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icons[type]} />
      </svg>
    );
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Report Builder</h2>
            <p className="text-emerald-100 text-sm">Customize your marketing report</p>
          </div>
          <div className="flex space-x-2">
            <button
              onClick={() => setPreviewMode(!previewMode)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                previewMode
                  ? "bg-white text-emerald-600"
                  : "bg-white/20 hover:bg-white/30 text-white"
              }`}
            >
              {previewMode ? "Edit" : "Preview"}
            </button>
            <button
              onClick={() => setExportFormat("pdf")}
              className="px-3 py-1.5 bg-white text-emerald-600 text-sm font-medium rounded-lg hover:bg-emerald-50 transition-colors"
            >
              Export
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-0">
        {/* Configuration Panel */}
        <div className="lg:col-span-1 border-r border-gray-200 p-4 bg-gray-50">
          {/* Report Settings */}
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Report Settings</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-500">Title</label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500">Subtitle</label>
                <input
                  type="text"
                  value={config.subtitle}
                  onChange={(e) => setConfig((prev) => ({ ...prev, subtitle: e.target.value }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500">Date Range</label>
                <select
                  value={config.dateRange}
                  onChange={(e) => setConfig((prev) => ({ ...prev, dateRange: e.target.value }))}
                  className="mt-1 w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                >
                  <option>Last 7 days</option>
                  <option>Last 14 days</option>
                  <option>Last 30 days</option>
                  <option>Last 90 days</option>
                  <option>This Month</option>
                  <option>Last Month</option>
                  <option>This Quarter</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500">Accent Color</label>
                <div className="mt-1 flex items-center space-x-2">
                  <input
                    type="color"
                    value={config.accentColor}
                    onChange={(e) => setConfig((prev) => ({ ...prev, accentColor: e.target.value }))}
                    className="w-10 h-10 rounded cursor-pointer"
                  />
                  <span className="text-sm text-gray-600">{config.accentColor}</span>
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-500">Client Logo</label>
                <div className="mt-1">
                  {config.logoUrl ? (
                    <div className="flex items-center space-x-2">
                      <img
                        src={config.logoUrl}
                        alt="Logo"
                        className="w-12 h-12 object-contain rounded border border-gray-200"
                      />
                      <button
                        onClick={() => setConfig((prev) => ({ ...prev, logoUrl: null }))}
                        className="text-xs text-red-600 hover:text-red-700"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer">
                      <div className="px-3 py-2 border-2 border-dashed border-gray-300 rounded-lg text-center hover:border-emerald-500 transition-colors">
                        <span className="text-sm text-gray-500">Upload logo</span>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Sections */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-700">Report Sections</h3>
              <button
                onClick={() => setShowAddSection(true)}
                className="text-emerald-600 hover:text-emerald-700"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-3">Drag to reorder sections</p>
            <div className="space-y-2">
              {config.sections.map((section) => (
                <div
                  key={section.id}
                  draggable
                  onDragStart={() => handleDragStart(section.id)}
                  onDragOver={(e) => handleDragOver(e, section.id)}
                  onDragEnd={handleDragEnd}
                  className={`flex items-center p-3 bg-white rounded-lg border transition-all cursor-move ${
                    draggedSection === section.id
                      ? "border-emerald-500 shadow-md"
                      : "border-gray-200 hover:border-gray-300"
                  } ${!section.enabled ? "opacity-50" : ""}`}
                >
                  <div className="text-gray-400 mr-2">
                    {getSectionIcon(section.type)}
                  </div>
                  <span className="flex-1 text-sm font-medium text-gray-700 truncate">
                    {section.title}
                  </span>
                  <button
                    onClick={() => handleToggleSection(section.id)}
                    className={`mr-2 ${section.enabled ? "text-emerald-600" : "text-gray-400"}`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d={section.enabled ? "M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" : "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"}
                      />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleRemoveSection(section.id)}
                    className="text-gray-400 hover:text-red-600"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Preview Panel */}
        <div className="lg:col-span-2 p-6 bg-gray-100 min-h-[600px]">
          <div
            className="bg-white rounded-lg shadow-lg mx-auto max-w-2xl overflow-hidden"
            style={{ borderTop: `4px solid ${config.accentColor}` }}
          >
            {/* Preview Header */}
            {config.sections.find((s) => s.type === "header" && s.enabled) && (
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-start justify-between">
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900">{config.title}</h1>
                    <p className="text-gray-500 mt-1">{config.subtitle}</p>
                    <p className="text-sm text-gray-400 mt-2">{config.dateRange}</p>
                  </div>
                  {config.logoUrl && (
                    <img
                      src={config.logoUrl}
                      alt="Logo"
                      className="w-16 h-16 object-contain"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Preview Sections */}
            <div className="p-6 space-y-6">
              {config.sections
                .filter((s) => s.enabled && s.type !== "header" && s.type !== "footer")
                .map((section) => (
                  <div key={section.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center text-gray-400 mb-3">
                      {getSectionIcon(section.type)}
                      <span className="ml-2 text-sm font-medium">{section.title}</span>
                    </div>
                    <div className="bg-gray-50 rounded-lg h-32 flex items-center justify-center">
                      <span className="text-gray-400 text-sm">
                        {section.type === "chart_performance" && "Performance Chart Preview"}
                        {section.type === "chart_forecast" && "Forecast Chart Preview"}
                        {section.type === "metrics_table" && "Metrics Table Preview"}
                        {section.type === "recommendations" && "AI Recommendations Preview"}
                        {section.type === "geo_map" && "Geographic Map Preview"}
                        {section.type === "text_block" && "Custom Text Block"}
                        {section.type === "summary" && "Executive Summary Preview"}
                      </span>
                    </div>
                  </div>
                ))}
            </div>

            {/* Preview Footer */}
            {config.sections.find((s) => s.type === "footer" && s.enabled) && (
              <div className="p-4 bg-gray-50 border-t border-gray-200">
                <p className="text-xs text-gray-500 text-center">
                  Generated by FunnelLIFT PRO | Confidential
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Section Modal */}
      {showAddSection && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-lg w-full mx-4 max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Add Section</h3>
            <div className="grid grid-cols-2 gap-3">
              {AVAILABLE_SECTIONS.map((section) => (
                <button
                  key={section.type}
                  onClick={() => handleAddSection(section.type)}
                  className="p-4 text-left border border-gray-200 rounded-lg hover:border-emerald-500 hover:bg-emerald-50 transition-colors"
                >
                  <div className="flex items-center text-emerald-600 mb-2">
                    {getSectionIcon(section.type)}
                    <span className="ml-2 font-medium text-gray-900">{section.label}</span>
                  </div>
                  <p className="text-xs text-gray-500">{section.description}</p>
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowAddSection(false)}
              className="mt-4 w-full px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {exportFormat && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Export Report</h3>
            <p className="text-sm text-gray-600 mb-4">Choose export format:</p>
            <div className="space-y-2">
              <button
                onClick={() => handleExport("pdf")}
                className="w-full px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-lg transition-colors text-left flex items-center"
              >
                <svg className="w-6 h-6 text-red-500 mr-3" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
                </svg>
                <div>
                  <span className="font-medium">PDF</span>
                  <span className="text-xs text-gray-500 block">Print-ready document</span>
                </div>
              </button>
              <button
                onClick={() => handleExport("xlsx")}
                className="w-full px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-lg transition-colors text-left flex items-center"
              >
                <svg className="w-6 h-6 text-green-600 mr-3" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
                </svg>
                <div>
                  <span className="font-medium">Excel</span>
                  <span className="text-xs text-gray-500 block">Spreadsheet with data</span>
                </div>
              </button>
              <button
                onClick={() => handleExport("json")}
                className="w-full px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-lg transition-colors text-left flex items-center"
              >
                <svg className="w-6 h-6 text-yellow-500 mr-3" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
                </svg>
                <div>
                  <span className="font-medium">JSON</span>
                  <span className="text-xs text-gray-500 block">Raw data export</span>
                </div>
              </button>
            </div>
            <button
              onClick={() => setExportFormat(null)}
              className="mt-4 w-full px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ReportBuilder;
