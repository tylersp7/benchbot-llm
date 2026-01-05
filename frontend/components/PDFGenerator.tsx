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
  const safePeriod =
    sanitizeFilePart(period) || new Date().toISOString().split("T")[0];
  return `${clientSlug}_${safePeriod}_FunnelLIFT_AI_Report.pdf`;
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
    setIsGenerating(true);
    try {
      // Call server-side PDF generation API
      const response = await fetch("/api/generate-pdf-report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ report }),
      });

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const { pdf, filename } = await response.json();

      // Convert base64 to blob
      const binaryString = atob(pdf);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "application/pdf" });

      // Download the PDF
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename || getDownloadFileName(report);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);

      onGenerate?.(blob);
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        // eslint-disable-next-line no-console
        console.error("PDF generation error:", error);
      }
      alert(
        `PDF generation failed: ${error instanceof Error ? error.message : "Please try again."}`
      );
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
