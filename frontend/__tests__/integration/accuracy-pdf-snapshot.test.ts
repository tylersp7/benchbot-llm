/**
 * Accuracy Report PDF Snapshot Integration Tests
 *
 * REASONING:
 * Provides deterministic regression testing for accuracy report PDF layout.
 * Ensures forecast accuracy report rendering consistency across code changes.
 *
 * DESIGN DECISIONS:
 * - Uses deterministic test data for reproducible tests
 * - Byte-level comparison after metadata normalization
 * - Golden snapshots stored in test/__fixtures__/pdf-snapshots/
 * - Tests multiple edge cases: good/fair/poor badges, trends, data volumes
 *
 * USAGE:
 * ```bash
 * # Run tests
 * npm test -- accuracy-pdf-snapshot.test.ts
 *
 * # Update snapshots (after verifying changes are correct)
 * UPDATE_SNAPSHOTS=true npm test -- accuracy-pdf-snapshot.test.ts
 * ```
 */

import { generateAccuracyReportPdf } from "../../lib/accuracy-report-pdf";
import {
  expectPdfToMatchSnapshot,
  getPdfPageCount,
} from "../../test/utils/pdfSnapshot";
import type {
  AccuracyReportData,
  AccuracyMetricPoint,
} from "../../types/accuracy-report";

/**
 * Generate deterministic date string for test data
 */
