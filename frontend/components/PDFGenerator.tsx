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
    if (isGenerating) return;
    if (typeof window === "undefined") return;

    try {
      setIsGenerating(true);
      const response = await fetch("/api/generate-pdf-report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ report }),
      });

      if (!response.ok) {
        throw new Error(`PDF generation failed (${response.status})`);
      }

      const payload = await response.json();
      if (!payload?.pdf) {
        throw new Error("PDF payload missing");
      }

      const binary = atob(payload.pdf);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }

      const blob = new Blob([bytes], { type: "application/pdf" });
      if (onGenerate) {
        onGenerate(blob);
      }

      const downloadName =
        typeof payload.filename === "string" && payload.filename.length > 0
          ? payload.filename
          : getDownloadFileName(report);

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = downloadName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("[PDFGenerator] PDF generation failed:", error);
      alert("Failed to generate PDF. Please try again.");
    } finally {
      setIsGenerating(false);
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
