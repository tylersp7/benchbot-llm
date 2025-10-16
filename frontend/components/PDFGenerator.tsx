/* eslint-disable no-alert */
"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ClientReportV2 } from "../lib/report-dto";

interface PDFGeneratorProps {
  report: ClientReportV2;
  onGenerate?: (pdfBlob: Blob) => void;
  className?: string;
}

export const sanitizeFilePart = (value?: string | null): string => {
  if (!value) return "";
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
};

export const getDownloadFileName = (report: ClientReportV2): string => {
  const clientSlug =
    report.client_slug || sanitizeFilePart(report.client_name) || "client";
  const period =
    report.period_dates?.current ||
    report.period_label ||
    new Date().toISOString().split("T")[0];
  const safePeriod = sanitizeFilePart(period) || new Date().toISOString().split("T")[0];
  return `${clientSlug}_${safePeriod}_BenchBot_Report.pdf`;
};

export default function PDFGenerator({
  report,
  onGenerate,
  className = "",
}: PDFGeneratorProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setIsReady(true);
  }, []);

  useEffect(() => {
    if (isReady && buttonRef.current) {
      buttonRef.current.focus();
    }
  }, [isReady]);

  const handleDownload = async () => {
    setLoading(true);
    try {
      console.log("[PDFGenerator] 1. Starting download");
      const { default: jsPDF } = await import("jspdf");
      console.log("[PDFGenerator] 2. Imported jspdf");
      const { buildPdfBuffer } = await import("../pages/api/generate-pdf-report");
      console.log("[PDFGenerator] 3. Imported buildPdfBuffer");

      const buffer = await buildPdfBuffer(report);
      console.log("[PDFGenerator] 4. Built PDF buffer");
      const blob = new Blob([buffer], { type: "application/pdf" });
      console.log("[PDFGenerator] 5. Created blob");

      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      const safeClientName = report.client_name.replace(/[^a-z0-9]/gi, "-").toLowerCase();
      link.download = `benchbot-report-${safeClientName}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
      console.log("[PDFGenerator] 6. Download triggered");

      if (onGenerate) {
        onGenerate(blob);
      }
    } catch (error) {
      console.error("[PDFGenerator] PDF generation failed:", { error });
      alert("PDF generation failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleDownload}
      disabled={!isReady || isGenerating}
      className={`flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      ref={buttonRef}
      data-pdf-exclude
    >
      {isGenerating ? "⏳ Generating..." : "📄 Download PDF"}
    </button>
  );
}
