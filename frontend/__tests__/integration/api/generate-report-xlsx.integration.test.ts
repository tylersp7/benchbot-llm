import { createMocks } from "node-mocks-http";
import ExcelJS from "exceljs";
import generateXlsxHandler from "../../../pages/api/generate-report-xlsx";
import sampleXlsxHandler from "../../../pages/api/sample-report.xlsx";
import { buildSampleReport } from "../../../lib/sample-report";

// Mock Clerk auth to return authenticated user for these tests
jest.mock('@clerk/nextjs/server', () => ({
  auth: jest.fn(() => ({
    userId: 'test-user-id-123',
    orgId: 'test-org-id-456',
  })),
  clerkClient: {
    organizations: {
      getOrganization: jest.fn(),
      getOrganizationMembership: jest.fn(),
    },
  },
  clerkMiddleware: jest.fn((handler) => handler),
  createRouteMatcher: jest.fn(() => jest.fn(() => false)),
}));

describe("Excel export integration", () => {
  it("builds a workbook for arbitrary reports", async () => {
    const report = buildSampleReport();
    const { req, res } = createMocks({
      method: "POST",
      body: { report },
    });

    await generateXlsxHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getData();
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const sheetNames = workbook.worksheets.map(sheet => sheet.name);
    expect(sheetNames).toEqual([
      "Report Meta",
      "KPIs",
      "Forecasts",
      "Recommendations",
      "Quality & Methodology",
    ]);

    const metaSheet = workbook.getWorksheet("Report Meta");
    expect(metaSheet.getCell("A2").value).toBe("Report ID");
    expect(metaSheet.getCell("B2").value).toBe(report.report_id);

    const kpiSheet = workbook.getWorksheet("KPIs");
    expect(kpiSheet.getCell("A2").value).toBe(report.report_id);
    expect(kpiSheet.getCell("B2").value).toBe(report.high_level[0].label);
  });

  it("returns the deterministic sample workbook", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await sampleXlsxHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getData();
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const metaSheet = workbook.getWorksheet("Report Meta");
    expect(metaSheet.getCell("A2").value).toBe("Report ID");
    expect(metaSheet.getCell("B2").value).toBe("rpt_sample_1337");
  });
});
