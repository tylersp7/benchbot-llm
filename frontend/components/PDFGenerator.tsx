/* eslint-disable no-alert */
"use client";

import React, { useEffect, useState } from "react";
import type { ClientReportV2 } from "../lib/report-dto";

interface PDFGeneratorProps {
  report: ClientReportV2;
  onGenerate?: (pdfBlob: Blob) => void;
  className?: string;
}

const FONT_DESCRIPTORS = [
  '400 16px "Noto Sans PDF"',
  '700 16px "Noto Sans PDF"',
];

const WAIT_BEFORE_CAPTURE_MS = 150;

const wait = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms);
  });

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

const ensureFontsReady = async () => {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all(FONT_DESCRIPTORS.map(descriptor => document.fonts.load(descriptor)));
    await document.fonts.ready;
  } catch (error) {
    console.warn("[PDFGenerator] Failed to preload fonts:", error);
  }
};

export default function PDFGenerator({
  report,
  onGenerate,
  className = "",
}: PDFGeneratorProps) {
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const prepare = async () => {
      await ensureFontsReady();
      await wait(WAIT_BEFORE_CAPTURE_MS);
      if (!cancelled) {
        setIsReady(true);
      }
    };

    prepare();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isReady && buttonRef.current) {
      buttonRef.current.focus();
    }
  }, [isReady]);

  const handleDownload = async () => {
    if (isGenerating) return;
    if (typeof window === "undefined") return;

    const target = document.querySelector<HTMLElement>("[data-pdf-root]");
    if (!target) {
      console.error("[PDFGenerator] Unable to find report content root.");
      alert("Report content not found. Please refresh and try again.");
      return;
    }

    try {
      setIsGenerating(true);
      await ensureFontsReady();
      await wait(WAIT_BEFORE_CAPTURE_MS);

      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);

      const canvas = await html2canvas(target, {
        useCORS: true,
        backgroundColor: "#ffffff",
        scale: 2,
        windowWidth: target.scrollWidth,
        windowHeight: target.scrollHeight,
        foreignObjectRendering: true,
        logging: false,
        onclone: clonedDocument => {
          const cloneRoot = clonedDocument.querySelector<HTMLElement>("[data-pdf-root]");
          if (!cloneRoot) return;
          cloneRoot.classList.add("pdf-snapshot");
          cloneRoot
            .querySelectorAll<HTMLElement>("[data-pdf-exclude]")
            .forEach(element => {
              element.style.setProperty("display", "none", "important");
            });
        },
      });

      const imageData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = pageWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let offset = 0;
      while (offset < imgHeight) {
        if (offset > 0) {
          pdf.addPage();
        }
        pdf.addImage(imageData, "PNG", 0, -offset, imgWidth, imgHeight);
        offset += pageHeight;
      }

      const blob = pdf.output("blob");
      if (onGenerate) {
        onGenerate(blob);
      }

      pdf.save(getDownloadFileName(report));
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
