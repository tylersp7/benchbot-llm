/**
 * PDF Snapshot Integration Tests
 *
 * REASONING:
 * Provides deterministic regression testing for PDF layout.
 * Ensures PDF rendering consistency across code changes.
 *
 * DESIGN DECISIONS:
 * - Uses sample report data for reproducible tests
 * - Byte-level comparison after metadata normalization
 * - Golden snapshots stored in test/__fixtures__/pdf-snapshots/
 * - UPDATE_SNAPSHOTS=true environment variable for regeneration
 *
 * USAGE:
 * ```bash
 * # Run tests
 * npm test -- pdf-snapshot.test.ts
 *
 * # Update snapshots (after verifying changes are correct)
 * UPDATE_SNAPSHOTS=true npm test -- pdf-snapshot.test.ts
 * ```
 */

import { buildSampleReport } from "../../lib/sample-report";
import { generateTestPDF } from "../../test/utils/generateTestPDF";
import {
  expectPdfToMatchSnapshot,
  getPdfPageCount,
} from "../../test/utils/pdfSnapshot";
import type { ClientReportV2 } from "../../lib/report-dto";

describe("PDF Snapshot Regression Tests", () => {
  /**
   * Basic sample report - minimal data
   */
  describe("Sample Report (Seed 12345)", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const report = buildSampleReport(12345);
      pdfBuffer = await generateTestPDF(report);
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "sample-report-12345");
    });

    it("has expected page count", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBeGreaterThan(0);
      expect(pageCount).toBeLessThanOrEqual(10); // Reasonable upper bound
    });
  });

  /**
   * Alternative seed for variation testing
   */
  describe("Sample Report (Seed 67890)", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const report = buildSampleReport(67890);
      pdfBuffer = await generateTestPDF(report);
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "sample-report-67890");
    });

    it("has expected page count", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBeGreaterThan(0);
      expect(pageCount).toBeLessThanOrEqual(10);
    });
  });

  /**
   * Minimal report - edge case testing
   */
  describe("Minimal Report (No KPIs)", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const report: ClientReportV2 = {
        client_name: "Minimal Test Client",
        period_label: "Test Period",
        period_dates: {
          current: "2025-01-15",
          previous: "2025-01-08",
        },
        high_level: [], // No KPIs
        methodology: [], // No methodology
        confidence: {},
      };

      pdfBuffer = await generateTestPDF(report);
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "minimal-report");
    });

    it("generates single-page PDF", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBe(1);
    });
  });

  /**
   * Report with KPIs only
   */
  describe("KPI Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const report: ClientReportV2 = {
        client_name: "KPI Test Client",
        period_label: "Q1 2025",
        period_dates: {
          current: "2025-03-31",
          previous: "2024-12-31",
        },
        high_level: [
          {
            label: "Total Spend",
            current: 50000,
            previous: 45000,
            pct_change: 11.11,
            trend_direction: "up",
            confidence: "high",
            confidence_score: 0.85,
          },
          {
            label: "Conversions",
            current: 250,
            previous: 200,
            pct_change: 25.0,
            trend_direction: "up",
            confidence: "medium",
            confidence_score: 0.78,
          },
        ],
        methodology: [],
        confidence: {},
      };

      pdfBuffer = await generateTestPDF(report);
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "kpi-report");
    });

    it("has expected page count", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBeGreaterThanOrEqual(1);
    });
  });
});