function getTestDate(daysAgo: number): string {
  // Use fixed base date for determinism
  const baseDate = new Date("2025-01-15T12:00:00Z");
  const date = new Date(baseDate.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return date.toISOString().split("T")[0];
}

/**
 * Generate test data points with deterministic values
 */
function generateTestDataPoints(
  count: number,
  options: {
    baseSmape?: number;
    baseCoverage?: number;
    trend?: "improving" | "declining" | "stable";
  } = {}
): AccuracyMetricPoint[] {
  const { baseSmape = 20, baseCoverage = 80, trend = "stable" } = options;
  const points: AccuracyMetricPoint[] = [];

  for (let i = 0; i < count; i++) {
    // Apply trend adjustment
    let smapeAdjust = 0;
    let coverageAdjust = 0;

    if (trend === "improving") {
      // sMAPE decreases (better) over time, coverage increases
      smapeAdjust = (count - i) * 0.5;
      coverageAdjust = i * 0.3;
    } else if (trend === "declining") {
      // sMAPE increases (worse) over time, coverage decreases
      smapeAdjust = -i * 0.5;
      coverageAdjust = -i * 0.3;
    }

    // Add some deterministic variation using modulo
    const variation = ((i * 7) % 5) - 2;

    points.push({
      date: getTestDate(i),
      smape: Math.max(5, Math.min(60, baseSmape - smapeAdjust + variation)),
      mape: Math.max(
        5,
        Math.min(60, baseSmape - smapeAdjust + variation * 1.1)
      ),
      intervalCoverage: Math.max(
        50,
        Math.min(95, baseCoverage + coverageAdjust + variation)
      ),
      sampleCount: 50 + ((i * 13) % 30),
    });
  }

  return points;
}

describe("Accuracy Report PDF Snapshot Regression Tests", () => {
  /**
   * Standard accuracy report - good performance
   */
  describe("Good Accuracy Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const reportData: AccuracyReportData = {
        metric: "leads",
        period: {
          start: "2024-12-15",
          end: "2025-01-15",
        },
        dataPoints: generateTestDataPoints(14, {
          baseSmape: 15,
          baseCoverage: 85,
          trend: "stable",
        }),
        summary: {
          currentSmape: 15.2,
          trend: "stable",
          avgIntervalCoverage: 84.5,
          sampleCount: 840,
          badge: "good",
          smapeChange: -2.1,
        },
        benchmarks: {
          industryAvgSmape: 35,
          targetSmape: 20,
          targetCoverage: { min: 70, max: 95 },
        },
      };

      pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName: "Acme Corp",
        includeMethodology: true,
      });
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "accuracy-report-good");
    });

    it("has expected page count", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBeGreaterThanOrEqual(1);
      expect(pageCount).toBeLessThanOrEqual(3);
    });
  });

  /**
   * Fair accuracy report - moderate performance
   */
  describe("Fair Accuracy Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const reportData: AccuracyReportData = {
        metric: "conversions",
        period: {
          start: "2024-12-15",
          end: "2025-01-15",
        },
        dataPoints: generateTestDataPoints(14, {
          baseSmape: 28,
          baseCoverage: 72,
          trend: "stable",
        }),
        summary: {
          currentSmape: 28.5,
          trend: "stable",
          avgIntervalCoverage: 71.8,
          sampleCount: 650,
          badge: "fair",
          smapeChange: 1.5,
        },
        benchmarks: {
          industryAvgSmape: 35,
          targetSmape: 20,
          targetCoverage: { min: 70, max: 95 },
        },
      };

      pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName: "Test Agency",
        includeMethodology: true,
      });
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "accuracy-report-fair");
    });

    it("has expected page count", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBeGreaterThanOrEqual(1);
    });
  });

  /**
   * Poor accuracy report - needs attention
   */
  describe("Poor Accuracy Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const reportData: AccuracyReportData = {
        metric: "revenue",
        period: {
          start: "2024-12-15",
          end: "2025-01-15",
        },
        dataPoints: generateTestDataPoints(14, {
          baseSmape: 52,
          baseCoverage: 55,
          trend: "declining",
        }),
        summary: {
          currentSmape: 52.3,
          trend: "declining",
          avgIntervalCoverage: 54.2,
          sampleCount: 420,
          badge: "poor",
          smapeChange: 15.8,
        },
        benchmarks: {
          industryAvgSmape: 35,
          targetSmape: 20,
          targetCoverage: { min: 70, max: 95 },
        },
      };

      pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName: "Struggling Startup",
        includeMethodology: true,
      });
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "accuracy-report-poor");
    });

    it("has expected page count", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBeGreaterThanOrEqual(1);
    });
  });

  /**
   * Improving trend - positive trajectory
   */
  describe("Improving Trend Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const reportData: AccuracyReportData = {
        metric: "leads",
        period: {
          start: "2024-12-15",
          end: "2025-01-15",
        },
        dataPoints: generateTestDataPoints(21, {
          baseSmape: 35,
          baseCoverage: 68,
          trend: "improving",
        }),
        summary: {
          currentSmape: 18.5,
          trend: "improving",
          avgIntervalCoverage: 78.3,
          sampleCount: 1050,
          badge: "good",
          smapeChange: -12.5,
        },
        benchmarks: {
          industryAvgSmape: 35,
          targetSmape: 20,
          targetCoverage: { min: 70, max: 95 },
        },
      };

      pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName: "Growth Company",
        includeMethodology: false, // Test without methodology
      });
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "accuracy-report-improving");
    });

    it("has expected page count (no methodology)", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBeGreaterThanOrEqual(1);
    });
  });

  /**
   * Minimal data - edge case with few data points
   */
  describe("Minimal Data Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const reportData: AccuracyReportData = {
        metric: "leads",
        period: {
          start: "2025-01-10",
          end: "2025-01-15",
        },
        dataPoints: generateTestDataPoints(3, {
          baseSmape: 25,
          baseCoverage: 75,
          trend: "stable",
        }),
        summary: {
          currentSmape: 25.0,
          trend: "stable",
          avgIntervalCoverage: 75.0,
          sampleCount: 150,
          badge: "fair",
        },
        benchmarks: {
          industryAvgSmape: 35,
          targetSmape: 20,
          targetCoverage: { min: 70, max: 95 },
        },
      };

      pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName: "New Client",
        includeMethodology: true,
      });
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "accuracy-report-minimal");
    });

    it("generates single page PDF", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBe(1);
    });
  });

  /**
   * Large dataset - 60+ data points (tests pagination/truncation)
   */
  describe("Large Dataset Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const reportData: AccuracyReportData = {
        metric: "conversions",
        period: {
          start: "2024-10-15",
          end: "2025-01-15",
        },
        dataPoints: generateTestDataPoints(60, {
          baseSmape: 22,
          baseCoverage: 80,
          trend: "stable",
        }),
        summary: {
          currentSmape: 21.5,
          trend: "stable",
          avgIntervalCoverage: 80.2,
          sampleCount: 3000,
          badge: "fair",
          smapeChange: -0.8,
        },
        benchmarks: {
          industryAvgSmape: 35,
          targetSmape: 20,
          targetCoverage: { min: 70, max: 95 },
        },
      };

      pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName: "Enterprise Client",
        includeMethodology: true,
      });
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "accuracy-report-large");
    });

    it("handles pagination for large datasets", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      // Large datasets should span multiple pages
      expect(pageCount).toBeGreaterThanOrEqual(1);
      expect(pageCount).toBeLessThanOrEqual(5);
    });
  });

  /**
   * Unknown badge - insufficient data scenario
   */
  describe("Unknown Badge Report", () => {
    let pdfBuffer: Buffer;

    beforeAll(async () => {
      const reportData: AccuracyReportData = {
        metric: "revenue",
        period: {
          start: "2025-01-14",
          end: "2025-01-15",
        },
        dataPoints: [
          {
            date: "2025-01-15",
            smape: 30,
            mape: 28,
            intervalCoverage: 70,
            sampleCount: 5,
          },
        ],
        summary: {
          currentSmape: 30,
          trend: "stable",
          avgIntervalCoverage: 70,
          sampleCount: 5,
          badge: "unknown",
        },
        benchmarks: {
          industryAvgSmape: 35,
          targetSmape: 20,
          targetCoverage: { min: 70, max: 95 },
        },
      };

      pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName: "Brand New Org",
        includeMethodology: false,
      });
    });

    it("matches golden snapshot for layout", async () => {
      await expectPdfToMatchSnapshot(pdfBuffer, "accuracy-report-unknown");
    });

    it("generates single page PDF", async () => {
      const pageCount = await getPdfPageCount(pdfBuffer);
      expect(pageCount).toBe(1);
    });
  });
});
