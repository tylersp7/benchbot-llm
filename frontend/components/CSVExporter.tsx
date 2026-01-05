import React from "react";
import type { ClientReportV2 } from "../lib/report-dto";

interface CSVExporterProps {
  report: ClientReportV2 | null;
  className?: string;
}

interface CsvApiResponse {
  success: boolean;
  filename: string;
  contentType: string;
  base64: string;
}

export default function CSVExporter({ report, className }: CSVExporterProps) {
  const [isExporting, setIsExporting] = React.useState(false);

  const downloadZip = async () => {
    if (!report) {
      alert("Cannot export CSV: report data not available yet.");
      return;
    }

    setIsExporting(true);
    try {
      const response = await fetch("/api/generate-report-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report }),
      });

      if (!response.ok) {
        const details = await response.text();
        throw new Error(`Export failed (${response.status}): ${details}`);
      }

      const payload = (await response.json()) as CsvApiResponse;
      if (!payload.success || !payload.base64) {
        throw new Error("CSV export response missing payload.");
      }

      const binary = Uint8Array.from(atob(payload.base64), char =>
        char.charCodeAt(0)
      );
      const blob = new Blob([binary], {
        type: payload.contentType || "application/zip",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = payload.filename || fallbackFilename(report);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("[CSVExporter] CSV export failed:", error);
      alert("Failed to export CSV package. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button
      onClick={downloadZip}
      disabled={isExporting}
      className={`flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white transition-colors hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60 ${className ?? ""}`}
    >
      {isExporting ? "Preparing CSV…" : "Download CSV"}
    </button>
  );
}
function fallbackFilename(report: ClientReportV2): string {
  const name =
    typeof report.client_name === "string" &&
    report.client_name.trim().length > 0
      ? report.client_name
      : "client";
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "client";
  const today = new Date().toISOString().slice(0, 10);
  return `${slug}_${today}_FunnelLIFT_AI_Report.zip`;
}
