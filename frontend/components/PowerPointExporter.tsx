import React from "react";
import type { ClientReportV2 } from "../lib/report-dto";

interface PowerPointExporterProps {
  report: ClientReportV2 | null;
  className?: string;
}

export default function PowerPointExporter({ report, className }: PowerPointExporterProps) {
  const [isExporting, setIsExporting] = React.useState(false);

  const downloadPptx = async () => {
    if (!report) {
      alert("Cannot export PowerPoint: report data not available yet.");
      return;
    }

    setIsExporting(true);
    try {
      const response = await fetch("/api/generate-report-pptx", {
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
      const date = report.period_dates?.current?.split(" to ")[1] ?? new Date().toISOString().split("T")[0];
      link.download = `${slug}_${date}_BenchBot_Presentation.pptx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("[PowerPointExporter] PPTX export failed:", error);
      alert("Failed to export PowerPoint file. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button
      onClick={downloadPptx}
      disabled={isExporting}
      className={`flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60 ${className ?? ""}`}
    >
      {isExporting ? "Preparing PPT..." : "Download PPT"}
    </button>
  );
}
