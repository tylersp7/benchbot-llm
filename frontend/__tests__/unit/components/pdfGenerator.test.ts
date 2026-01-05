import {
  getDownloadFileName,
  sanitizeFilePart,
} from "../../../components/PDFGenerator";
import type { ClientReportV2 } from "../../../lib/report-dto";

describe("PDFGenerator helpers", () => {
  describe("sanitizeFilePart", () => {
    it("lowercases and trims non-alphanumeric characters", () => {
      expect(sanitizeFilePart("Acme Testing, Inc.")).toBe("acme-testing-inc");
    });

    it("collapses repeated separators and trims edges", () => {
      expect(sanitizeFilePart("  ---Launch!!! Plan---  ")).toBe("launch-plan");
    });

    it("limits the slug length to 60 characters", () => {
      const long = "A".repeat(120);
      expect(sanitizeFilePart(long).length).toBeLessThanOrEqual(60);
    });

    it("returns empty string when value is missing", () => {
      expect(sanitizeFilePart(undefined)).toBe("");
      expect(sanitizeFilePart(null)).toBe("");
    });
  });

  describe("getDownloadFileName", () => {
    const baseReport: ClientReportV2 = {
      client_name: "FunnelLIFT AI Test Client",
      period_label: "Weekly Overview",
      period_dates: {
        current: "2025-01-15",
        previous: "2025-01-08",
      },
      high_level: [],
      methodology: [],
      confidence: {},
    };

    it("builds filename using client slug and current period date", () => {
      expect(getDownloadFileName(baseReport)).toBe(
        "funnellift-ai-test-client_2025-01-15_FunnelLIFT_AI_Report.pdf"
      );
    });

    it("falls back to period label when current date missing", () => {
      const report = {
        ...baseReport,
        period_dates: {
          current: "",
          previous: "",
        },
      };
      expect(getDownloadFileName(report)).toBe(
        "funnellift-ai-test-client_weekly-overview_FunnelLIFT_AI_Report.pdf"
      );
    });

    it("falls back to generated slug when client slug provided", () => {
      const report = {
        ...baseReport,
        client_slug: "custom-client-slug",
      };
      expect(getDownloadFileName(report)).toBe(
        "custom-client-slug_2025-01-15_FunnelLIFT_AI_Report.pdf"
      );
    });
  });
});
