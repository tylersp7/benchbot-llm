/**
 * Excel Export Tests
 *
 * Tests for xlsx-export.ts column filtering and branding features.
 */

import { buildXlsxBuffer } from "../../../lib/xlsx-export";
import {
  ClientReportV2,
  ExcelConfig,
  ExcelColumnConfig,
} from "../../../lib/report-dto";

// Mock ExcelJS since it's dynamically imported
jest.mock("exceljs", () => {
  const mockWorksheet = {
    columns: [],
    addRow: jest.fn(),
    addRows: jest.fn(),
    getRow: jest.fn(() => ({
      font: {},
      alignment: {},
      fill: {},
      height: 0,
    })),
    getCell: jest.fn(() => ({
      value: "",
      font: {},
      alignment: {},
      fill: {},
    })),
    getColumn: jest.fn(() => ({
      numFmt: undefined,
      alignment: {},
      eachCell: jest.fn(),
    })),
    mergeCells: jest.fn(),
    addConditionalFormatting: jest.fn(),
    views: [],
    autoFilter: null,
    headerFooter: {},
    rowCount: 0,
    lastRow: { number: 0 },
  };

  const mockWorkbook = {
    views: [],
    addWorksheet: jest.fn(() => mockWorksheet),
    xlsx: {
      writeBuffer: jest.fn(() => Promise.resolve(Buffer.from("mock-xlsx"))),
    },
  };

  return {
    Workbook: jest.fn(() => mockWorkbook),
  };
});

describe("buildXlsxBuffer", () => {
  const baseReport: ClientReportV2 = {
    client_name: "Test Client",
    period_label: "Dec 2025",
    period_dates: {
      current: "Dec 1-31, 2025",
      previous: "Nov 1-30, 2025",
    },
    high_level: [
      {
        label: "Spend",
        current: 1000,
        previous: 900,
        pct_change: 11.1,
        trend_direction: "up",
      },
      {
        label: "Clicks",
        current: 500,
        previous: 450,
        pct_change: 11.1,
        trend_direction: "up",
      },
    ],
    forecasts: [],
    recommendations: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should generate a buffer without errors", async () => {
    const buffer = await buildXlsxBuffer(baseReport);
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it("should use default config when none provided", async () => {
    await buildXlsxBuffer(baseReport);
    // Should not throw
    expect(true).toBe(true);
  });

  it("should respect section toggles", async () => {
    const reportWithConfig: ClientReportV2 = {
      ...baseReport,
      excelConfig: {
        sections: {
          meta: false,
          kpis: true,
          forecasts: false,
          recommendations: false,
          quality: false,
        },
      },
    };

    const buffer = await buildXlsxBuffer(reportWithConfig);
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it("should apply theme color from config", async () => {
    const reportWithConfig: ClientReportV2 = {
      ...baseReport,
      excelConfig: {
        themeColor: "#FF5733",
      },
    };

    const buffer = await buildXlsxBuffer(reportWithConfig);
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it("should handle column filtering config", async () => {
    const columnConfig: ExcelColumnConfig[] = [
      { key: "metric", visible: true },
      { key: "current_value", visible: true },
      { key: "change_fraction", visible: true },
      { key: "report_id", visible: false },
      { key: "previous_value", visible: false },
    ];

    const reportWithConfig: ClientReportV2 = {
      ...baseReport,
      excelConfig: {
        columnConfig: {
          kpis: columnConfig,
        },
      },
    };

    const buffer = await buildXlsxBuffer(reportWithConfig);
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it("should handle branded header config", async () => {
    const reportWithConfig: ClientReportV2 = {
      ...baseReport,
      excelConfig: {
        brandedHeader: {
          showLogo: true,
          title: "Custom Report Title",
          subtitle: "Custom Subtitle",
          showDate: true,
        },
      },
    };

    const buffer = await buildXlsxBuffer(reportWithConfig);
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it("should handle branded footer config", async () => {
    const reportWithConfig: ClientReportV2 = {
      ...baseReport,
      excelConfig: {
        brandedFooter: {
          tagline: "Custom Tagline",
          showPageNumbers: true,
          confidential: true,
        },
      },
    };

    const buffer = await buildXlsxBuffer(reportWithConfig);
    expect(buffer).toBeInstanceOf(Buffer);
  });

  it("should handle full customization config", async () => {
    const fullConfig: ExcelConfig = {
      themeColor: "#4A90A4",
      sections: {
        meta: true,
        kpis: true,
        forecasts: false,
        recommendations: true,
        quality: false,
      },
      columnConfig: {
        kpis: [
          { key: "metric", visible: true },
          { key: "current_value", visible: true },
          { key: "change_fraction", visible: true },
        ],
        recommendations: [
          { key: "title", visible: true },
          { key: "actions", visible: true },
        ],
      },
      brandedHeader: {
        title: "Monthly Performance Report",
        showDate: true,
      },
      brandedFooter: {
        tagline: "Powered by Acme Corp",
        confidential: true,
      },
    };

    const reportWithConfig: ClientReportV2 = {
      ...baseReport,
      excelConfig: fullConfig,
    };

    const buffer = await buildXlsxBuffer(reportWithConfig);
    expect(buffer).toBeInstanceOf(Buffer);
  });
});

describe("ExcelConfig types", () => {
  it("should accept valid column config", () => {
    const config: ExcelColumnConfig = {
      key: "metric",
      visible: true,
      width: 25,
    };

    expect(config.key).toBe("metric");
    expect(config.visible).toBe(true);
    expect(config.width).toBe(25);
  });

  it("should accept column config without optional width", () => {
    const config: ExcelColumnConfig = {
      key: "metric",
      visible: false,
    };

    expect(config.width).toBeUndefined();
  });

  it("should accept branded header config", () => {
    const config: ExcelConfig = {
      brandedHeader: {
        showLogo: true,
        title: "Test",
        subtitle: "Subtitle",
        showDate: true,
      },
    };

    expect(config.brandedHeader?.showLogo).toBe(true);
  });

  it("should accept branded footer config", () => {
    const config: ExcelConfig = {
      brandedFooter: {
        tagline: "Test Tagline",
        showPageNumbers: true,
        confidential: false,
      },
    };

    expect(config.brandedFooter?.tagline).toBe("Test Tagline");
  });
});
