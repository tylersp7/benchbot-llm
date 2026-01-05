import React from "react";
import type { ClientReportV2 } from "../lib/report-dto";

interface ExcelExporterProps {
  report: ClientReportV2 | null;
  className?: string;
}

export default function ExcelExporter({
  report,
  className,
}: ExcelExporterProps) {
  const [isExporting, setIsExporting] = React.useState(false);

  const downloadExcel = async () => {
    if (!report) {
      alert("Cannot export Excel: report data not available yet.");
      return;
    }

    setIsExporting(true);
    try {
      const response = await fetch("/api/generate-report-xlsx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report }),
      });

      if (!response.ok) {
        const details = await response.text();
        throw new Error(`Export failed (${response.status}): ${details}`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const slug =
        report.client_slug ||
        report.client_name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") ||
        "benchbot";
      const date =
        report.period_dates?.current?.split(" to ")[1] ??
        new Date().toISOString().split("T")[0];
      link.download = `${slug}_${date}_FunnelLIFT_AI_Report.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("[ExcelExporter] XLSX export failed:", error);
      alert("Failed to export Excel file. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button
      onClick={downloadExcel}
      disabled={isExporting}
      className={`flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 ${className ?? ""}`}
    >
      {isExporting ? "Preparing Excel…" : "Download Excel"}
    </button>
  );
}
